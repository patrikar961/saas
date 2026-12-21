-- V275 — Suivi du livreur : le client garde la DERNIÈRE position connue jusqu'à 10 minutes (au lieu de 2).
-- Une page web ne peut pas utiliser le GPS en arrière-plan (limite iPhone / Android). Quand le livreur quitte la page,
-- sa position n'est plus effacée : le client voit « dernière position à HH:MM (il y a N min) ».
-- Mêmes garanties qu'en V88 : jeton de suivi vérifié, OFF commerçant respecté (purge), commande terminée = purge,
-- verrou boutique partagé avec les écritures GPS. Seule la durée de validité change : 120 s → 600 s.
-- Le livreur peut toujours retirer sa position immédiatement (« Masquer ma position »).
create or replace function public.tenant_courier_tracking_gps_read_v88(p_boutique_id uuid, p_order_ref text, p_tracking_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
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
    and v_position.maj_le >= v_now - interval '600 seconds';
  if found and not v_recent then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = v_order_id;
  end if;
  if v_recent then
    return jsonb_build_object(
      'ok', true, 'active', true, 'poll', true,
      'position', jsonb_build_object(
        'lat', v_position.lat, 'lng', v_position.lng,
        'precision_m', v_position.precision_m, 'maj_le', v_position.maj_le,
        'age_s', floor(extract(epoch from (v_now - v_position.maj_le)))::int
      )
    );
  end if;
  return jsonb_build_object('ok', true, 'active', false, 'poll', true, 'position', null);
end;
$function$;

-- Même durée pour la purge automatique (V69/V107/V108/V180) : 2 minutes → 10 minutes.
-- Sans cela, la dernière position serait effacée dès l'envoi suivant d'une autre livraison.
create or replace function public.corner69_purge_stale_courier_positions()
 returns bigint
 language plpgsql
 security definer
 set search_path to 'pg_catalog'
as $function$
declare
  v_deleted bigint := 0;
begin
  delete from public.tenant_courier_live_positions
  where maj_le < now() - interval '10 minutes';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$function$;
