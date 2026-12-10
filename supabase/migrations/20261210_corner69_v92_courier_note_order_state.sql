-- CORNER69 V92 — refuser les notes livreur sur une commande terminale ou non livrable.
-- À appliquer après V91. Le contrôle est effectué sous le verrou boutique
-- au moment de l'insertion, et non uniquement dans l'Edge Function.
begin;

create or replace function public.tenant_courier_order_note_create_v91(
  p_boutique_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_session_token_hash text,
  p_texte text
) returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_session_expiry timestamptz;
  v_courier_active boolean;
  v_assigned_courier uuid;
  v_created_at timestamptz;
  v_order_status text;
  v_order_mode text;
begin
  if p_boutique_id is null or p_order_id is null or p_courier_id is null
     or p_session_token_hash is null or p_session_token_hash !~ '^[0-9a-f]{64}$'
     or p_texte is null or char_length(btrim(p_texte)) not between 1 and 400 then
    raise exception using errcode = '22023', message = 'Invalid courier note';
  end if;

  -- Même verrou boutique que les actions GPS, révocations et transitions.
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select expire_le into v_session_expiry
  from public.tenant_courier_sessions
  where boutique_id = p_boutique_id
    and courier_id = p_courier_id
    and token_hash = p_session_token_hash
  for update;
  if not found or v_session_expiry <= clock_timestamp() then
    return null;
  end if;

  select actif into v_courier_active
  from public.tenant_couriers
  where boutique_id = p_boutique_id and id = p_courier_id
  for update;
  if v_courier_active is distinct from true then
    return null;
  end if;

  select statut, coalesce(client->>'mode', 'livraison')
    into v_order_status, v_order_mode
  from public.tenant_orders
  where boutique_id = p_boutique_id and id = p_order_id
  for update;
  if not found
     or v_order_mode <> 'livraison'
     or v_order_status in ('livree', 'annulee', 'archivee') then
    return null;
  end if;

  select courier_id into v_assigned_courier
  from public.tenant_order_assignments
  where boutique_id = p_boutique_id and order_id = p_order_id
  for update;
  if v_assigned_courier is distinct from p_courier_id then
    return null;
  end if;

  insert into public.tenant_order_notes (boutique_id, order_id, courier_id, texte)
  values (p_boutique_id, p_order_id, p_courier_id, btrim(p_texte))
  returning cree_le into v_created_at;

  return v_created_at;
end;
$$;

revoke all on function public.tenant_courier_order_note_create_v91(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.tenant_courier_order_note_create_v91(uuid, uuid, uuid, text, text)
  to service_role;
comment on function public.tenant_courier_order_note_create_v91(uuid, uuid, uuid, text, text) is
  'CORNER69 V92: V91 + contrôle atomique du mode livraison et du statut non terminal avant insertion de note.';

commit;
