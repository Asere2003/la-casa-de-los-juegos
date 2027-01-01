-- Aplicar solo DESPUÉS de verificar manualmente un owner activo en desarrollo
-- y coordinar la interfaz Next.js que oculta la gestión de roles a admin.
-- No selecciona ni crea el propietario inicial.
begin;

do $preflight$
begin
  if not exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'owner' and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then raise exception 'Assign and verify an active owner before restricting role changes'; end if;
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.profiles'::pg_catalog.regclass
      and tgname = 'protect_profile_role' and tgenabled in ('O', 'A')
      and tgfoid = 'admin_audit_internal.protect_profile_role()'::pg_catalog.regprocedure
  ) then raise exception 'Profile role protection trigger is missing'; end if;
  if to_regprocedure('admin_audit_internal.change_user_role_with_log(uuid,text,text)') is null
    or to_regprocedure('public.change_user_role_with_admin_log(uuid,text,text)') is null then
    raise exception 'Existing audited role functions are required';
  end if;
end;
$preflight$;

-- El propietario de la función se conserva con CREATE OR REPLACE. Debe
-- disponer de los privilegios de la función actual sobre profiles, auth.users
-- y admin_change_log. Solo el JWT del llamante determina auth.uid().
create or replace function admin_audit_internal.change_user_role_with_log(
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
begin
  if v_actor is null then
    raise exception 'Owner authorization required' using errcode = '42501';
  end if;
  if p_user_id is null or p_expected_role is null or p_new_role is null
    or p_expected_role not in ('owner', 'admin', 'staff', 'user')
    or p_new_role not in ('owner', 'admin', 'staff', 'user') then
    raise exception 'Invalid role change' using errcode = '22023';
  end if;

  -- El mismo bloqueo que la RPC anterior serializa cambios simultáneos.
  -- El rol del actor se comprueba después del bloqueo para ver revocaciones.
  perform pg_catalog.pg_advisory_xact_lock(20261228, 1);
  if not exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = v_actor and p.role = 'owner' and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  ) then
    raise exception 'Owner authorization required' using errcode = '42501';
  end if;

  select role into v_old_role from public.profiles
    where id = p_user_id for update;
  if not found then return 'not_found'; end if;
  if v_old_role is distinct from p_expected_role then return 'conflict'; end if;
  -- Ningún owner puede crearse ni perder su rol por RPC, incluso en llamadas
  -- directas y aunque se solicite un cambio sin efecto.
  if v_old_role = 'owner' or p_new_role = 'owner' then return 'protected_owner'; end if;
  if v_old_role = p_new_role then return 'unchanged'; end if;

  update public.profiles set role = p_new_role where id = p_user_id;
  insert into public.admin_change_log
    (actor_id, entity_type, entity_id, operation, field, old_value, new_value)
  values
    (v_actor, 'user', p_user_id, 'update', 'role', v_old_role, p_new_role);
  return 'updated';
end;
$function$;

-- La firma, wrapper público, EXECUTE restringido a authenticated y RLS de
-- admin_change_log permanecen como en 20261228000000. No GRANT de tablas.
revoke all on function admin_audit_internal.change_user_role_with_log(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function admin_audit_internal.change_user_role_with_log(uuid,text,text)
  to authenticated;
revoke all on function public.change_user_role_with_admin_log(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.change_user_role_with_admin_log(uuid,text,text)
  to authenticated;

commit;
