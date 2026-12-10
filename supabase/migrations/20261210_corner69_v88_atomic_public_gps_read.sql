-- CORNER69 V88 — lecture publique GPS atomique avec le OFF commerçant.
-- La lecture et le OFF utilisent le même verrou advisory boutique : une réponse
-- autorisée est ordonnée avant ou après le OFF, jamais entre son contrôle et sa purge.
begin;

create or replace function public.tenant_courier_tracking_gps_read_v88(
  p_boutique_id uuid,
  p_order_ref text,
  p_tracking_hash text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order_id uuid;
  v_status text;
  v_saved_hash text;
  v_settings jsonb;
  v_position public.tenant_courier_live_positions%rowtype;
  v_now timestamptz;
  v_recent boolean := false;
begin
  if p_boutique_id is null
     or p_order_ref is null or length(p_order_ref) < 1 or length(p_order_ref) > 40
     or p_tracking_hash is null or p_tracking_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid public GPS tracking payload';
  end if;

  -- Même verrou que V70 (OFF), V77+ (geo-live), V80 (réaffectation)
  -- et V82 (révocation du livreur).
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select id, statut, suivi_hash
    into v_order_id, v_status, v_saved_hash
  from public.tenant_orders
  where boutique_id = p_boutique_id and ref = p_order_ref
  for update;

  if not found or v_saved_hash is distinct from p_tracking_hash then
    return null;
  end if;

  select donnees into v_settings
  from public.tenant_settings
  where boutique_id = p_boutique_id
  for update;

  if not public.tenant_setting_gps_enabled(coalesce(v_settings, '{}'::jsonb)) then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = v_order_id;
    return jsonb_build_object(
      'ok', true, 'active', false, 'poll', false,
      'reason', 'merchant_disabled', 'position', null
    );
  end if;

  if v_status is distinct from 'expediee' then
    if v_status in ('livree', 'annulee', 'archivee') then
      delete from public.tenant_courier_live_positions
      where boutique_id = p_boutique_id and order_id = v_order_id;
    end if;
    return jsonb_build_object(
      'ok', true, 'active', false,
      'poll', not coalesce(v_status in ('livree', 'annulee', 'archivee'), false),
      'reason', case when coalesce(v_status in ('livree', 'annulee', 'archivee'), false) then 'order_closed' else 'not_shipped' end,
      'position', null
    );
  end if;

  select * into v_position
  from public.tenant_courier_live_positions
  where boutique_id = p_boutique_id and order_id = v_order_id
  for update;

  v_now := clock_timestamp();
  v_recent := found
    and v_position.maj_le is not null
    and v_position.maj_le <= v_now
    and v_position.maj_le >= v_now - interval '120 seconds';

  if found and not v_recent then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = v_order_id;
  end if;

  if v_recent then
    return jsonb_build_object(
      'ok', true, 'active', true, 'poll', true,
      'position', jsonb_build_object(
        'lat', v_position.lat, 'lng', v_position.lng,
        'precision_m', v_position.precision_m, 'maj_le', v_position.maj_le
      )
    );
  end if;

  return jsonb_build_object('ok', true, 'active', false, 'poll', true, 'position', null);
end;
$$;

revoke all on function public.tenant_courier_tracking_gps_read_v88(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_tracking_gps_read_v88(uuid, text, text)
  to service_role;
comment on function public.tenant_courier_tracking_gps_read_v88(uuid, text, text) is
  'CORNER69 V88: lecture GPS publique, contrôle opt-in et purge sérialisés avec le OFF commerçant.';

commit;
