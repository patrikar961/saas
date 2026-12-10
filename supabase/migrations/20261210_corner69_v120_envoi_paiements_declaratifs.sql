-- CORNER69 V120 — envoi de colis et paiements déclaratifs en central.
-- Additif et idempotent. Remplace la fonction de création V118 (même signature) et ajoute :
--  * tenant_storefront_declare_payment_v120 : le client déclare son paiement (hash / codes / référence) ;
--  * tenant_business_order_set_payment_v120 : le commerçant confirme ou annule la réception ;
--  * tenant_business_order_pcs_codes_v120 : lecture des codes PCS sur demande uniquement ;
--  * un garde-fou : une commande d'envoi ne peut pas passer expediee / livree sans paiement reçu.

create or replace function public.tenant_storefront_order_create_v118(
  p_boutique_id uuid,
  p_idem text,
  p_ref text,
  p_token_hash text,
  p_items jsonb,
  p_client jsonb,
  p_mode text,
  p_paiement text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_set jsonb;
  v_liv jsonb;
  v_modes jsonb;
  v_exist public.tenant_orders%rowtype;
  v_item jsonb;
  v_merged jsonb := '{}'::jsonb;
  v_key text;
  v_pid text;
  v_oid text;
  v_qte int;
  v_prod public.tenant_products%rowtype;
  v_opt jsonb;
  v_unit numeric;
  v_nom text;
  v_lines jsonb := '[]'::jsonb;
  v_sous numeric := 0;
  v_frais numeric := 0;
  v_total numeric;
  v_min numeric;
  v_seuil numeric;
  v_cfrais numeric;
  v_dispo numeric;
  v_suivi boolean;
  v_scope text;
  v_client jsonb;
  v_order_id uuid;
begin
  if p_boutique_id is null or p_idem is null or p_idem !~ '^[A-Za-z0-9_-]{24,100}$'
     or p_ref is null or p_ref !~ '^[A-Z0-9]{8,16}$'
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40
     or jsonb_typeof(p_client) is distinct from 'object'
     or p_mode not in ('meetup','livraison','envoi')
     or p_paiement not in ('especes','crypto','pcs','virement') then
    raise exception using errcode = '22023', message = 'Invalid storefront order payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  -- Idempotence : un rejeu renvoie la commande déjà créée, sans rien décrémenter.
  select * into v_exist from public.tenant_orders
   where boutique_id = p_boutique_id and idem_key = p_idem;
  if found then
    return jsonb_build_object('ok', true, 'replayed', true, 'ref', v_exist.ref,
      'statut', v_exist.statut, 'total', (v_exist.totaux->>'total')::numeric);
  end if;

  if exists (select 1 from public.tenant_orders where boutique_id = p_boutique_id and ref = p_ref) then
    return jsonb_build_object('ok', false, 'reason', 'ref_conflict');
  end if;

  select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
  v_set := coalesce(v_set, '{}'::jsonb);
  v_modes := coalesce(v_set->'modes', '{}'::jsonb);
  v_liv := coalesce(v_set->'livraison', '{}'::jsonb);

  -- Mode ouvert ? Sans réglage explicite : retrait et livraison ouverts, envoi fermé.
  if coalesce((v_modes->>p_mode)::boolean, p_mode <> 'envoi') is not true then
    return jsonb_build_object('ok', false, 'reason', 'mode_closed');
  end if;
  -- V120 : espèces pour retrait et livraison ; crypto, PCS ou virement (déclaratifs) pour l'envoi uniquement.
  if (p_mode = 'envoi') <> (p_paiement <> 'especes') then
    return jsonb_build_object('ok', false, 'reason', 'payment_unsupported');
  end if;

  -- Fusion des lignes identiques (même produit + même variante).
  for v_item in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = '22023', message = 'Invalid item';
    end if;
    v_pid := coalesce(v_item->>'id', '');
    v_oid := coalesce(v_item->>'option', '');
    if v_pid !~ '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$' or (v_oid <> '' and v_oid !~ '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$') then
      return jsonb_build_object('ok', false, 'reason', 'invalid_item');
    end if;
    begin
      v_qte := (v_item->>'qte')::int;
    exception when others then
      return jsonb_build_object('ok', false, 'reason', 'invalid_quantity');
    end;
    if v_qte is null or v_qte < 1 or v_qte > 99 then
      return jsonb_build_object('ok', false, 'reason', 'invalid_quantity');
    end if;
    v_key := v_pid || '|' || v_oid;
    v_merged := jsonb_set(v_merged, array[v_key],
      to_jsonb(coalesce((v_merged->>v_key)::int, 0) + v_qte));
  end loop;

  -- Lecture autoritative, dans un ordre stable (pas de deadlock entre commandes concurrentes).
  for v_key in select k from jsonb_object_keys(v_merged) as k order by k loop
    v_pid := split_part(v_key, '|', 1);
    v_oid := split_part(v_key, '|', 2);
    v_qte := (v_merged->>v_key)::int;
    if v_qte > 99 then
      raise exception using errcode = 'P0001', message = 'invalid_quantity';
    end if;

    select * into v_prod from public.tenant_products
     where boutique_id = p_boutique_id and id = v_pid for update;
    if not found or v_prod.actif is not true then
      raise exception using errcode = 'P0001', message = 'product_unavailable|' || v_pid;
    end if;
    if coalesce(v_prod.stock->>'etat', '') = 'rupture' then
      raise exception using errcode = 'P0001', message = 'out_of_stock|' || v_pid;
    end if;

    v_unit := v_prod.prix;
    v_nom := v_prod.nom;
    if v_oid <> '' then
      select o into v_opt from jsonb_array_elements(coalesce(v_prod.contenu->'options', '[]'::jsonb)) o
       where o->>'id' = v_oid limit 1;
      if v_opt is null then
        raise exception using errcode = 'P0001', message = 'product_unavailable|' || v_pid;
      end if;
      v_unit := (v_opt->>'prix')::numeric;
    elsif jsonb_array_length(coalesce(v_prod.contenu->'options', '[]'::jsonb)) > 0 then
      -- Produit à variantes : la variante est obligatoire.
      raise exception using errcode = 'P0001', message = 'option_required|' || v_pid;
    end if;

    v_suivi := false;
    v_scope := null;
    if v_oid <> '' and (v_prod.stock->'options') ? v_oid then
      v_scope := 'option'; v_suivi := true;
      v_dispo := (v_prod.stock->'options'->>v_oid)::numeric;
    elsif v_prod.stock ? 'quantite' then
      v_scope := 'produit'; v_suivi := true;
      v_dispo := (v_prod.stock->>'quantite')::numeric;
    end if;
    if v_suivi then
      if v_dispo is null or v_dispo < v_qte then
        raise exception using errcode = 'P0001', message = 'insufficient_stock|' || v_pid || '|' || greatest(coalesce(v_dispo, 0), 0)::text;
      end if;
      if v_scope = 'option' then
        update public.tenant_products
           set stock = jsonb_set(stock, array['options', v_oid], to_jsonb((v_dispo - v_qte)::int)), maj_le = now()
         where boutique_id = p_boutique_id and id = v_pid;
      else
        update public.tenant_products
           set stock = jsonb_set(stock, array['quantite'], to_jsonb((v_dispo - v_qte)::int)), maj_le = now()
         where boutique_id = p_boutique_id and id = v_pid;
      end if;
    end if;

    v_sous := v_sous + round(v_unit * v_qte, 2);
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'id', v_pid, 'option', v_oid, 'nom', v_nom,
      'option_nom', coalesce(v_opt->>'nom', ''),
      'prix', v_unit, 'qte', v_qte,
      'stock_suivi', case when v_suivi then v_scope else null end));
    v_opt := null;
  end loop;

  -- Frais : explicites, lus dans les réglages. Retrait = 0. Sinon configuration obligatoire.
  v_min := coalesce((v_liv->>'minimum')::numeric, 0);
  if v_sous < v_min then
    raise exception using errcode = 'P0001', message = 'minimum_not_reached';
  end if;
  if p_mode <> 'meetup' then
    if not (v_liv ? 'frais') or not (v_liv ? 'gratuiteAPartirDe') then
      raise exception using errcode = 'P0001', message = 'fees_not_configured';
    end if;
    v_cfrais := (v_liv->>'frais')::numeric;
    v_seuil := (v_liv->>'gratuiteAPartirDe')::numeric;
    v_frais := case when v_seuil > 0 and v_sous >= v_seuil then 0 else v_cfrais end;
  end if;
  v_total := v_sous + v_frais;

  v_client := p_client
    || jsonb_build_object('mode', p_mode, 'paiement', p_paiement, 'paye_etat', 'attendu');

  insert into public.tenant_orders (boutique_id, ref, statut, client, lignes, totaux, suivi_hash, idem_key)
  values (p_boutique_id, p_ref, 'en_cours', v_client, v_lines,
          jsonb_build_object('sous_total', v_sous, 'frais', v_frais, 'total', v_total),
          p_token_hash, p_idem)
  returning id into v_order_id;

  return jsonb_build_object('ok', true, 'replayed', false, 'ref', p_ref, 'statut', 'en_cours',
    'total', v_total, 'sous_total', v_sous, 'frais', v_frais, 'order_id', v_order_id);
