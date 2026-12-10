-- CORNER69 V124 — parrainage en mode central. Additif et idempotent. Ne modifie PAS la fonction de commande V118/V120 :
-- une fonction enveloppe (tenant_storefront_order_create_v124) l'appelle, puis applique la remise dans la même transaction.
--  * remise calculée côté serveur ; code inconnu / propre code / filleul déjà client = refus ; minimum et plafond respectés ;
--  * le gain du parrain devient « acquise » à la livraison (trigger), « annulee » si la commande est annulée ;
--  * un code par client, créé à la demande à partir de sa commande (référence + jeton de suivi).

create table if not exists public.tenant_referral_codes (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  code text not null check (code ~ '^C69-[A-Z0-9]{5}$'),
  client_key text not null,
  nom text not null default '',
  cree_le timestamptz not null default now(),
  primary key (boutique_id, code),
  constraint tenant_referral_codes_one_per_client unique (boutique_id, client_key)
);
create table if not exists public.tenant_referral_uses (
  boutique_id uuid not null,
  order_id uuid not null,
  code text not null,
  filleul_key text not null,
  remise numeric not null default 0 check (remise >= 0),
  recompense numeric not null default 0 check (recompense >= 0),
  statut text not null default 'en_attente' check (statut in ('en_attente','acquise','annulee')),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, order_id),
  foreign key (boutique_id, order_id) references public.tenant_orders (boutique_id, id) on delete cascade
);
create unique index if not exists tenant_referral_uses_one_per_filleul
  on public.tenant_referral_uses (boutique_id, filleul_key) where statut <> 'annulee';
create index if not exists tenant_referral_uses_code_idx on public.tenant_referral_uses (boutique_id, code);

alter table public.tenant_referral_codes enable row level security;
alter table public.tenant_referral_codes force row level security;
alter table public.tenant_referral_uses enable row level security;
alter table public.tenant_referral_uses force row level security;
revoke all on public.tenant_referral_codes, public.tenant_referral_uses from public, anon, authenticated;
grant select, insert, update, delete on public.tenant_referral_codes, public.tenant_referral_uses to service_role;

