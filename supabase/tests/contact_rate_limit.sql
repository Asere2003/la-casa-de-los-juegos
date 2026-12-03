-- Ejecutar solo en Supabase Desarrollo, después de la migración.
-- Toda la prueba se revierte. No contiene IPs ni claves reales.
begin;

do $test$
declare
  a text := repeat('a', 64);
  b text := repeat('b', 64);
  result record;
begin
  delete from contact_security.contact_rate_limit_events where ip_hash in (a, b);

  for i in 1..3 loop
    select * into result from public.reserve_contact_quota(a);
    if result.allowed is not true then raise exception 'Se rechazó el envío %', i; end if;
  end loop;

  select * into result from public.reserve_contact_quota(a);
  if result.allowed is not false or result.retry_after_seconds < 1 then
    raise exception 'El cuarto envío no se limitó';
  end if;

  select * into result from public.reserve_contact_quota(b);
  if result.allowed is not true then raise exception 'La IP distinta quedó bloqueada'; end if;

  -- Expira solo el primer envío: debe recuperarse exactamente una plaza.
  update contact_security.contact_rate_limit_events
     set created_at = clock_timestamp() - interval '16 minutes'
   where id = (select min(id) from contact_security.contact_rate_limit_events where ip_hash = a);
  select * into result from public.reserve_contact_quota(a);
  if result.allowed is not true then raise exception 'No se recuperó la primera plaza'; end if;
  select * into result from public.reserve_contact_quota(a);
  if result.allowed is not false then raise exception 'Se recuperaron demasiadas plazas'; end if;
end;
$test$;

rollback;

-- Concurrencia: ejecutar en Desarrollo desde dos sesiones o con el runner
-- supabase/tests/contact_rate_limit.concurrent.mjs (también revierte con
-- limpieza explícita de su identificador de prueba).
