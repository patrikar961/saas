-- CORNER69 V85 — l'expiration de session doit être évaluée après les attentes de verrou.
-- now() est figé au début de la transaction : une transaction ayant attendu un
-- verrou pourrait sinon accepter une session expirée pendant cette attente.
-- clock_timestamp() lit l'heure réelle au moment du contrôle.
begin;

create or replace function public.tenant_courier_gps_live_save_v83(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_session_hash text,
  p_lat double precision,
  p_lng double precision,
  p_precision_m double precision
) returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_settings jsonb;
  v_status text;
  v_assigned_courier uuid;
  v_last_courier uuid;
  v_last_position timestamptz;
  v_courier_active boolean;
  v_session_courier uuid;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
     or p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_precision_m is not null and (p_precision_m < 0 or p_precision_m > 5000)) then
    raise exception using errcode = '22023', message = 'Invalid GPS payload';
  end if;

  -- Ordre commun à la révocation, au OFF boutique et aux affectations GPS.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  -- La session doit toujours exister et ne pas être expirée. Le verrou de ligne
  -- sérialise également cette vérification avec une révocation de session.
  select courier_id into v_session_courier
  from public.tenant_courier_sessions
  where token_hash = p_session_hash
    and boutique_id = p_boutique_id
    and courier_id = p_courier_id
    and expire_le > clock_timestamp()
  for update;

  if v_session_courier is distinct from p_courier_id then
    -- Ne pas purger ici : une nouvelle session valide du même livreur peut
    -- déjà partager une position. Cette ancienne requête est simplement rejetée.
    return 'inactive';
  end if;

  select actif into v_courier_active
  from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;

  if v_courier_active is distinct from true then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
    return 'inactive';
  end if;

  select donnees into v_settings
  from public.tenant_settings
  where boutique_id = p_boutique_id
  for update;

  if not public.tenant_setting_gps_enabled(coalesce(v_settings, '{}'::jsonb)) then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
    return 'inactive';
  end if;

  select statut into v_status
  from public.tenant_orders
  where boutique_id = p_boutique_id and id = p_order_id
  for update;

  select courier_id into v_assigned_courier
  from public.tenant_order_assignments
  where boutique_id = p_boutique_id and order_id = p_order_id
  for update;

  if v_status is distinct from 'expediee' or v_assigned_courier is distinct from p_courier_id then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
    return 'inactive';
  end if;

  select courier_id, maj_le into v_last_courier, v_last_position
  from public.tenant_courier_live_positions
  where boutique_id = p_boutique_id and order_id = p_order_id
  for update;

  if v_last_courier = p_courier_id
     and v_last_position is not null
     and now() - v_last_position < interval '8 seconds' then
    return 'throttled';
  end if;

  insert into public.tenant_courier_live_positions
    (boutique_id, order_id, courier_id, lat, lng, precision_m, maj_le)
  values
    (p_boutique_id, p_order_id, p_courier_id, p_lat, p_lng, p_precision_m, now())
  on conflict (boutique_id, order_id) do update
    set courier_id = excluded.courier_id,
        lat = excluded.lat, lng = excluded.lng,
        precision_m = excluded.precision_m, maj_le = excluded.maj_le;

  return 'saved';
end;
$$;

revoke all on function public.tenant_courier_gps_live_save_v83(uuid, uuid, uuid, text, double precision, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_gps_live_save_v83(uuid, uuid, uuid, text, double precision, double precision, double precision)
  to service_role;
comment on function public.tenant_courier_gps_live_save_v83(uuid, uuid, uuid, text, double precision, double precision, double precision) is
  'CORNER69 V83: vérifie la session active sous verrou avant toute écriture GPS.';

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
    and expire_le > clock_timestamp()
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
