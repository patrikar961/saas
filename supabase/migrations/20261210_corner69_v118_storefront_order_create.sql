-- CORNER69 V118 — création de commande centrale (checkout tenant-aware).
-- Contrat : CONTRAT-CHECKOUT-CENTRAL-V71.md. Appelée UNIQUEMENT par l'Edge Function
-- tenant-storefront-api (service_role). Le navigateur n'a aucun accès direct.
--
-- Format de stock normalisé (tenant_products.stock, jsonb) :
--   {}                                  -> stock non suivi (illimité)
--   {"etat":"rupture"}                  -> indisponible
--   {"quantite": 12}                    -> suivi au niveau produit
--   {"options": {"<id variante>": 3}}   -> suivi par variante (prioritaire si la variante est choisie)
-- Toute quantité suivie est décrémentée dans la même transaction que la commande,
-- et restituée par trigger si la commande passe à "annulee".
begin;

alter table public.tenant_orders add column if not exists idem_key text;
create unique index if not exists tenant_orders_idem_uidx
  on public.tenant_orders (boutique_id, idem_key) where idem_key is not null;
create unique index if not exists tenant_orders_ref_uidx
  on public.tenant_orders (boutique_id, ref);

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
     or p_paiement not in ('especes') then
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
  if p_mode = 'envoi' then
    return jsonb_build_object('ok', false, 'reason', 'mode_unsupported');
  end if;
  if p_mode = 'livraison' and p_paiement <> 'especes' then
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

revoke all on function public.tenant_storefront_order_create_v118(uuid,text,text,text,jsonb,jsonb,text,text)
  from public, anon, authenticated;
grant execute on function public.tenant_storefront_order_create_v118(uuid,text,text,text,jsonb,jsonb,text,text)
  to service_role;

-- Restitution du stock à l'annulation (une seule fois par commande).
create or replace function public.tenant_orders_restore_stock_v118()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare l jsonb; v_cur numeric;
begin
  -- Restitution unique : jamais depuis une commande déjà annulée ou archivée.
  if new.statut = 'annulee' and old.statut not in ('annulee', 'archivee') then
    for l in select * from jsonb_array_elements(coalesce(old.lignes, '[]'::jsonb)) loop
      if l->>'stock_suivi' = 'option' then
        update public.tenant_products
           set stock = jsonb_set(stock, array['options', l->>'option'],
               to_jsonb(coalesce((stock->'options'->>(l->>'option'))::int, 0) + (l->>'qte')::int)), maj_le = now()
         where boutique_id = new.boutique_id and id = l->>'id' and (stock->'options') ? (l->>'option');
      elsif l->>'stock_suivi' = 'produit' then
        update public.tenant_products
           set stock = jsonb_set(stock, array['quantite'],
               to_jsonb(coalesce((stock->>'quantite')::int, 0) + (l->>'qte')::int)), maj_le = now()
         where boutique_id = new.boutique_id and id = l->>'id' and stock ? 'quantite';
      end if;
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.tenant_orders_restore_stock_v118() from public, anon, authenticated;

drop trigger if exists tenant_orders_restore_stock_v118 on public.tenant_orders;
create trigger tenant_orders_restore_stock_v118
  after update of statut on public.tenant_orders
  for each row execute function public.tenant_orders_restore_stock_v118();

commit;
