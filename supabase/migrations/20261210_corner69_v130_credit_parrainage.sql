-- CORNER69 V130 — crédit automatique du gain de parrainage (« avoir »). Additif et idempotent.
--  * livraison de la commande du filleul  → le parrain reçoit un avoir (grand livre, une ligne par commande source) ;
--  * commande suivante du parrain (même téléphone) → l'avoir est déduit automatiquement, dans la même transaction ;
--  * commande annulée après usage d'un avoir → l'avoir est restitué ;
--  * sans avoir ni code, la création de commande passe EXACTEMENT par le même chemin qu'avant (V118).
create table if not exists public.tenant_referral_credit_ledger (
  id bigint generated always as identity primary key,
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  client_key text not null,
  order_id uuid not null,
  type text not null check (type in ('gain','usage','remboursement')),
  montant numeric not null check (montant <> 0),
  cree_le timestamptz not null default now(),
  constraint tenant_referral_credit_one_per_order_type unique (boutique_id, order_id, type),
  constraint tenant_referral_credit_sign check ((type = 'usage' and montant < 0) or (type <> 'usage' and montant > 0))
);
create index if not exists tenant_referral_credit_client_idx on public.tenant_referral_credit_ledger (boutique_id, client_key);
alter table public.tenant_referral_credit_ledger enable row level security;
alter table public.tenant_referral_credit_ledger force row level security;
revoke all on public.tenant_referral_credit_ledger from public, anon, authenticated;
grant select, insert, update, delete on public.tenant_referral_credit_ledger to service_role;

create or replace function public.tenant_referral_credit_balance_v130(p_boutique_id uuid, p_key text) returns numeric
language sql stable security definer
set search_path = pg_catalog, public
as $$ select greatest(coalesce(sum(montant), 0), 0) from public.tenant_referral_credit_ledger where boutique_id = p_boutique_id and client_key = p_key $$;

-- Enveloppe de création de commande V124 reprise : même signature, même contrat, + avoir automatique.
create or replace function public.tenant_storefront_order_create_v124(
  p_boutique_id uuid, p_idem text, p_ref text, p_token_hash text, p_items jsonb, p_client jsonb,
  p_mode text, p_paiement text, p_code text default ''
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_res jsonb; v_q jsonb; v_set jsonb; v_a record; v_sous numeric; v_total numeric; v_oid uuid;
  v_key text; v_bal numeric := 0; v_use numeric := 0; v_rem numeric := 0; v_has_code boolean := coalesce(p_code, '') <> '';
  v_tot jsonb;
begin
  if exists (select 1 from public.tenant_orders where boutique_id = p_boutique_id and idem_key = p_idem) then
    return public.tenant_storefront_order_create_v118(p_boutique_id, p_idem, p_ref, p_token_hash, p_items, p_client, p_mode, p_paiement);
  end if;
  v_key := public.tenant_referral_key_v124(p_client->>'tel');
  if length(regexp_replace(coalesce(p_client->>'tel', ''), '\D', '', 'g')) >= 9 then
    -- verrou par client : deux commandes simultanées ne peuvent pas dépenser deux fois le même avoir
    perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text || ':' || v_key, 0));
    v_bal := public.tenant_referral_credit_balance_v130(p_boutique_id, v_key);
  end if;
  if not v_has_code and v_bal <= 0 then
    return public.tenant_storefront_order_create_v118(p_boutique_id, p_idem, p_ref, p_token_hash, p_items, p_client, p_mode, p_paiement);
  end if;
  if v_has_code then
    v_q := public.tenant_storefront_referral_quote_v124(p_boutique_id, p_code, p_client->>'tel', 1000000);
    if (v_q->>'ok')::boolean is not true and v_q->>'reason' <> 'referral_minimum' then
      return jsonb_build_object('ok', false, 'reason', v_q->>'reason');
    end if;
  end if;
  v_res := public.tenant_storefront_order_create_v118(p_boutique_id, p_idem, p_ref, p_token_hash, p_items, p_client, p_mode, p_paiement);
  if (v_res->>'ok')::boolean is not true or (v_res->>'replayed')::boolean is true then return v_res; end if;

  v_sous := (v_res->>'sous_total')::numeric;
  v_oid := (v_res->>'order_id')::uuid;
  v_tot := jsonb_build_object();
  if v_has_code then
    select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
    select * into v_a from public.tenant_referral_amounts_v124(coalesce(v_set, '{}'::jsonb), v_sous);
    if v_a.ok is not true then
      raise exception using errcode = 'P0001', message = v_a.reason; -- annule aussi la commande et les décréments de stock
    end if;
    v_rem := v_a.remise;
    v_tot := v_tot || jsonb_build_object('remise_parrainage', v_a.remise, 'code_parrain', p_code);
    insert into public.tenant_referral_uses (boutique_id, order_id, code, filleul_key, remise, recompense)
    values (p_boutique_id, v_oid, p_code, v_key, v_a.remise, v_a.recompense);
  end if;
  -- avoir : plafonné au sous-total après remise ; jamais sur les frais
  v_use := round(least(v_bal, greatest(v_sous - v_rem, 0)), 2);
  if v_use > 0 then
    insert into public.tenant_referral_credit_ledger (boutique_id, client_key, order_id, type, montant)
    values (p_boutique_id, v_key, v_oid, 'usage', -v_use);
    v_tot := v_tot || jsonb_build_object('remise_avoir', v_use);
  end if;
  v_total := greatest((v_res->>'total')::numeric - v_rem - v_use, 0);
  update public.tenant_orders
     set totaux = totaux || v_tot || jsonb_build_object('total', v_total)
   where boutique_id = p_boutique_id and id = v_oid;
  return v_res || jsonb_build_object('total', v_total, 'remise', v_rem, 'remise_avoir', v_use);
