-- Pendiente de autorización: aplicar primero en Supabase Desarrollo.
-- La tabla es append-only. Las acciones de servidor verifican sesión y rol admin
-- antes de usar service_role para insertar el actor real.
begin;

-- CREATE sin IF NOT EXISTS: si ya hubiera una tabla con este nombre, fallar
-- y revisar su estructura en lugar de conceder permisos sobre otra tabla.
create table public.admin_change_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  entity_type text not null check (entity_type in ('order', 'product')),
  entity_id uuid not null,
  operation text not null default 'update' check (operation = 'update'),
  field text not null,
  old_value text not null,
  new_value text not null,
  created_at timestamptz not null default now(),
  constraint admin_change_log_field_check check (
    (entity_type = 'order' and field = 'status') or
    (entity_type = 'product' and field = 'stock')
  )
);

alter table public.admin_change_log enable row level security;
revoke all on public.admin_change_log from public, anon, authenticated, service_role;
grant insert on public.admin_change_log to service_role;

-- Defensa adicional: ni siquiera una concesión futura de UPDATE/DELETE
-- permitiría reescribir el historial sin modificar antes este trigger.
create function public.reject_admin_change_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'admin_change_log is append-only';
end;
$function$;
revoke all on function public.reject_admin_change_log_mutation() from public, anon, authenticated, service_role;
create trigger admin_change_log_immutable
  before update or delete on public.admin_change_log
  for each row execute function public.reject_admin_change_log_mutation();

create index admin_change_log_entity_idx
  on public.admin_change_log (entity_type, entity_id, created_at desc);

commit;
