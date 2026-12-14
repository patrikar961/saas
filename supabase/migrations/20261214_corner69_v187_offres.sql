-- ShopTavitrine V187 — nouvelle offre.
--   Essentielle : 350 € payés une fois. Mini-application livrée, sans bot Telegram, sans notifications de suivi,
--                 sans maintenance (intervention facturée 50 € à la prestation).
--   Complète    : 450 € d'installation + 50 €/mois. Tout compris : bot, notifications, maintenance, mises à jour.
--   Passage Essentielle → Complète : 100 € (la différence) + 50 €/mois.
-- Pas d'essai gratuit : une boutique inscrite reste fermée (« attente ») jusqu'au paiement.
-- Une Complète résiliée garde sa vitrine (installation payée) et redevient Essentielle.
-- Une boutique SANS ligne d'abonnement (créée par l'administrateur, ex. « gazier ») reste ouverte et complète.
-- Additive et rejouable.
begin;

alter table public.platform_subscriptions add column if not exists offre text not null default '';
alter table public.platform_subscriptions add column if not exists installation_payee_le timestamptz;
do $$ begin
  alter table public.platform_subscriptions drop constraint if exists platform_subscriptions_statut_check;
  alter table public.platform_subscriptions add constraint platform_subscriptions_statut_check
    check (statut in ('attente', 'essai', 'active', 'impayee', 'resiliee'));
  alter table public.platform_subscriptions drop constraint if exists platform_subscriptions_offre_check;
  alter table public.platform_subscriptions add constraint platform_subscriptions_offre_check
    check (offre in ('', 'essentielle', 'complete'));
  alter table public.platform_subscriptions drop constraint if exists platform_subscriptions_formule_check;
  alter table public.platform_subscriptions add constraint platform_subscriptions_formule_check
    check (formule in ('', 'mensuel', 'annuel', 'complete'));
end $$;

-- Historique des paiements uniques (installation, différence, maintenance). Une session Stripe = une ligne.
create table if not exists public.platform_paiements (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  type text not null check (type in ('essentielle', 'complete', 'passage', 'maintenance')),
  montant_centimes int not null check (montant_centimes >= 0),
  stripe_session_id text not null unique,
  demande text not null default '' check (char_length(demande) <= 1000),
  traite boolean not null default false,
  paye_le timestamptz not null default now()
);
alter table public.platform_paiements enable row level security;
revoke all on public.platform_paiements from anon, authenticated;
create index if not exists platform_paiements_boutique on public.platform_paiements (boutique_id, paye_le desc);

