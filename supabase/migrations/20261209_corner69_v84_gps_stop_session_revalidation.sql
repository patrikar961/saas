-- CORNER69 V84 — un ancien geo-stop ne doit pas pouvoir couper une nouvelle session.
-- Le contrôle HTTP initial peut précéder une révocation ; le RPC revalide donc
-- la session sous le même verrou boutique avant de purger les positions.
begin;

create or replace function public.tenant_courier_gps_live_stop_v84(
  p_boutique_id uuid,
  p_courier_id uuid,
  p_session_hash text
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_session_courier uuid;
  v_courier_active boolean;
begin
  if p_boutique_id is null or p_courier_id is null
     or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid GPS stop payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select courier_id into v_session_courier
  from public.tenant_courier_sessions
  where token_hash = p_session_hash
    and boutique_id = p_boutique_id
    and courier_id = p_courier_id
    and expire_le > now()
  for update;

  if v_session_courier is distinct from p_courier_id then
    return false;
  end if;

  select actif into v_courier_active
  from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;

  if v_courier_active is distinct from true then
    return false;
  end if;

  delete from public.tenant_courier_live_positions
  where boutique_id = p_boutique_id and courier_id = p_courier_id;

  return true;
end;
$$;

revoke all on function public.tenant_courier_gps_live_stop_v84(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_gps_live_stop_v84(uuid, uuid, text)
  to service_role;
comment on function public.tenant_courier_gps_live_stop_v84(uuid, uuid, text) is
  'CORNER69 V84: revalide la session sous verrou avant arrêt/purge GPS.';

commit;
