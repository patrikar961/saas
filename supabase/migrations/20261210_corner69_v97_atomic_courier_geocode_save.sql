-- CORNER69 V97 — sauvegarde atomique du cache de géocodage par le livreur.
-- Une ancienne requête ne doit pas écrire après révocation ou réaffectation.
begin;

create or replace function public.tenant_courier_order_geo_save_v97(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_session_token_hash text,
  p_lat double precision,
  p_lng double precision,
  p_adresse_hash text
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_expiry timestamptz;
  v_active boolean;
  v_order public.tenant_orders%rowtype;
  v_assigned boolean;
  v_now timestamptz;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_session_token_hash is null
     or p_session_token_hash !~ '^[0-9a-f]{64}$'
     or p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180
     or p_adresse_hash is null or length(p_adresse_hash) < 1 or length(p_adresse_hash) > 64 then
    raise exception using errcode = '22023', message = 'Invalid courier geocode payload';
  end if;

  -- Ordre commun à toutes les opérations de sécurité GPS et de tournée.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select s.expire_le into v_expiry
  from public.tenant_courier_sessions s
  where s.boutique_id = p_boutique_id
    and s.courier_id = p_courier_id
    and s.token_hash = p_session_token_hash
  for update;
  v_now := clock_timestamp();
  if not found or v_expiry <= v_now then
    return false;
  end if;

  select c.actif into v_active
  from public.tenant_couriers c
  where c.boutique_id = p_boutique_id and c.id = p_courier_id
  for update;
  if not found or v_active is distinct from true then
    return false;
  end if;

  select o.* into v_order
  from public.tenant_orders o
  where o.boutique_id = p_boutique_id and o.id = p_order_id
  for update;
  if not found
     or coalesce(v_order.client->>'mode', 'livraison') <> 'livraison'
     or coalesce(v_order.statut, '') in ('annulee', 'archivee')
     or (v_order.statut = 'livree' and v_order.maj_le <= v_now - interval '24 hours') then
    return false;
  end if;

  perform 1 from public.tenant_order_assignments a
  where a.boutique_id = p_boutique_id
    and a.order_id = p_order_id
    and a.courier_id = p_courier_id
  for update;
  if not found then
    return false;
  end if;

  insert into public.tenant_order_geo
    (boutique_id, order_id, lat, lng, adresse_hash, maj_le)
  values
    (p_boutique_id, p_order_id, p_lat, p_lng, p_adresse_hash, v_now)
  on conflict (boutique_id, order_id) do update
    set lat = excluded.lat,
        lng = excluded.lng,
        adresse_hash = excluded.adresse_hash,
        maj_le = excluded.maj_le;

  return true;
end;
$$;

revoke all on function public.tenant_courier_order_geo_save_v97(uuid, uuid, uuid, text, double precision, double precision, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_order_geo_save_v97(uuid, uuid, uuid, text, double precision, double precision, text)
  to service_role;
comment on function public.tenant_courier_order_geo_save_v97(uuid, uuid, uuid, text, double precision, double precision, text) is
  'CORNER69 V97: écrit le cache de géocodage uniquement si la session, le livreur actif et l’affectation sont encore valides sous le verrou boutique.';

commit;
