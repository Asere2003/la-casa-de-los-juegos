-- Permite consultar el historial solo al cliente de servicio, tras requireAdmin().
-- No concede acceso directo a anon ni authenticated.
grant select on table public.admin_change_log to service_role;