-- Clé de client : 9 derniers chiffres du téléphone (0612… et +33612… donnent la même clé), hachés.
create or replace function public.tenant_referral_key_v124(p_tel text) returns text
language sql immutable
set search_path = pg_catalog, public
as $$ select encode(sha256(convert_to(right(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g'), 9), 'UTF8')), 'hex') $$;

-- Montant de la remise pour un sous-total donné (réglages lus côté serveur).
create or replace function public.tenant_referral_amounts_v124(p_set jsonb, p_sous numeric, out remise numeric, out recompense numeric, out ok boolean, out reason text)
language plpgsql immutable
set search_path = pg_catalog, public
as $$
declare
  v_p jsonb := coalesce(p_set->'parrainage', '{}'::jsonb);
  v_fil numeric := greatest(coalesce((v_p->>'filleul')::numeric, 0), 0);
  v_par numeric := greatest(coalesce((v_p->>'parrain')::numeric, 0), 0);
  v_max numeric := greatest(coalesce((v_p->>'max_remise')::numeric, 0), 0);
  v_min numeric := greatest(coalesce((v_p->>'minimum')::numeric, 0), 0);
  v_pct boolean := coalesce(v_p->>'type', 'pct') <> 'fixe';
begin
  ok := false; remise := 0; recompense := 0;
  if coalesce((v_p->>'actif')::boolean, false) is not true then reason := 'referral_disabled'; return; end if;
  if p_sous < v_min then reason := 'referral_minimum'; return; end if;
  remise := case when v_pct then round(p_sous * least(v_fil, 100) / 100, 2) else v_fil end;
  if v_max > 0 then remise := least(remise, v_max); end if;
  remise := least(remise, p_sous);
  recompense := case when v_pct then round(p_sous * least(v_par, 100) / 100, 2) else v_par end;
  ok := true;
end;
$$;

-- Vérification avant commande (aperçu) : n'écrit rien.
create or replace function public.tenant_storefront_referral_quote_v124(p_boutique_id uuid, p_code text, p_tel text, p_sous numeric)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  v_set jsonb; v_code public.tenant_referral_codes%rowtype; v_key text; v_a record;
begin
  if p_boutique_id is null or p_code is null or p_code !~ '^C69-[A-Z0-9]{5}$' or coalesce(p_sous, 0) <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'code_unknown');
  end if;
  select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
  select * into v_a from public.tenant_referral_amounts_v124(coalesce(v_set, '{}'::jsonb), p_sous);
  if v_a.ok is not true then return jsonb_build_object('ok', false, 'reason', v_a.reason); end if;
  select * into v_code from public.tenant_referral_codes where boutique_id = p_boutique_id and code = p_code;
  if not found then return jsonb_build_object('ok', false, 'reason', 'code_unknown'); end if;
  v_key := public.tenant_referral_key_v124(p_tel);
  if length(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g')) >= 9 then
    if v_key = v_code.client_key then return jsonb_build_object('ok', false, 'reason', 'self_referral'); end if;
    if exists (select 1 from public.tenant_referral_uses where boutique_id = p_boutique_id and filleul_key = v_key and statut <> 'annulee')
       or exists (select 1 from public.tenant_orders where boutique_id = p_boutique_id and statut <> 'annulee'
                   and public.tenant_referral_key_v124(client->>'tel') = v_key) then
      return jsonb_build_object('ok', false, 'reason', 'referral_not_first');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'remise', v_a.remise);
end;
$$;

-- Enveloppe de création de commande : même contrat que V118 + code de parrainage facultatif.
create or replace function public.tenant_storefront_order_create_v124(
  p_boutique_id uuid, p_idem text, p_ref text, p_token_hash text, p_items jsonb, p_client jsonb,
  p_mode text, p_paiement text, p_code text default ''
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_res jsonb; v_q jsonb; v_set jsonb; v_a record; v_sous numeric; v_total numeric; v_oid uuid; v_code public.tenant_referral_codes%rowtype;
begin
  if coalesce(p_code, '') = '' or exists (select 1 from public.tenant_orders where boutique_id = p_boutique_id and idem_key = p_idem) then
    return public.tenant_storefront_order_create_v118(p_boutique_id, p_idem, p_ref, p_token_hash, p_items, p_client, p_mode, p_paiement);
  end if;
  -- Éligibilité (sans montant) avant de toucher au stock.
  v_q := public.tenant_storefront_referral_quote_v124(p_boutique_id, p_code, p_client->>'tel', 1000000);
  if (v_q->>'ok')::boolean is not true and v_q->>'reason' <> 'referral_minimum' then
    return jsonb_build_object('ok', false, 'reason', v_q->>'reason');
  end if;
  v_res := public.tenant_storefront_order_create_v118(p_boutique_id, p_idem, p_ref, p_token_hash, p_items, p_client, p_mode, p_paiement);
  if (v_res->>'ok')::boolean is not true or (v_res->>'replayed')::boolean is true then return v_res; end if;

  v_sous := (v_res->>'sous_total')::numeric;
  select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
  select * into v_a from public.tenant_referral_amounts_v124(coalesce(v_set, '{}'::jsonb), v_sous);
  if v_a.ok is not true then
    raise exception using errcode = 'P0001', message = v_a.reason; -- annule aussi la commande et les décréments de stock
  end if;
  v_oid := (v_res->>'order_id')::uuid;
  v_total := greatest((v_res->>'total')::numeric - v_a.remise, 0);
  update public.tenant_orders
     set totaux = totaux || jsonb_build_object('remise_parrainage', v_a.remise, 'code_parrain', p_code, 'total', v_total)
   where boutique_id = p_boutique_id and id = v_oid;
  insert into public.tenant_referral_uses (boutique_id, order_id, code, filleul_key, remise, recompense)
  values (p_boutique_id, v_oid, p_code, public.tenant_referral_key_v124(p_client->>'tel'), v_a.remise, v_a.recompense);
  return v_res || jsonb_build_object('total', v_total, 'remise', v_a.remise);
exception
  when sqlstate 'P0001' then
    return jsonb_build_object('ok', false, 'reason', split_part(sqlerrm, '|', 1));
  when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'referral_not_first');
end;
$$;

-- Mon code : créé à la demande, authentifié par référence + jeton de suivi.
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
    'gains', coalesce((select sum(recompense) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'acquise'), 0));
end;
$$;

-- Gain du parrain : acquis à la livraison, annulé si la commande est annulée.
create or replace function public.tenant_referral_settle_v124() returns trigger
language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if new.statut is distinct from old.statut then
    if new.statut = 'livree' then
      update public.tenant_referral_uses set statut = 'acquise', maj_le = now()
       where boutique_id = new.boutique_id and order_id = new.id and statut = 'en_attente';
    elsif new.statut = 'annulee' then
      update public.tenant_referral_uses set statut = 'annulee', maj_le = now()
       where boutique_id = new.boutique_id and order_id = new.id and statut = 'en_attente';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists tenant_orders_referral_settle_v124 on public.tenant_orders;
create trigger tenant_orders_referral_settle_v124 after update of statut on public.tenant_orders
  for each row execute function public.tenant_referral_settle_v124();

-- Vue commerçant : parrainages d'une boutique (lecture seule).
create or replace function public.tenant_business_referrals_v124(p_boutique_id uuid) returns jsonb
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('commande', o.ref, 'code', u.code, 'parrain', coalesce(c.nom, ''),
    'filleul', coalesce(o.client->>'nom', ''), 'remise', u.remise, 'recompense', u.recompense, 'statut', u.statut, 'date', u.cree_le)
    order by u.cree_le desc), '[]'::jsonb)
  from public.tenant_referral_uses u
  join public.tenant_orders o on o.boutique_id = u.boutique_id and o.id = u.order_id
  left join public.tenant_referral_codes c on c.boutique_id = u.boutique_id and c.code = u.code
  where u.boutique_id = p_boutique_id;
$$;

revoke all on function public.tenant_referral_key_v124(text), public.tenant_referral_amounts_v124(jsonb, numeric),
  public.tenant_storefront_referral_quote_v124(uuid, text, text, numeric),
  public.tenant_storefront_order_create_v124(uuid, text, text, text, jsonb, jsonb, text, text, text),
  public.tenant_storefront_referral_mine_v124(uuid, text, text), public.tenant_referral_settle_v124(),
  public.tenant_business_referrals_v124(uuid) from public, anon, authenticated;
grant execute on function public.tenant_referral_key_v124(text), public.tenant_referral_amounts_v124(jsonb, numeric),
  public.tenant_storefront_referral_quote_v124(uuid, text, text, numeric),
  public.tenant_storefront_order_create_v124(uuid, text, text, text, jsonb, jsonb, text, text, text),
  public.tenant_storefront_referral_mine_v124(uuid, text, text),
  public.tenant_business_referrals_v124(uuid) to service_role;