exception
  when sqlstate 'P0001' then
    -- l'exception annule aussi les décréments de stock de ce bloc
    return jsonb_build_object('ok', false, 'reason', split_part(sqlerrm, '|', 1),
      'product', nullif(split_part(sqlerrm, '|', 2), ''),
      'available', nullif(split_part(sqlerrm, '|', 3), '')::numeric);
end;
$$;


-- ---------------------------------------------------------------------------
-- Le client déclare son paiement (commande d'envoi uniquement).
create or replace function public.tenant_storefront_declare_payment_v120(
  p_boutique_id uuid, p_ref text, p_token_hash text, p_moyen text, p_valeur text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  o public.tenant_orders%rowtype;
  v text := trim(coalesce(p_valeur, ''));
  patch jsonb;
begin
  if p_boutique_id is null or p_ref is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid payload';
  end if;
  select * into o from public.tenant_orders
   where boutique_id = p_boutique_id and ref = upper(trim(p_ref)) and suivi_hash = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.client->>'mode' <> 'envoi' or o.client->>'paiement' not in ('crypto','pcs','virement') then
    return jsonb_build_object('ok', false, 'reason', 'not_declarable');
  end if;
  if o.statut in ('annulee','archivee') then return jsonb_build_object('ok', false, 'reason', 'order_closed'); end if;
  if coalesce(o.client->>'paye_etat','attendu') = 'recu' then return jsonb_build_object('ok', false, 'reason', 'already_received'); end if;
  if p_moyen is not null and p_moyen <> '' and p_moyen <> o.client->>'paiement' then
    return jsonb_build_object('ok', false, 'reason', 'wrong_method');
  end if;

  if o.client->>'paiement' = 'crypto' then
    v := regexp_replace(v, '\s', '', 'g');
    if not (v ~ '^0x[0-9a-fA-F]{64}$' or v ~ '^[0-9a-fA-F]{64}$') then
      return jsonb_build_object('ok', false, 'reason', 'invalid_hash');
    end if;
    patch := jsonb_build_object('hash_crypto', v);
  elsif o.client->>'paiement' = 'pcs' then
    if v !~ '[0-9]' or length(v) > 400 or array_length(regexp_split_to_array(trim(both E'\n' from v), E'\n+'), 1) > 10 then
      return jsonb_build_object('ok', false, 'reason', 'invalid_codes');
    end if;
    patch := jsonb_build_object('codes_pcs', v);
  else
    if v !~ '^[A-Za-z0-9._ -]{4,60}$' then
      return jsonb_build_object('ok', false, 'reason', 'invalid_reference');
    end if;
    patch := jsonb_build_object('ref_virement', v);
  end if;

  update public.tenant_orders
     set client = client || patch || jsonb_build_object('paye_etat', 'declare', 'paye_declare_le', now()), maj_le = now()
   where boutique_id = o.boutique_id and id = o.id;
  return jsonb_build_object('ok', true, 'etat', 'declare');
end;
$$;

-- Le commerçant confirme (ou annule) la réception des fonds.
create or replace function public.tenant_business_order_set_payment_v120(
  p_boutique_id uuid, p_order_id uuid, p_recu boolean
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare o public.tenant_orders%rowtype;
begin
  select * into o from public.tenant_orders where boutique_id = p_boutique_id and id = p_order_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.client->>'mode' <> 'envoi' then return jsonb_build_object('ok', false, 'reason', 'not_declarative'); end if;
  if o.statut in ('annulee','archivee') then return jsonb_build_object('ok', false, 'reason', 'order_closed'); end if;
  if p_recu is not true and o.statut in ('expediee','livree') then
    return jsonb_build_object('ok', false, 'reason', 'already_shipped');
  end if;
  update public.tenant_orders
     set client = case when p_recu
           then client || jsonb_build_object('paye_etat', 'recu', 'paye_recu_le', now())
           else (client - 'paye_recu_le') || jsonb_build_object('paye_etat', case when client ? 'paye_declare_le' then 'declare' else 'attendu' end) end,
         maj_le = now()
   where boutique_id = o.boutique_id and id = o.id
   returning * into o;
  return jsonb_build_object('ok', true, 'paye_etat', o.client->>'paye_etat');
end;
$$;

-- Les codes PCS valent de l'argent : lecture explicite, commande par commande.
create or replace function public.tenant_business_order_pcs_codes_v120(p_boutique_id uuid, p_order_id uuid)
returns jsonb language sql security definer set search_path = pg_catalog, public as $$
  select jsonb_build_object('ok', true, 'codes', coalesce(client->>'codes_pcs', ''))
    from public.tenant_orders where boutique_id = p_boutique_id and id = p_order_id and client->>'paiement' = 'pcs'
  union all select jsonb_build_object('ok', false, 'reason', 'not_found')
   where not exists (select 1 from public.tenant_orders where boutique_id = p_boutique_id and id = p_order_id and client->>'paiement' = 'pcs')
  limit 1;
$$;

-- Garde-fou : rien ne part (expédié / livré) tant que le paiement d'un envoi n'est pas reçu.
create or replace function public.tenant_orders_payment_guard_v120()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if new.statut in ('expediee','livree') and new.statut is distinct from old.statut
     and new.client->>'mode' = 'envoi' and coalesce(new.client->>'paye_etat','attendu') <> 'recu' then
    raise exception using errcode = 'P0001', message = 'payment_required';
  end if;
  return new;
end;
$$;
drop trigger if exists tenant_orders_payment_guard_v120 on public.tenant_orders;
create trigger tenant_orders_payment_guard_v120
  before update of statut on public.tenant_orders
  for each row execute function public.tenant_orders_payment_guard_v120();

do $$ declare f text; begin
  foreach f in array array[
    'tenant_storefront_order_create_v118(uuid,text,text,text,jsonb,jsonb,text,text)',
    'tenant_storefront_declare_payment_v120(uuid,text,text,text,text)',
    'tenant_business_order_set_payment_v120(uuid,uuid,boolean)',
    'tenant_business_order_pcs_codes_v120(uuid,uuid)',
    'tenant_orders_payment_guard_v120()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
