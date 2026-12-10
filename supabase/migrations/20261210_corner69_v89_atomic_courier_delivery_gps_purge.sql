-- CORNER69 V89 — transition livreur et purge GPS atomiques.
-- À appliquer après V88. Le changement de statut est sérialisé avec geo-live
-- et la lecture publique ; une livraison ne laisse pas de position résiduelle.
begin;

create or replace function public.tenant_courier_order_mark_v89(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_expected_status text,
  p_new_status text
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_status text;
  v_assigned_courier uuid;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_expected_status not in ('en_cours','confirmee','preparee','expediee')
     or p_new_status not in ('expediee','livree')
     or (p_new_status = 'expediee' and p_expected_status <> 'preparee')
     or (p_new_status = 'livree' and p_expected_status <> 'expediee') then
    raise exception using errcode = '22023', message = 'Invalid courier order transition';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select statut into v_status
  from public.tenant_orders
  where boutique_id = p_boutique_id and id = p_order_id
  for update;
  if not found or v_status is distinct from p_expected_status then
    return false;
  end if;

  select courier_id into v_assigned_courier
  from public.tenant_order_assignments
  where boutique_id = p_boutique_id and order_id = p_order_id
  for update;
  if v_assigned_courier is distinct from p_courier_id then
    return false;
  end if;

  update public.tenant_orders
  set statut = p_new_status, maj_le = clock_timestamp()
  where boutique_id = p_boutique_id and id = p_order_id
    and statut = p_expected_status;
  if not found then return false; end if;

  if p_new_status = 'livree' then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
  end if;

  return true;
end;
$$;

revoke all on function public.tenant_courier_order_mark_v89(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_order_mark_v89(uuid, uuid, uuid, text, text)
  to service_role;
comment on function public.tenant_courier_order_mark_v89(uuid, uuid, uuid, text, text) is
  'CORNER69 V89: transition d’étape du livreur et purge GPS à la livraison atomiques sous verrou boutique.';

commit;
