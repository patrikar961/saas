-- CORNER69 V36 — fondation du SaaS multi-tenant central.
-- À exécuter sur le projet Supabase CENTRAL après les migrations V31/V33/V34.
-- IMPORTANT : cette migration prépare le registre, les comptes et les domaines.
-- Elle NE bascule PAS encore les tables métier mono-boutique vers le multi-tenant.
-- Ne pas servir plusieurs boutiques depuis les RPC métier existantes avant V37+.

begin;

-- Les colonnes historiques sont conservées pour faciliter la transition,
-- mais elles deviennent facultatives et ne sont plus demandées par l'admin.
alter table public.platform_boutiques
  alter column supabase_url drop not null,
  alter column supabase_publishable_key drop not null;

alter table public.platform_boutiques
  add column if not exists owner_email text not null default '',
  add column if not exists central_runtime_status text not null default 'migration_pending'
    check (central_runtime_status in ('migration_pending','ready','blocked'));

comment on column public.platform_boutiques.supabase_url is
  'LEGACY V31-V35 : projet client historique. Ne plus utiliser pour le runtime central.';
comment on column public.platform_boutiques.supabase_publishable_key is
  'LEGACY V31-V35 : clé publique client historique. Ne plus utiliser pour le runtime central.';
comment on column public.platform_boutiques.central_runtime_status is
  'Le runtime ne devient ready qu après migration tenant-aware des tables/RPC et recette RLS.';

-- Un compte client propriétaire par boutique, et une boutique propriétaire par compte.
create table if not exists public.platform_boutique_memberships (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'owner' check (role = 'owner'),
  statut text not null default 'invited' check (statut in ('invited','active','suspended')),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint platform_boutique_memberships_one_owner_per_store unique (boutique_id),
  constraint platform_boutique_memberships_one_store_per_user unique (user_id)
);
create index if not exists platform_boutique_memberships_email_idx
  on public.platform_boutique_memberships (lower(email));

-- Domaines : sous-domaine CORNER69 (vérifié automatiquement) et domaine client
-- (pending tant que la preuve DNS n'a pas été contrôlée côté serveur).
create table if not exists public.platform_boutique_domains (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  hostname text not null unique,
  kind text not null check (kind in ('platform_subdomain','custom_domain')),
  statut text not null default 'pending' check (statut in ('pending','verified','disabled')),
  is_primary boolean not null default false,
  verification_token_hash text not null default '',
  verified_le timestamptz,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  constraint platform_domain_hostname_normalized check (
    hostname = lower(hostname) and hostname !~ '[/@: ]' and length(hostname) between 4 and 253
  )
);
create index if not exists platform_boutique_domains_store_idx
  on public.platform_boutique_domains (boutique_id, statut);
create unique index if not exists platform_boutique_domains_one_primary_idx
  on public.platform_boutique_domains (boutique_id) where is_primary and statut = 'verified';

-- Catalogue central de modèles versionnés. Le contenu métier (produits, prix,
-- stocks, commandes) n'est jamais embarqué dans un template.
create table if not exists public.platform_templates (
  template_key text primary key check (template_key ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  nom text not null,
  secteur text not null default 'commerce',
  statut text not null default 'draft' check (statut in ('draft','published','archived')),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);

create table if not exists public.platform_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_key text not null references public.platform_templates(template_key) on delete cascade,
  version integer not null check (version > 0),
  statut text not null default 'draft' check (statut in ('draft','published','archived')),
  manifest jsonb not null default '{}'::jsonb,
  notes text not null default '',
  cree_le timestamptz not null default now(),
  publie_le timestamptz,
  unique (template_key, version)
);

create table if not exists public.platform_boutique_template_assignments (
  boutique_id uuid primary key references public.platform_boutiques(id) on delete cascade,
  template_version_id uuid not null references public.platform_template_versions(id),
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_le timestamptz not null default now(),
  published_le timestamptz,
  previous_template_version_id uuid references public.platform_template_versions(id) on delete set null
);

-- Toutes les tables plateforme sont privées : service_role uniquement.
do $$
declare t text;
begin
  foreach t in array array[
    'platform_boutique_memberships',
    'platform_boutique_domains',
    'platform_templates',
    'platform_template_versions',
    'platform_boutique_template_assignments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

revoke all on public.platform_boutiques from anon, authenticated;
grant all on public.platform_boutiques to service_role;

comment on table public.platform_boutique_memberships is
  'Compte client propriétaire : exactement un compte par boutique dans la politique V36.';
comment on table public.platform_boutique_domains is
  'Domaines CORNER69 et domaines personnalisés ; un domaine custom reste pending jusqu à vérification DNS.';
comment on table public.platform_templates is
  'Catalogue central de modèles CORNER69 ; les versions sont immuables après publication.';
comment on table public.platform_boutique_template_assignments is
  'Affectation versionnée d un modèle à une boutique, distincte des données commerciales.';

commit;
