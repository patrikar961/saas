-- CORNER69 V99 — transitions de statut commerçant sérialisées avec le GPS.
-- Le changement de statut partage le verrou boutique 70070 avec les lectures
-- de tournée/notes, affectations, sessions livreur et positions live.
begin;

create or replace function public.tenant_business_order_set_status_atomic_v99(
  p_boutique_id uuid,
  p_order_id uuid,
  p_new_status text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.tenant_orders%rowtype;
  v_allowed boolean := false;
begin
  if p_boutique_id is null or p_order_id is null or p_new_status is null
     or p_new_status not in ('en_cours','confirmee','preparee','expediee','livree','annulee','archivee') then
    raise exception using errcode = '22023', message = 'Invalid order status transition payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select * into v_order
  from public.tenant_orders
  where boutique_id = p_boutique_id and id = p_order_id
  for update;
  if not found then
    return jsonb_build_object('reason', 'not_found');
  end if;

  v_allowed := p_new_status = v_order.statut or
    (v_order.statut = 'en_cours' and p_new_status in ('confirmee','annulee')) or
    (v_order.statut = 'confirmee' and p_new_status in ('preparee','annulee')) or
    (v_order.statut = 'preparee' and p_new_status in ('expediee','annulee')) or
    (v_order.statut = 'expediee' and p_new_status in ('livree','annulee')) or
    (v_order.statut in ('livree','annulee') and p_new_status = 'archivee');

  if not v_allowed then
    return jsonb_build_object('reason', 'invalid_transition', 'previous', v_order.statut);
  end if;

  update public.tenant_orders
  set statut = p_new_status, maj_le = clock_timestamp()
  where boutique_id = p_boutique_id and id = p_order_id
  returning * into v_order;

  -- Toute clôture retire la position GPS publique ; l'affectation historique
  -- est conservée pour l'historique et les vues commerçant.
  if p_new_status in ('livree','annulee','archivee') then
    delete from public.tenant_courier_live_positions
    where boutique_id = p_boutique_id and order_id = p_order_id;
  end if;

  return jsonb_build_object('item', jsonb_build_object(
    'id', v_order.id,
    'ref', v_order.ref,
    'statut', v_order.statut,
    'maj_le', v_order.maj_le
  ));
end;
$$;

revoke all on function public.tenant_business_order_set_status_atomic_v99(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.tenant_business_order_set_status_atomic_v99(uuid, uuid, text)
  to service_role;
comment on function public.tenant_business_order_set_status_atomic_v99(uuid, uuid, text) is
  'CORNER69 V99: transition de statut owner sérialisée avec les opérations GPS et purge de position à la clôture.';

commit;
