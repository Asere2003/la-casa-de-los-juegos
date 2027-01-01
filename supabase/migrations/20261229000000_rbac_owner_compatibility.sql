-- Aplicar primero en Supabase de desarrollo; no asigna owner ni cambia roles existentes.
-- Los administradores actuales conservan sus políticas y RPC. No ejecutar desde Codex.
begin;

do $preflight$
begin
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.profiles'::pg_catalog.regclass
      and tgname = 'protect_profile_role' and tgenabled in ('O', 'A')
      and tgfoid = 'admin_audit_internal.protect_profile_role()'::pg_catalog.regprocedure
  ) then raise exception 'Profile role protection trigger is missing'; end if;
  if exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = 'public.profiles'::pg_catalog.regclass and c.contype = 'c'
      and pg_catalog.pg_get_constraintdef(c.oid) ilike '%role%'
      and c.conname not in ('profiles_role_check', 'profiles_role_rbac_check')
  ) then raise exception 'Review unknown profiles.role CHECK constraint before admitting four roles'; end if;
  if not exists (select 1 from pg_catalog.pg_class where oid = 'public.products'::pg_catalog.regclass and relrowsecurity)
    or not exists (select 1 from pg_catalog.pg_class where oid = 'public.orders'::pg_catalog.regclass and relrowsecurity)
    or not exists (select 1 from pg_catalog.pg_class where oid = 'public.order_items'::pg_catalog.regclass and relrowsecurity) then
    raise exception 'Required RLS is not enabled';
  end if;
  if to_regprocedure('admin_audit_internal.write_product_with_log(uuid,jsonb,timestamptz)') is null
    or to_regprocedure('admin_audit_internal.toggle_product_with_log(uuid,text,boolean)') is null
    or to_regprocedure('admin_audit_internal.delete_product_with_log(uuid)') is null then
    raise exception 'Existing audited product functions are required';
  end if;
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'products' and policyname = 'Admins pueden gestionar productos')
    or not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'orders' and policyname = 'Admins gestionan pedidos')
    or not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'order_items' and policyname = 'Admins gestionan líneas de pedido') then
    raise exception 'Review existing admin policies before adding owner policies';
  end if;
  -- Una repetición o un despliegue parcial se detiene antes de cualquier
  -- cambio; no se sobrescriben políticas cuyo contenido no hemos comprobado.
  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and (
      (tablename = 'products' and policyname = 'Owners leen productos') or
      (tablename = 'orders' and policyname = 'Owners leen pedidos') or
      (tablename = 'order_items' and policyname = 'Owners leen líneas de pedido')
    )
  ) then raise exception 'Owner policies already exist; review applied migration before retrying'; end if;
end;
$preflight$;

-- No borrar una restricción por su nombre sin verificar su definición.
-- En una repetición, la restricción RBAC válida se conserva intacta.
do $role_constraints$
declare
  v_old text;
  v_new text;
begin
  select pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid), '[[:space:]]', '', 'g')
    into v_old from pg_catalog.pg_constraint c
    where c.conrelid = 'public.profiles'::pg_catalog.regclass
      and c.conname = 'profiles_role_check' and c.contype = 'c';
  select pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid), '[[:space:]]', '', 'g')
    into v_new from pg_catalog.pg_constraint c
    where c.conrelid = 'public.profiles'::pg_catalog.regclass
      and c.conname = 'profiles_role_rbac_check' and c.contype = 'c';
  if v_old is not null and v_old not in (
    'CHECK((role=ANY(ARRAY[''admin''::text,''user''::text])))',
    'CHECK((role=ANY(ARRAY[''user''::text,''admin''::text])))'
  ) then raise exception 'Unexpected profiles_role_check definition; inspect manually'; end if;
  if v_new is not null and v_new <> 'CHECK((role=ANY(ARRAY[''owner''::text,''admin''::text,''staff''::text,''user''::text])))' then
    raise exception 'Unexpected profiles_role_rbac_check definition; inspect manually';
  end if;
  if v_old is not null then
    alter table public.profiles drop constraint profiles_role_check;
  end if;
  if v_new is null then
    alter table public.profiles add constraint profiles_role_rbac_check
      check (role in ('owner', 'admin', 'staff', 'user'));
  end if;
end;
$role_constraints$;

-- Un cliente solo puede crear su propio perfil con rol user y no puede
-- alterar roles por UPDATE directo. Las RPC verifican auth.uid() en la BD.
create or replace function admin_audit_internal.protect_profile_role()
returns trigger language plpgsql security invoker set search_path = ''
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.role is distinct from 'user' then
      raise exception 'Profile role cannot be set by the user' using errcode = '42501';
    elsif tg_op = 'UPDATE' and new.role is distinct from old.role then
      raise exception 'Profile role cannot be changed by the user' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function admin_audit_internal.protect_profile_role()
  from public, anon, authenticated, service_role;

-- Las políticas admin se conservan; owner solo necesita SELECT con su sesión
-- para los listados. Las escrituras pasan por RPC auditadas o acciones de
-- servidor autorizadas. No se conceden GRANT adicionales ni permisos staff.
create policy "Owners leen productos" on public.products
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'));
create policy "Owners leen pedidos" on public.orders
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'));
create policy "Owners leen líneas de pedido" on public.order_items
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'));

