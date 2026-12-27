-- Aplicar después de 20261226000000_admin_product_delete_log, primero en desarrollo.
-- No ejecutada por Codex. Las escrituras y su auditoría comparten una transacción.
begin;

-- Instalaciones que aplicaron una revisión anterior del borrado pueden no
-- tener aún la protección de profiles.role. Sin ella, la comprobación de rol
-- de cualquier RPC administrativa se podría superar editando el propio perfil.
create or replace function admin_audit_internal.protect_profile_role()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.role = 'admin' then
        raise exception 'Profile role cannot be set by the user' using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.role is distinct from old.role then
        raise exception 'Profile role cannot be changed by the user' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function admin_audit_internal.protect_profile_role()
  from public,anon,authenticated,service_role;
do $trigger$
begin
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.profiles'::pg_catalog.regclass
      and tgname = 'protect_profile_role' and not tgisinternal
  ) then
    create trigger protect_profile_role
      before insert or update of role on public.profiles
      for each row execute function admin_audit_internal.protect_profile_role();
  end if;
end;
$trigger$;

alter table public.admin_change_log
  add column product_name text,
  add column product_sku text;

alter table public.admin_change_log
  drop constraint admin_change_log_operation_check,
  drop constraint admin_change_log_field_check;
alter table public.admin_change_log
  add constraint admin_change_log_operation_check
    check (operation in ('create', 'update', 'delete')),
  add constraint admin_change_log_field_check check (
    (entity_type = 'order' and operation = 'update' and field = 'status') or
    (entity_type = 'product' and operation = 'create' and field = 'identity') or
    (entity_type = 'product' and operation = 'delete' and field = 'identity') or
    (entity_type = 'product' and operation = 'update' and field in (
      'name', 'name_en', 'name_cat', 'slug', 'description', 'description_en', 'description_cat',
      'price', 'compare_price', 'stock', 'sku', 'category_id', 'active', 'featured'
    ))
  );

-- Solo la RPC autenticada llega a esta función. El actor procede del JWT, no
-- de un parámetro. El propietario de la migración debe tener privilegios sobre
-- products, profiles y admin_change_log; el cliente no los recibe.
create function admin_audit_internal.write_product_with_log(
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
    select 1 from public.profiles where id = v_actor and role = 'admin'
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
revoke all on function admin_audit_internal.write_product_with_log(uuid,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function admin_audit_internal.write_product_with_log(uuid,jsonb,timestamptz) to authenticated;

create function public.write_product_with_admin_log(
  p_product_id uuid,p_data jsonb,p_expected_updated_at timestamptz
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select admin_audit_internal.write_product_with_log(p_product_id,p_data,p_expected_updated_at);
$function$;
revoke all on function public.write_product_with_admin_log(uuid,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.write_product_with_admin_log(uuid,jsonb,timestamptz) to authenticated;

-- Para los interruptores, el UPDATE también debe ser atómico con la auditoría.
create function admin_audit_internal.toggle_product_with_log(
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
    select 1 from public.profiles where id = v_actor and role = 'admin'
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
revoke all on function admin_audit_internal.toggle_product_with_log(uuid,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function admin_audit_internal.toggle_product_with_log(uuid,text,boolean) to authenticated;

create function public.toggle_product_with_admin_log(p_product_id uuid,p_field text,p_value boolean)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select admin_audit_internal.toggle_product_with_log(p_product_id,p_field,p_value);
$function$;
revoke all on function public.toggle_product_with_admin_log(uuid,text,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.toggle_product_with_admin_log(uuid,text,boolean) to authenticated;

commit;
