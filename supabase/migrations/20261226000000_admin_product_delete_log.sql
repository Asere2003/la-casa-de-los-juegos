-- Pendiente de autorización. Aplicar primero en Supabase de desarrollo.
-- La función pública es SECURITY INVOKER; la función con privilegios elevados
-- está en un esquema no expuesto y valida auth.uid() y el rol en la propia BD.
begin;

-- Fallar de forma segura si hay referencias a products.id que la función no
-- puede comprobar por ID, o columnas product_id sin integridad referencial.
do $check$
begin
  if exists (
    select 1 from pg_catalog.pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public.products'::pg_catalog.regclass
      and (pg_catalog.cardinality(c.conkey) <> 1 or pg_catalog.cardinality(c.confkey) <> 1
        or c.confkey[1] <> (
          select a.attnum from pg_catalog.pg_attribute a
          where a.attrelid = 'public.products'::pg_catalog.regclass and a.attname = 'id'
        ))
  ) then raise exception 'Review foreign keys referencing products before enabling audited deletion'; end if;

  if exists (
    select 1 from pg_catalog.pg_attribute a
    join pg_catalog.pg_class t on t.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relkind in ('r', 'p')
      and a.attname = 'product_id' and a.attnum > 0 and not a.attisdropped
      and not exists (
        select 1 from pg_catalog.pg_constraint c
        where c.contype = 'f' and c.conrelid = t.oid
          and c.confrelid = 'public.products'::pg_catalog.regclass
          and a.attnum = any(c.conkey)
      )
  ) then raise exception 'Review public.product_id columns without a product foreign key'; end if;
end;
$check$;

-- Los registros previos permanecen intactos; solo se amplían los CHECK.
alter table public.admin_change_log
  drop constraint admin_change_log_operation_check,
  drop constraint admin_change_log_field_check;
alter table public.admin_change_log
  add constraint admin_change_log_operation_check check (operation in ('update', 'delete')),
  add constraint admin_change_log_field_check check (
    (entity_type = 'order' and operation = 'update' and field = 'status') or
    (entity_type = 'product' and operation = 'update' and field = 'stock') or
    (entity_type = 'product' and operation = 'delete' and field = 'identity')
  );

create schema admin_audit_internal;
revoke all on schema admin_audit_internal from public, anon, authenticated, service_role;
grant usage on schema admin_audit_internal to authenticated;

-- La política existente permite editar el propio perfil. Sin esta barrera,
-- un usuario podría asignarse role='admin' y superar ambos controles de rol.
-- Las acciones de cambio de rol usan service_role y siguen funcionando.
create function admin_audit_internal.protect_profile_role()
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
  from public, anon, authenticated, service_role;
create trigger protect_profile_role
  before insert or update of role on public.profiles
  for each row execute function admin_audit_internal.protect_profile_role();

create function admin_audit_internal.delete_product_with_log(p_product_id uuid)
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
    select 1 from public.profiles where id = v_actor_id and role = 'admin'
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
revoke all on function admin_audit_internal.delete_product_with_log(uuid)
  from public, anon, authenticated, service_role;
grant execute on function admin_audit_internal.delete_product_with_log(uuid) to authenticated;

-- Solo expone una llamada estrecha; no concede DELETE ni INSERT en tablas.
create function public.delete_product_with_admin_log(p_product_id uuid)
returns text
language sql
security invoker
set search_path = ''
as $function$
  select admin_audit_internal.delete_product_with_log(p_product_id);
$function$;
revoke all on function public.delete_product_with_admin_log(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.delete_product_with_admin_log(uuid) to authenticated;

commit;
