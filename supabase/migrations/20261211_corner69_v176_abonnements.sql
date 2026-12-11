-- ShopTavitrine V176 — abonnements des commerçants (Stripe) et inscription autonome.
-- Additive et rejouable. Une boutique SANS ligne d'abonnement reste ouverte (boutiques créées
-- avant V176 par l'administrateur, ex. « gazier ») : rien ne change pour elles.
begin;

create table if not exists public.platform_subscriptions (
  boutique_id uuid primary key references public.platform_boutiques(id) on delete cascade,
  statut text not null default 'essai' check (statut in ('essai', 'active', 'impayee', 'resiliee')),
  formule text not null default '' check (formule in ('', 'mensuel', 'annuel')),
  essai_fin timestamptz,
  periode_fin timestamptz,
  stripe_customer_id text not null default '',
  stripe_subscription_id text not null default '',
  stripe_evenement_le timestamptz,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.platform_subscriptions enable row level security;
revoke all on public.platform_subscriptions from anon, authenticated;
create unique index if not exists platform_subscriptions_stripe_sub_uniq
  on public.platform_subscriptions (stripe_subscription_id) where stripe_subscription_id <> '';

-- Vitrine ouverte ? (pas d'abonnement = boutique historique, ouverte ; essai en cours ; abonnement payé
-- ou en retard de paiement — Stripe relance puis résilie, ce qui ferme la vitrine.)
create or replace function public.platform_boutique_ouverte_v176(p_boutique_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce((
    select case
      when s.statut in ('active', 'impayee') then true
      when s.statut = 'essai' then coalesce(s.essai_fin > now(), false)
      else false
    end
    from public.platform_subscriptions s where s.boutique_id = p_boutique_id
  ), true);
$$;

-- Inscription autonome : crée boutique + propriétaire + essai, en une transaction.
create or replace function public.platform_signup_v176(p_user_id uuid, p_email text, p_slug text, p_nom text, p_secteur text, p_essai_jours int default 14)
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
  if p_user_id is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'reason', 'invalid_user'); end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}$' or v_slug like '%--%' or right(v_slug, 1) = '-' then return jsonb_build_object('ok', false, 'reason', 'invalid_slug'); end if;
  if v_slug = any (v_reserves) then return jsonb_build_object('ok', false, 'reason', 'slug_taken'); end if;
  if char_length(v_nom) < 2 or char_length(v_nom) > 100 then return jsonb_build_object('ok', false, 'reason', 'invalid_name'); end if;
  if p_essai_jours is null or p_essai_jours < 1 or p_essai_jours > 60 then raise exception 'essai invalide' using errcode = '22023'; end if;
  -- Verrou par compte : deux clics simultanés ne créent pas deux boutiques.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 71176));
  if exists (select 1 from public.platform_boutique_memberships m where m.user_id = p_user_id) then
    return jsonb_build_object('ok', false, 'reason', 'already_owner');
  end if;
  if exists (select 1 from public.platform_boutiques b where b.slug = v_slug) then
    return jsonb_build_object('ok', false, 'reason', 'slug_taken');
  end if;
  insert into public.platform_boutiques (slug, nom, secteur, owner_email, statut, central_runtime_status, telegram_mode, notes)
  values (v_slug, v_nom, left(coalesce(nullif(btrim(p_secteur), ''), 'general'), 60), v_email, 'active', 'ready', 'off', 'Inscription autonome V176')
  returning id into v_id;
  insert into public.platform_boutique_memberships (boutique_id, user_id, email, role, statut)
  values (v_id, p_user_id, v_email, 'owner', 'active');
  insert into public.platform_subscriptions (boutique_id, statut, essai_fin)
  values (v_id, 'essai', now() + make_interval(days => p_essai_jours));
  -- Réglages de départ : nom et métier, pour que la vitrine prenne tout de suite le bon style.
  insert into public.tenant_settings (boutique_id, donnees)
  values (v_id, jsonb_build_object('nom', v_nom, 'infos', jsonb_build_object('secteur', left(coalesce(nullif(btrim(p_secteur), ''), 'general'), 30))))
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'boutique_id', v_id, 'slug', v_slug);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'reason', 'slug_taken');
end;
$$;

-- Synchronisation depuis Stripe (appelée par le webhook, après vérification de signature).
-- p_statut_stripe : statut brut de l'abonnement Stripe. Les événements en retard ne font pas
-- reculer l'état : on ignore une mise à jour plus ancienne que la dernière reçue (p_evenement_le).
alter table public.platform_subscriptions add column if not exists stripe_evenement_le timestamptz;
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
begin
  v_statut := case p_statut_stripe
    when 'active' then 'active' when 'trialing' then 'active'
    when 'past_due' then 'impayee'
    when 'canceled' then 'resiliee' when 'unpaid' then 'resiliee' when 'incomplete_expired' then 'resiliee'
    else null end;  -- 'incomplete', 'paused' : on ne change rien
  if not exists (select 1 from public.platform_boutiques b where b.id = p_boutique_id) then
    return jsonb_build_object('ok', false, 'reason', 'unknown_store');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 71177));
  select * into v_ligne from public.platform_subscriptions where boutique_id = p_boutique_id;
  if found and v_ligne.stripe_evenement_le is not null and p_evenement_le is not null and p_evenement_le < v_ligne.stripe_evenement_le then
    return jsonb_build_object('ok', true, 'ignored', 'stale');
  end if;
  -- Un ancien abonnement résilié ne doit pas écraser un nouvel abonnement actif.
  if found and v_ligne.stripe_subscription_id <> '' and coalesce(p_subscription, '') <> '' and v_ligne.stripe_subscription_id <> p_subscription
     and v_ligne.statut in ('active', 'impayee') and v_statut = 'resiliee' then
    return jsonb_build_object('ok', true, 'ignored', 'other_subscription');
  end if;
  insert into public.platform_subscriptions as s (boutique_id, statut, formule, periode_fin, stripe_customer_id, stripe_subscription_id, stripe_evenement_le, maj_le)
  values (p_boutique_id, coalesce(v_statut, 'essai'), case when p_formule in ('mensuel', 'annuel') then p_formule else '' end, p_periode_fin,
    coalesce(p_customer, ''), coalesce(p_subscription, ''), p_evenement_le, now())
  on conflict (boutique_id) do update set
    statut = coalesce(v_statut, s.statut),
    formule = case when p_formule in ('mensuel', 'annuel') then p_formule else s.formule end,
    periode_fin = coalesce(p_periode_fin, s.periode_fin),
    stripe_customer_id = case when coalesce(p_customer, '') <> '' then p_customer else s.stripe_customer_id end,
    stripe_subscription_id = case when coalesce(p_subscription, '') <> '' then p_subscription else s.stripe_subscription_id end,
    stripe_evenement_le = coalesce(p_evenement_le, s.stripe_evenement_le),
    maj_le = now();
  return jsonb_build_object('ok', true, 'statut', coalesce(v_statut, 'inchange'));
end;
$$;

revoke all on function public.platform_boutique_ouverte_v176(uuid) from public, anon, authenticated;
revoke all on function public.platform_signup_v176(uuid, text, text, text, text, int) from public, anon, authenticated;
revoke all on function public.platform_subscription_sync_v176(uuid, text, text, text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.platform_boutique_ouverte_v176(uuid) to service_role;
grant execute on function public.platform_signup_v176(uuid, text, text, text, text, int) to service_role;
grant execute on function public.platform_subscription_sync_v176(uuid, text, text, text, text, timestamptz, timestamptz) to service_role;

commit;
