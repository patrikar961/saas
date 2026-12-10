-- CORNER69 V77 — écriture GPS sérialisée avec la révocation boutique.
-- Cette fonction prend le même verrou advisory que tenant_settings_save_atomic
-- (V70) : un OFF commerçant et un geo-live concurrent ont donc un ordre
-- transactionnel déterministe. Une écriture tardive ne peut pas ressusciter
-- une position après la purge du OFF. À appliquer après V70.
begin;

create or replace function public.tenant_courier_gps_live_save(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_precision_m double precision
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_settings jsonb;
  v_status text;
  v_assigned_courier uuid;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_precision_m is not null and (p_precision_m < 0 or p_precision_m > 5000)) then
    raise exception using errcode = '22023', message = 'Invalid GPS payload';
  end if;

  -- Même clé et même ordre de verrouillage que tenant_settings_save_atomic.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select donnees into v_settings
  from public.tenant_settings
  where boutique_id = p_boutique_id
  for update;

  if not public.tenant_setting_gps_enabled(coalesce(v_settings, '{}'::jsonb)) then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
    return false;
  end if;

  -- Verrouille aussi la commande : une livraison terminée concurrente
  -- attendra l'upsert puis purgera, ou sera vue avant toute écriture GPS.
  select statut into v_status
  from public.tenant_orders
  where boutique_id = p_boutique_id and id = p_order_id
  for update;

  -- Le verrou d'affectation empêche une réattribution simultanée pendant
  -- la validation et l'enregistrement de cette position.
  select courier_id into v_assigned_courier
  from public.tenant_order_assignments
  where boutique_id = p_boutique_id and order_id = p_order_id
  for update;

  if v_status is distinct from 'expediee' or v_assigned_courier is distinct from p_courier_id then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
    return false;
  end if;

  insert into public.tenant_courier_live_positions
    (boutique_id, order_id, courier_id, lat, lng, precision_m, maj_le)
  values
    (p_boutique_id, p_order_id, p_courier_id, p_lat, p_lng, p_precision_m, now())
  on conflict (boutique_id, order_id) do update
    set courier_id = excluded.courier_id,
        lat = excluded.lat, lng = excluded.lng,
        precision_m = excluded.precision_m, maj_le = excluded.maj_le;

  return true;
end;
$$;

revoke all on function public.tenant_courier_gps_live_save(uuid, uuid, uuid, double precision, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_gps_live_save(uuid, uuid, uuid, double precision, double precision, double precision)
  to service_role;
comment on function public.tenant_courier_gps_live_save(uuid, uuid, uuid, double precision, double precision, double precision) is
  'CORNER69 V77: enregistre une position GPS sous le même verrou transactionnel que la désactivation du suivi boutique.';


-- L'arrêt explicite du livreur est sérialisé avec les écritures GPS.
create or replace function public.tenant_courier_gps_live_stop(
  p_boutique_id uuid,
  p_courier_id uuid
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_boutique_id is null or p_courier_id is null then
    raise exception using errcode = '22023', message = 'Invalid GPS stop payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  delete from public.tenant_courier_live_positions
  where boutique_id = p_boutique_id and courier_id = p_courier_id;

  return true;
end;
$$;

revoke all on function public.tenant_courier_gps_live_stop(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_gps_live_stop(uuid, uuid)
  to service_role;
comment on function public.tenant_courier_gps_live_stop(uuid, uuid) is
  'CORNER69 V77: arrête le partage GPS du livreur sous le même verrou transactionnel que les écritures et le OFF boutique.';

commit;