-- Se mantienen firmas, propietarios y EXECUTE de las funciones existentes.
-- Las operaciones y su auditoría siguen en la misma transacción.

create or replace function admin_audit_internal.write_product_with_log(
  p_product_id uuid, p_data jsonb, p_expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $function$
declare
  v_actor uuid := auth.uid();
  v_input public.products%rowtype;
  v_before public.products%rowtype;
  v_after public.products%rowtype;
  v_field text;
  v_changes integer := 0;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = v_actor and p.role in ('owner', 'admin')
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then
    raise exception 'Administrator authorization required' using errcode = '42501';
  end if;
  if p_data is null or pg_catalog.jsonb_typeof(p_data) <> 'object' or exists (
    select 1 from pg_catalog.jsonb_object_keys(p_data) as k(key)
    where k.key <> all (array[
      'name','name_en','name_cat','slug','description','description_en','description_cat',
      'price','compare_price','stock','sku','category_id','images','difficulty',
      'min_players','max_players','min_age','duration_min','material','origin','badge',
      'featured','active'
    ])
  ) then
    raise exception 'Invalid product fields' using errcode = '22023';
  end if;
  -- Exigir el mismo conjunto completo que envía el formulario validado.
  if not (p_data ?& array[
    'name','name_en','name_cat','slug','description','description_en','description_cat',
    'price','compare_price','stock','sku','category_id','images','difficulty',
    'min_players','max_players','min_age','duration_min','material','origin','badge',
    'featured','active'
  ]) then
    raise exception 'Missing product fields' using errcode = '22023';
  end if;
  v_input := pg_catalog.jsonb_populate_record(null::public.products, p_data);
  if nullif(pg_catalog.btrim(v_input.name), '') is null
    or nullif(pg_catalog.btrim(v_input.slug), '') is null
    or nullif(pg_catalog.btrim(v_input.sku), '') is null
    or v_input.price is null or v_input.price < 0
    or v_input.stock is null or v_input.stock < 0
    or v_input.category_id is null or v_input.images is null
    or v_input.active is null or v_input.featured is null then
    raise exception 'Invalid required product values' using errcode = '22023';
  end if;
  if v_input.min_players is not null and v_input.max_players is not null
    and v_input.min_players > v_input.max_players then
    raise exception 'Invalid player range' using errcode = '22023';
  end if;
  if p_product_id is null then
    if v_input.compare_price is not null and v_input.compare_price <= v_input.price then
      raise exception 'Invalid compare price' using errcode = '22023';
    end if;
    insert into public.products (
      name,name_en,name_cat,slug,description,description_en,description_cat,
      price,compare_price,stock,sku,category_id,images,difficulty,
      min_players,max_players,min_age,duration_min,material,origin,badge,featured,active
    ) values (
      v_input.name,v_input.name_en,v_input.name_cat,v_input.slug,v_input.description,
      v_input.description_en,v_input.description_cat,v_input.price,v_input.compare_price,
      v_input.stock,v_input.sku,v_input.category_id,v_input.images,v_input.difficulty,
      v_input.min_players,v_input.max_players,v_input.min_age,v_input.duration_min,
      v_input.material,v_input.origin,v_input.badge,v_input.featured,v_input.active
    ) returning * into v_after;
    insert into public.admin_change_log
      (actor_id,entity_type,entity_id,operation,field,old_value,new_value,product_name,product_sku)
    values (v_actor,'product',v_after.id,'create','identity','',
      pg_catalog.jsonb_build_object('name',v_after.name,'sku',v_after.sku)::text,
      v_after.name,v_after.sku);
    return pg_catalog.jsonb_build_object('id',v_after.id,'stock',v_after.stock,'changed',true);
  end if;

  select * into v_before from public.products where id = p_product_id for update;
  if not found then return pg_catalog.jsonb_build_object('status','not_found'); end if;
  if v_before.updated_at is distinct from p_expected_updated_at then
    return pg_catalog.jsonb_build_object('status','conflict');
  end if;
  if (v_input.price is distinct from v_before.price or
      v_input.compare_price is distinct from v_before.compare_price)
    and v_input.compare_price is not null and v_input.compare_price <= v_input.price then
    raise exception 'Invalid compare price' using errcode = '22023';
  end if;

  -- No escribir ni auditar guardados idénticos; updated_at no cuenta como cambio.
  if not exists (
    select 1 from pg_catalog.jsonb_object_keys(p_data) as k(key)
    where (pg_catalog.to_jsonb(v_before)->k.key) is distinct from
          (pg_catalog.to_jsonb(v_input)->k.key)
  ) then
    return pg_catalog.jsonb_build_object('id',v_before.id,'stock',v_before.stock,'changed',false);
  end if;
  update public.products set
    name=v_input.name,name_en=v_input.name_en,name_cat=v_input.name_cat,slug=v_input.slug,
    description=v_input.description,description_en=v_input.description_en,
    description_cat=v_input.description_cat,price=v_input.price,
    compare_price=v_input.compare_price,stock=v_input.stock,sku=v_input.sku,
    category_id=v_input.category_id,images=v_input.images,difficulty=v_input.difficulty,
    min_players=v_input.min_players,max_players=v_input.max_players,min_age=v_input.min_age,
    duration_min=v_input.duration_min,material=v_input.material,origin=v_input.origin,
    badge=v_input.badge,featured=v_input.featured,active=v_input.active,
    updated_at=pg_catalog.now()
  where id=p_product_id returning * into v_after;

  foreach v_field in array array[
    'name','name_en','name_cat','slug','description','description_en','description_cat',
    'price','compare_price','stock','sku','category_id','active','featured'
  ] loop
    if (pg_catalog.to_jsonb(v_before)->v_field) is distinct from
       (pg_catalog.to_jsonb(v_after)->v_field) then
      insert into public.admin_change_log
        (actor_id,entity_type,entity_id,operation,field,old_value,new_value,product_name,product_sku)
      values (v_actor,'product',v_after.id,'update',v_field,
        coalesce(pg_catalog.to_jsonb(v_before)->>v_field,''),
        coalesce(pg_catalog.to_jsonb(v_after)->>v_field,''),
        v_after.name,v_after.sku);
      v_changes := v_changes + 1;
    end if;
  end loop;
  return pg_catalog.jsonb_build_object('id',v_after.id,'stock',v_after.stock,'changed',true,'audited_fields',v_changes);
end;
$function$;

create or replace function admin_audit_internal.toggle_product_with_log(
  p_product_id uuid,p_field text,p_value boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $function$
declare
  v_actor uuid := auth.uid();
  v_before public.products%rowtype;
  v_after public.products%rowtype;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = v_actor and p.role in ('owner', 'admin')
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then
    raise exception 'Administrator authorization required' using errcode = '42501';
  end if;
  if p_field not in ('active','featured') or p_value is null then
    raise exception 'Invalid product toggle' using errcode = '22023';
  end if;
  select * into v_before from public.products where id=p_product_id for update;
  if not found then return pg_catalog.jsonb_build_object('status','not_found'); end if;
  if (pg_catalog.to_jsonb(v_before)->>p_field)::boolean = p_value then
    return pg_catalog.jsonb_build_object('value',p_value,'changed',false);
  end if;
  if p_field = 'active' then
    update public.products set active=p_value,updated_at=pg_catalog.now()
      where id=p_product_id returning * into v_after;
  else
    update public.products set featured=p_value,updated_at=pg_catalog.now()
      where id=p_product_id returning * into v_after;
  end if;
  insert into public.admin_change_log
    (actor_id,entity_type,entity_id,operation,field,old_value,new_value,product_name,product_sku)
  values (v_actor,'product',v_after.id,'update',p_field,
    pg_catalog.to_jsonb(v_before)->>p_field,
    pg_catalog.to_jsonb(v_after)->>p_field,v_after.name,v_after.sku);
  return pg_catalog.jsonb_build_object('value',p_value,'changed',true);
end;
$function$;

create or replace function admin_audit_internal.delete_product_with_log(p_product_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $function$
declare
  v_actor_id uuid := auth.uid();
  v_product record;
  v_reference record;
  v_has_reference boolean;
begin
  if v_actor_id is null or not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = v_actor_id and p.role in ('owner', 'admin')
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then
    raise exception 'Administrator authorization required' using errcode = '42501';
  end if;

  -- FOR UPDATE serializa borrados simultáneos y bloquea nuevas referencias FK
  -- (que necesitan KEY SHARE) hasta confirmar o revertir la transacción.
  select id, name, sku into v_product
    from public.products where id = p_product_id for update;
  if not found then return 'not_found'; end if;

  if exists (select 1 from public.order_items where product_id = p_product_id) then
    return 'has_orders';
  end if;

  -- También protege otras referencias, incluso si su FK usa CASCADE o SET NULL.
  for v_reference in
    select n.nspname, t.relname, a.attname
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class t on t.oid = c.conrelid
      join pg_catalog.pg_namespace n on n.oid = t.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.confrelid = 'public.products'::pg_catalog.regclass
  loop
    if v_reference.nspname = 'public' and v_reference.relname = 'order_items' then continue; end if;
    execute pg_catalog.format('select exists (select 1 from %I.%I where %I = $1)',
      v_reference.nspname, v_reference.relname, v_reference.attname)
      into v_has_reference using p_product_id;
    if v_has_reference then return 'referenced'; end if;
  end loop;

  begin
    delete from public.products where id = p_product_id
      returning id, name, sku into v_product;
    if not found then return 'not_found'; end if;
  exception when foreign_key_violation then
    return 'referenced';
  end;

  insert into public.admin_change_log
    (actor_id, entity_type, entity_id, operation, field, old_value, new_value)
  values
    (v_actor_id, 'product', v_product.id, 'delete', 'identity',
     pg_catalog.jsonb_build_object('name', v_product.name, 'sku', v_product.sku)::text, '');
  return 'deleted';
end;
$function$;

commit;
