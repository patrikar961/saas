-- CORNER69 V90 — revalidation atomique de la session lors d'une action livreur.
-- À appliquer après V89. Une requête déjà authentifiée côté Edge ne peut plus
-- modifier une commande après révocation/désactivation du livreur.
begin;

drop function if exists public.tenant_courier_order_mark_v89(uuid, uuid, uuid, text, text);

create or replace function public.tenant_courier_order_mark_v90(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_session_token_hash text,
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
  v_session_expiry timestamptz;
  v_courier_active boolean;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_session_token_hash is null or p_session_token_hash !~ '^[0-9a-f]{64}$'
     or p_expected_status not in ('en_cours','confirmee','preparee','expediee')
     or p_new_status not in ('expediee','livree')
     or (p_new_status = 'expediee' and p_expected_status <> 'preparee')
     or (p_new_status = 'livree' and p_expected_status <> 'expediee') then
    raise exception using errcode = '22023', message = 'Invalid courier order transition';
  end if;

  -- Même verrou que la désactivation, les sessions et les opérations GPS.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  -- La session doit encore exister et être valide APRÈS obtention du verrou.
  select expire_le into v_session_expiry
  from public.tenant_courier_sessions
  where boutique_id = p_boutique_id
    and courier_id = p_courier_id
    and token_hash = p_session_token_hash
  for update;
  if not found or v_session_expiry <= clock_timestamp() then
    return false;
  end if;

  select actif into v_courier_active
  from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;
  if v_courier_active is distinct from true then
    return false;
  end if;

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

revoke all on function public.tenant_courier_order_mark_v90(uuid, uuid, uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_order_mark_v90(uuid, uuid, uuid, text, text, text)
  to service_role;
comment on function public.tenant_courier_order_mark_v90(uuid, uuid, uuid, text, text, text) is
  'CORNER69 V90: session et livreur revalidés sous verrou avant transition commande et purge GPS atomiques.';

commit;