exception
  when sqlstate 'P0001' then
    return jsonb_build_object('ok', false, 'reason', split_part(sqlerrm, '|', 1));
  when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'referral_not_first');
end;
$$;

-- Règlement : livraison → gain acquis ET crédité au parrain ; annulation → gain annulé, avoir utilisé restitué.
create or replace function public.tenant_referral_settle_v124() returns trigger
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_u record; v_use numeric;
begin
  if new.statut is distinct from old.statut then
    if new.statut = 'livree' then
      for v_u in
        update public.tenant_referral_uses set statut = 'acquise', maj_le = now()
         where boutique_id = new.boutique_id and order_id = new.id and statut = 'en_attente'
        returning code, recompense
      loop
        if v_u.recompense > 0 then
          insert into public.tenant_referral_credit_ledger (boutique_id, client_key, order_id, type, montant)
          select new.boutique_id, c.client_key, new.id, 'gain', v_u.recompense
            from public.tenant_referral_codes c where c.boutique_id = new.boutique_id and c.code = v_u.code
          on conflict (boutique_id, order_id, type) do nothing;
        end if;
      end loop;
    elsif new.statut = 'annulee' then
      update public.tenant_referral_uses set statut = 'annulee', maj_le = now()
       where boutique_id = new.boutique_id and order_id = new.id and statut = 'en_attente';
      select -montant into v_use from public.tenant_referral_credit_ledger
       where boutique_id = new.boutique_id and order_id = new.id and type = 'usage';
      if coalesce(v_use, 0) > 0 then
        insert into public.tenant_referral_credit_ledger (boutique_id, client_key, order_id, type, montant)
        select boutique_id, client_key, order_id, 'remboursement', v_use
          from public.tenant_referral_credit_ledger where boutique_id = new.boutique_id and order_id = new.id and type = 'usage'
        on conflict (boutique_id, order_id, type) do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- « Mon code » renvoie aussi le solde d'avoir (clé du téléphone de la commande authentifiée).
create or replace function public.tenant_storefront_referral_mine_v124(p_boutique_id uuid, p_ref text, p_token_hash text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_o public.tenant_orders%rowtype; v_set jsonb; v_key text; v_code text; v_try int := 0;
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_boutique_id is null or p_ref is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid referral request';
  end if;
  select * into v_o from public.tenant_orders where boutique_id = p_boutique_id and ref = p_ref and suivi_hash = p_token_hash;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
  if coalesce((coalesce(v_set, '{}'::jsonb)->'parrainage'->>'actif')::boolean, false) is not true then
    return jsonb_build_object('ok', false, 'reason', 'referral_disabled');
  end if;
  if v_o.statut = 'annulee' then return jsonb_build_object('ok', false, 'reason', 'order_cancelled'); end if;
  v_key := public.tenant_referral_key_v124(v_o.client->>'tel');
  select code into v_code from public.tenant_referral_codes where boutique_id = p_boutique_id and client_key = v_key;
  while v_code is null and v_try < 8 loop
    v_try := v_try + 1;
    v_code := 'C69-' || (select string_agg(substr(v_alpha, 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 5));
    begin
      insert into public.tenant_referral_codes (boutique_id, code, client_key, nom)
      values (p_boutique_id, v_code, v_key, left(coalesce(v_o.client->>'nom', ''), 40));
    exception when unique_violation then
      select code into v_code from public.tenant_referral_codes where boutique_id = p_boutique_id and client_key = v_key;
    end;
  end loop;
  if v_code is null then return jsonb_build_object('ok', false, 'reason', 'code_unavailable'); end if;
  return jsonb_build_object('ok', true, 'code', v_code,
    'filleuls', (select count(*) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'acquise'),
    'en_attente', (select count(*) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'en_attente'),
    'gains', coalesce((select sum(recompense) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'acquise'), 0),
    'avoir', public.tenant_referral_credit_balance_v130(p_boutique_id, v_key));
end;
$$;

revoke all on function public.tenant_referral_credit_balance_v130(uuid, text),
  public.tenant_storefront_order_create_v124(uuid, text, text, text, jsonb, jsonb, text, text, text),
  public.tenant_storefront_referral_mine_v124(uuid, text, text), public.tenant_referral_settle_v124() from public, anon, authenticated;
grant execute on function public.tenant_referral_credit_balance_v130(uuid, text),
  public.tenant_storefront_order_create_v124(uuid, text, text, text, jsonb, jsonb, text, text, text),
  public.tenant_storefront_referral_mine_v124(uuid, text, text) to service_role;