-- Offre effective : 'complete', 'essentielle' ou 'aucune' (pas encore payée).
create or replace function public.platform_offre_v187(p_boutique_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce((
    select case
      when s.statut in ('active', 'impayee') then 'complete'
      when s.statut = 'essai' and s.essai_fin > now() then 'complete'        -- essais ouverts avant V187
      when s.installation_payee_le is not null then 'essentielle'
      else 'aucune'
    end
    from public.platform_subscriptions s where s.boutique_id = p_boutique_id
  ), 'complete');
$$;

-- Vitrine ouverte : toute offre payée (ou boutique historique, ou essai en cours ouvert avant V187).
create or replace function public.platform_boutique_ouverte_v176(p_boutique_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select public.platform_offre_v187(p_boutique_id) <> 'aucune';
$$;

-- Inscription V187 : boutique créée fermée, en attente du paiement de l'offre choisie.
create or replace function public.platform_signup_v187(p_user_id uuid, p_email text, p_slug text, p_nom text, p_secteur text, p_offre text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_nom text := btrim(coalesce(p_nom, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_reserves text[] := array['admin','api','www','app','demo','gestion','reglages','livreur','inscription','lancer','shoptavitrine','corner69',
    'support','aide','help','contact','static','assets','mail','blog','test','stripe','facturation','compte','login','connexion'];
begin
  if p_offre not in ('essentielle', 'complete') then return jsonb_build_object('ok', false, 'reason', 'invalid_offer'); end if;
  if p_user_id is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'reason', 'invalid_user'); end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}$' or v_slug like '%--%' or right(v_slug, 1) = '-' then return jsonb_build_object('ok', false, 'reason', 'invalid_slug'); end if;
  if v_slug = any (v_reserves) then return jsonb_build_object('ok', false, 'reason', 'slug_taken'); end if;
  if char_length(v_nom) < 2 or char_length(v_nom) > 100 then return jsonb_build_object('ok', false, 'reason', 'invalid_name'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 71176));
  if exists (select 1 from public.platform_boutique_memberships m where m.user_id = p_user_id) then
    return jsonb_build_object('ok', false, 'reason', 'already_owner');
  end if;
  if exists (select 1 from public.platform_boutiques b where b.slug = v_slug) then
    return jsonb_build_object('ok', false, 'reason', 'slug_taken');
  end if;
  insert into public.platform_boutiques (slug, nom, secteur, owner_email, statut, central_runtime_status, telegram_mode, notes)
  values (v_slug, v_nom, left(coalesce(nullif(btrim(p_secteur), ''), 'general'), 60), v_email, 'active', 'ready', 'off', 'Inscription autonome V187')
  returning id into v_id;
  insert into public.platform_boutique_memberships (boutique_id, user_id, email, role, statut)
  values (v_id, p_user_id, v_email, 'owner', 'active');
  insert into public.platform_subscriptions (boutique_id, statut, offre) values (v_id, 'attente', p_offre);
  insert into public.tenant_settings (boutique_id, donnees)
  values (v_id, jsonb_build_object('nom', v_nom, 'infos', jsonb_build_object('secteur', left(coalesce(nullif(btrim(p_secteur), ''), 'general'), 30))))
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'boutique_id', v_id, 'slug', v_slug);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'reason', 'slug_taken');
end;
$$;

