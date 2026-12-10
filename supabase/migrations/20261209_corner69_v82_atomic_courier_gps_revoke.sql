-- CORNER69 V82 — throttling GPS et validation de l'affectation dans la même transaction.
-- À appliquer après V80. Évite qu'un geo-live rapide retourne "throttled"
-- avant d'avoir revérifié l'opt-in, le statut, l'affectation et l'état actif du livreur.
begin;

create or replace function public.tenant_courier_gps_live_save_v82(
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
  v_courier_active boolean;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_precision_m is not null and (p_precision_m < 0 or p_precision_m > 5000)) then
    raise exception using errcode = '22023', message = 'Invalid GPS payload';
  end if;

  -- Même verrou que V70/V77 : un OFF boutique est prioritaire/sérialisé.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  -- L'état actif du livreur est contrôlé sous le même verrou que la
  -- révocation. Une requête déjà authentifiée ne peut pas ressusciter le GPS.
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

revoke all on function public.tenant_courier_gps_live_save_v82(uuid, uuid, uuid, double precision, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_gps_live_save_v82(uuid, uuid, uuid, double precision, double precision, double precision)
  to service_role;
comment on function public.tenant_courier_gps_live_save_v82(uuid, uuid, uuid, double precision, double precision, double precision) is
  'CORNER69 V82: validation GPS, affectation et anti-throttle dans la même transaction verrouillée.';


-- Révocation atomique du livreur : partage le verrou avec geo-live,
-- invalide son compte, ses sessions et ses positions avant de rendre la main.
create or replace function public.tenant_courier_disable_atomic_v82(
  p_boutique_id uuid,
  p_courier_id uuid
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  if p_boutique_id is null or p_courier_id is null then
    raise exception using errcode = '22023', message = 'Invalid courier revoke payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  update public.tenant_couriers
  set actif = false, maj_le = now()
  where boutique_id = p_boutique_id and id = p_courier_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then return false; end if;

  delete from public.tenant_courier_sessions
  where boutique_id = p_boutique_id and courier_id = p_courier_id;

  delete from public.tenant_courier_live_positions
  where boutique_id = p_boutique_id and courier_id = p_courier_id;

  return true;
end;
$$;

revoke all on function public.tenant_courier_disable_atomic_v82(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_disable_atomic_v82(uuid, uuid)
  to service_role;
comment on function public.tenant_courier_disable_atomic_v82(uuid, uuid) is
  'CORNER69 V82: désactivation, révocation des sessions et purge GPS atomiques sous verrou boutique.';


-- Suppression sûre : le contrôle de l'historique et la suppression partagent
-- le verrou de tournée/GPS, pour éviter une affectation créée entre les deux.
create or replace function public.tenant_courier_delete_if_unused_v82(
  p_boutique_id uuid,
  p_courier_id uuid
) returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_boutique_id is null or p_courier_id is null then
    raise exception using errcode = '22023', message = 'Invalid courier delete payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 53053));

  perform 1 from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;
  if not found then return 'not_found'; end if;

  if exists (
    select 1 from public.tenant_order_assignments
    where boutique_id = p_boutique_id and courier_id = p_courier_id
  ) or exists (
    select 1 from public.tenant_order_notes
    where boutique_id = p_boutique_id and courier_id = p_courier_id
  ) then
    return 'has_history';
  end if;

  delete from public.tenant_courier_sessions
  where boutique_id = p_boutique_id and courier_id = p_courier_id;
  delete from public.tenant_courier_live_positions
  where boutique_id = p_boutique_id and courier_id = p_courier_id;
  delete from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id;

  return 'deleted';
end;
$$;

revoke all on function public.tenant_courier_delete_if_unused_v82(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_delete_if_unused_v82(uuid, uuid)
  to service_role;
comment on function public.tenant_courier_delete_if_unused_v82(uuid, uuid) is
  'CORNER69 V82: contrôle atomique de l’historique puis suppression du livreur sous verrous GPS et tournée.';

commit;
