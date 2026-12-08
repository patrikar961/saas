-- CORNER69 V42 — premières tables métier tenant-aware.
-- Cette migration est additive : elle ne modifie PAS les tables historiques
-- produits/categories/commandes/reglages et ne bascule PAS le runtime.
-- Déployer uniquement après la fondation V36 sur le projet CENTRAL.
-- Les Edge Functions service_role devront être la seule porte d'accès au départ.
begin;

create table if not exists public.tenant_products (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  id text not null,
  nom text not null default '',
  rayon text not null default 'divers',
  prix numeric(12,2) not null default 0 check (prix >= 0),
  stock jsonb not null default '{}'::jsonb,
  contenu jsonb not null default '{}'::jsonb,
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, id)
);
create index if not exists tenant_products_catalogue_idx
  on public.tenant_products (boutique_id, actif, rayon);

create table if not exists public.tenant_categories (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  id text not null,
  nom text not null,
  emoji text not null default '',
  position integer not null default 0,
  maj_le timestamptz not null default now(),
  primary key (boutique_id, id)
);
create index if not exists tenant_categories_order_idx
  on public.tenant_categories (boutique_id, position, nom);

create table if not exists public.tenant_orders (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  ref text not null,
  statut text not null default 'en_cours'
    check (statut in ('en_cours','confirmee','preparee','expediee','livree','annulee','archivee')),
  client jsonb not null default '{}'::jsonb,
  lignes jsonb not null default '[]'::jsonb,
  totaux jsonb not null default '{}'::jsonb,
  suivi_hash text not null default '',
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, id),
  constraint tenant_orders_ref_per_store unique (boutique_id, ref)
);
create index if not exists tenant_orders_recent_idx
  on public.tenant_orders (boutique_id, cree_le desc);
create index if not exists tenant_orders_status_idx
  on public.tenant_orders (boutique_id, statut, cree_le desc);

create table if not exists public.tenant_settings (
  boutique_id uuid primary key references public.platform_boutiques(id) on delete cascade,
  donnees jsonb not null default '{}'::jsonb,
  version bigint not null default 1 check (version > 0),
  maj_le timestamptz not null default now()
);

-- Accès fermé par défaut : aucune policy client, aucune permission anon/authenticated.
-- Les Edge Functions devront vérifier l'appartenance boutique/utilisateur avant
-- chaque opération et utiliser leur client service_role côté serveur uniquement.
do $$
declare t text;
begin
  foreach t in array array[
    'tenant_products','tenant_categories','tenant_orders','tenant_settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

comment on table public.tenant_products is
  'V42 central tenant-aware catalogue. Ne pas utiliser depuis le navigateur.';
comment on table public.tenant_categories is
  'V42 central tenant-aware categories. Ne pas utiliser depuis le navigateur.';
comment on table public.tenant_orders is
  'V42 central tenant-aware orders. Les accès doivent vérifier la boutique côté serveur.';
comment on table public.tenant_settings is
  'V42 central tenant-aware settings, une ligne par boutique.';

commit;