-- Choix de l'offre avant paiement (tant que rien n'est payé).
create or replace function public.platform_offre_choisir_v187(p_boutique_id uuid, p_offre text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_offre not in ('essentielle', 'complete') then return jsonb_build_object('ok', false, 'reason', 'invalid_offer'); end if;
  update public.platform_subscriptions set offre = p_offre, maj_le = now()
  where boutique_id = p_boutique_id and installation_payee_le is null and statut in ('attente', 'essai', 'resiliee');
  return jsonb_build_object('ok', found);
end;
$$;

-- Paiement unique confirmé par Stripe (webhook signé) : idempotent par session.
--   essentielle : installation payée → vitrine ouverte, offre Essentielle.
--   complete / passage : installation (ou différence) payée ; l'abonnement 50 €/mois est synchronisé à part.
--   maintenance : intervention payée, enregistrée avec la demande du commerçant.
create or replace function public.platform_paiement_v187(p_boutique_id uuid, p_type text, p_session text, p_montant int, p_demande text, p_customer text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_type not in ('essentielle', 'complete', 'passage', 'maintenance') or coalesce(p_session, '') = '' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if not exists (select 1 from public.platform_boutiques b where b.id = p_boutique_id) then
    return jsonb_build_object('ok', false, 'reason', 'unknown_store');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71177));
  insert into public.platform_paiements (boutique_id, type, montant_centimes, stripe_session_id, demande)
  values (p_boutique_id, p_type, greatest(coalesce(p_montant, 0), 0), p_session, left(coalesce(p_demande, ''), 1000))
  on conflict (stripe_session_id) do nothing;
  if not found then return jsonb_build_object('ok', true, 'ignored', 'duplicate'); end if;
  if p_type <> 'maintenance' then
    insert into public.platform_subscriptions as s (boutique_id, statut, offre, installation_payee_le, stripe_customer_id)
    values (p_boutique_id, 'attente', case when p_type = 'essentielle' then 'essentielle' else 'complete' end, now(), coalesce(p_customer, ''))
    on conflict (boutique_id) do update set
      offre = case when p_type = 'essentielle' and s.statut in ('active', 'impayee') then s.offre
                   when p_type = 'essentielle' then 'essentielle' else 'complete' end,
      installation_payee_le = coalesce(s.installation_payee_le, now()),
      stripe_customer_id = case when coalesce(p_customer, '') <> '' and s.stripe_customer_id = '' then p_customer else s.stripe_customer_id end,
      maj_le = now();
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- La synchronisation Stripe (V176) accepte la formule « complete ».
create or replace function public.platform_subscription_sync_v176(p_boutique_id uuid, p_customer text, p_subscription text,
  p_statut_stripe text, p_formule text, p_periode_fin timestamptz, p_evenement_le timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_statut text;
  v_ligne public.platform_subscriptions%rowtype;
  v_formule text := case when p_formule in ('mensuel', 'annuel', 'complete') then p_formule else '' end;
begin
  v_statut := case p_statut_stripe
    when 'active' then 'active' when 'trialing' then 'active'
    when 'past_due' then 'impayee'
    when 'canceled' then 'resiliee' when 'unpaid' then 'resiliee' when 'incomplete_expired' then 'resiliee'
    else null end;
  if not exists (select 1 from public.platform_boutiques b where b.id = p_boutique_id) then
    return jsonb_build_object('ok', false, 'reason', 'unknown_store');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71177));
  select * into v_ligne from public.platform_subscriptions where boutique_id = p_boutique_id;
  if found and v_ligne.stripe_evenement_le is not null and p_evenement_le is not null and p_evenement_le < v_ligne.stripe_evenement_le then
    return jsonb_build_object('ok', true, 'ignored', 'stale');
  end if;
  if found and v_ligne.stripe_subscription_id <> '' and coalesce(p_subscription, '') <> '' and v_ligne.stripe_subscription_id <> p_subscription
     and v_ligne.statut in ('active', 'impayee') and v_statut = 'resiliee' then
    return jsonb_build_object('ok', true, 'ignored', 'other_subscription');
  end if;
  insert into public.platform_subscriptions as s (boutique_id, statut, formule, offre, periode_fin, stripe_customer_id, stripe_subscription_id, stripe_evenement_le, maj_le)
  values (p_boutique_id, coalesce(v_statut, 'attente'), v_formule, case when v_formule = 'complete' then 'complete' else '' end, p_periode_fin,
    coalesce(p_customer, ''), coalesce(p_subscription, ''), p_evenement_le, now())
  on conflict (boutique_id) do update set
    statut = coalesce(v_statut, s.statut),
    formule = case when v_formule <> '' then v_formule else s.formule end,
    offre = case when v_formule = 'complete' and coalesce(v_statut, '') in ('active', 'impayee') then 'complete'
                 when v_formule = 'complete' and v_statut = 'resiliee' and s.installation_payee_le is not null then 'essentielle'
                 else s.offre end,
    periode_fin = coalesce(p_periode_fin, s.periode_fin),
    stripe_customer_id = case when coalesce(p_customer, '') <> '' then p_customer else s.stripe_customer_id end,
    stripe_subscription_id = case when coalesce(p_subscription, '') <> '' then p_subscription else s.stripe_subscription_id end,
    stripe_evenement_le = coalesce(p_evenement_le, s.stripe_evenement_le),
    maj_le = now();
  return jsonb_build_object('ok', true, 'statut', coalesce(v_statut, 'inchange'));
end;
$$;

revoke all on function public.platform_offre_v187(uuid) from public, anon, authenticated;
revoke all on function public.platform_signup_v187(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.platform_offre_choisir_v187(uuid, text) from public, anon, authenticated;
revoke all on function public.platform_paiement_v187(uuid, text, text, int, text, text) from public, anon, authenticated;
grant execute on function public.platform_offre_v187(uuid) to service_role;
grant execute on function public.platform_signup_v187(uuid, text, text, text, text, text) to service_role;
grant execute on function public.platform_offre_choisir_v187(uuid, text) to service_role;
grant execute on function public.platform_paiement_v187(uuid, text, text, int, text, text) to service_role;

commit;
