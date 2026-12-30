-- Pendiente de autorización: aplicar primero en Supabase de desarrollo.
-- Requiere las migraciones anteriores de admin_change_log y protect_profile_role.
begin;

-- El esquema no se expone en la Data API; solo se concede acceso a las
-- funciones concretas que validan auth.uid() en la base de datos.
grant usage on schema admin_audit_internal to authenticated;

-- La política de perfiles permite editar la propia fila. Sin el trigger,
-- un usuario podría asignarse admin por la API sin pasar por esta RPC.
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
  from public, anon, authenticated, service_role;
do $preflight$
begin
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.profiles'::pg_catalog.regclass
      and tgname = 'protect_profile_role' and tgenabled in ('O', 'A')
      and tgfoid = 'admin_audit_internal.protect_profile_role()'::pg_catalog.regprocedure
      and not tgisinternal
  ) then
    raise exception 'protect_profile_role must be active before enabling role changes';
  end if;
end;
$preflight$;

alter table public.admin_change_log
  drop constraint admin_change_log_entity_type_check,
  drop constraint admin_change_log_field_check;
alter table public.admin_change_log
  add constraint admin_change_log_entity_type_check
    check (entity_type in ('order', 'product', 'user')),
  add constraint admin_change_log_field_check check (
    (entity_type = 'order' and operation = 'update' and field = 'status') or
    (entity_type = 'user' and operation = 'update' and field = 'role') or
    (entity_type = 'product' and operation = 'create' and field = 'identity') or
    (entity_type = 'product' and operation = 'delete' and field = 'identity') or
    (entity_type = 'product' and operation = 'update' and field in (
      'name', 'name_en', 'name_cat', 'slug', 'description', 'description_en', 'description_cat',
      'price', 'compare_price', 'stock', 'sku', 'category_id', 'active', 'featured'
    ))
  );

create function admin_audit_internal.change_user_role_with_log(
  p_user_id uuid, p_expected_role text, p_new_role text
)
returns text
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $function$
declare
  v_actor uuid := auth.uid();
  v_old_role text;
  v_admin_count bigint;
begin
  if v_actor is null then
    raise exception 'Administrator authorization required' using errcode = '42501';
  end if;
  if p_user_id is null or p_expected_role not in ('admin', 'user')
    or p_new_role not in ('admin', 'user') then
    raise exception 'Invalid role change' using errcode = '22023';
  end if;

  -- Un único bloqueo de transacción serializa todas las promociones y bajas.
  -- Comprobar el actor DESPUÉS del bloqueo evita usar un rol ya revocado por
  -- otra solicitud concurrente.
  perform pg_catalog.pg_advisory_xact_lock(20261228, 1);
  if not exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = v_actor and p.role = 'admin' and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then
    raise exception 'Administrator authorization required' using errcode = '42501';
  end if;
  if p_user_id = v_actor and p_new_role <> 'admin' then return 'self_demote'; end if;

  select role into v_old_role from public.profiles
    where id = p_user_id for update;
  if not found then return 'not_found'; end if;
  if v_old_role is distinct from p_expected_role then return 'conflict'; end if;
  if v_old_role = p_new_role then return 'unchanged'; end if;

  if v_old_role = 'admin' and p_new_role = 'user' and exists (
    select 1 from auth.users u where u.id = p_user_id and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then
    -- Un administrador activo conserva su cuenta Auth y no está suspendido.
    select count(*) into v_admin_count
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.role = 'admin' and u.deleted_at is null
        and (u.banned_until is null or u.banned_until <= pg_catalog.now());
    if v_admin_count <= 1 then return 'last_admin'; end if;
  end if;

  update public.profiles set role = p_new_role
    where id = p_user_id;
  insert into public.admin_change_log
    (actor_id, entity_type, entity_id, operation, field, old_value, new_value)
  values
    (v_actor, 'user', p_user_id, 'update', 'role', v_old_role, p_new_role);
  return 'updated';
end;
$function$;
revoke all on function admin_audit_internal.change_user_role_with_log(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function admin_audit_internal.change_user_role_with_log(uuid,text,text)
  to authenticated;

create function public.change_user_role_with_admin_log(
  p_user_id uuid, p_expected_role text, p_new_role text
)
returns text
language sql
security invoker
set search_path = ''
as $function$
  select admin_audit_internal.change_user_role_with_log(p_user_id, p_expected_role, p_new_role);
$function$;
revoke all on function public.change_user_role_with_admin_log(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.change_user_role_with_admin_log(uuid,text,text)
  to authenticated;

commit;
