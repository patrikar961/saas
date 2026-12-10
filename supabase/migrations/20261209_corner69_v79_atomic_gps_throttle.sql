-- CORNER69 V79 — throttling GPS et validation de l'affectation dans la même transaction.
-- À appliquer après V77. Évite qu'un geo-live rapide retourne "throttled"
-- avant d'avoir revérifié l'opt-in, le statut et l'affectation courante.
begin;

create or replace function public.tenant_courier_gps_live_save_v79(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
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
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_precision_m is not null and (p_precision_m < 0 or p_precision_m > 5000)) then
    raise exception using errcode = '22023', message = 'Invalid GPS payload';
  end if;

  -- Même verrou que V70/V77 : un OFF boutique est prioritaire/sérialisé.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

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

  -- Le throttle est évalué seulement après les contrôles d'autorisation,
  -- sous verrou, et uniquement pour le même livreur.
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

revoke all on function public.tenant_courier_gps_live_save_v79(uuid, uuid, uuid, double precision, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_gps_live_save_v79(uuid, uuid, uuid, double precision, double precision, double precision)
  to service_role;
comment on function public.tenant_courier_gps_live_save_v79(uuid, uuid, uuid, double precision, double precision, double precision) is
  'CORNER69 V79: validation GPS, affectation et anti-throttle dans la même transaction verrouillée.';

commit;
