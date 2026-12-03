begin;

-- Aplicar primero en Supabase Desarrollo. Requiere pg_cron habilitado.
-- La tabla no está en un esquema expuesto por PostgREST.
create schema contact_security;
revoke all on schema contact_security from public, anon, authenticated, service_role;

create table contact_security.contact_rate_limit_events (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp()
);
create index contact_rate_limit_events_lookup
  on contact_security.contact_rate_limit_events (ip_hash, created_at);
create index contact_rate_limit_events_cleanup
  on contact_security.contact_rate_limit_events (created_at);
revoke all on contact_security.contact_rate_limit_events from public, anon, authenticated, service_role;
alter table contact_security.contact_rate_limit_events owner to postgres;
alter table contact_security.contact_rate_limit_events enable row level security;

create function public.reserve_contact_quota(p_ip_hash text)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_now timestamptz;
  v_oldest timestamptz;
  v_count integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid IP identifier';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_ip_hash, 0));
  v_now := clock_timestamp();
  select count(*), min(e.created_at)
    into v_count, v_oldest
    from contact_security.contact_rate_limit_events e
   where e.ip_hash = p_ip_hash
     and e.created_at > v_now - interval '15 minutes';

  if v_count >= 3 then
    return query select false,
      greatest(1, ceil(extract(epoch from (v_oldest + interval '15 minutes' - v_now)))::integer);
    return;
  end if;

  insert into contact_security.contact_rate_limit_events (ip_hash, created_at)
  values (p_ip_hash, v_now);
  return query select true, 0;
end;
$function$;
alter function public.reserve_contact_quota(text) owner to postgres;

revoke all on function public.reserve_contact_quota(text) from public, anon, authenticated;
grant execute on function public.reserve_contact_quota(text) to service_role;

-- Supabase Cron ejecuta como postgres. Habilitar pg_cron en Desarrollo antes de migrar.
select cron.schedule(
  'contact-rate-limit-cleanup',
  '17 * * * *',
  $cron$delete from contact_security.contact_rate_limit_events where created_at < now() - interval '1 day'$cron$
);

commit;
