-- CORNER69 — fondation du module de vérification client
-- À exécuter après le schema.sql V14. Les pièces ne sont jamais stockées en clair
-- dans les tables métier et le bucket est privé, sans accès direct navigateur.
begin;

alter table public.commandes
  add column if not exists verification_requise boolean not null default false,
  add column if not exists verification_statut text not null default 'non_requise';

alter table public.commandes
  drop constraint if exists commandes_verification_statut_check;
alter table public.commandes
  add constraint commandes_verification_statut_check
  check (verification_statut in (
    'non_requise','a_verifier','en_cours','en_revue_humaine',
    'validee','refusee','a_recommencer','expiree'
  ));

create table if not exists public.verification_dossiers (
  id uuid primary key default gen_random_uuid(),
  shop_id text not null default 'boutique',
  commande_id uuid not null references public.commandes(id) on delete cascade,
  client_key text not null,
  statut text not null default 'a_verifier'
    check (statut in ('a_verifier','en_cours','en_revue_humaine','validee','refusee','a_recommencer','expiree')),
  canal_entree text not null default 'telegram'
    check (canal_entree in ('telegram','agent','lien_securise')),
  phrase_defi_hash text,
  phrase_defi_expire_le timestamptz,
  media_id_prive text,
  media_supprime_le timestamptz,
  agent_id uuid,
  motif_interne text,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  valide_le timestamptz,
  unique (shop_id, commande_id)
);

create index if not exists verification_dossiers_file_idx
  on public.verification_dossiers (shop_id, statut, cree_le desc);
create index if not exists verification_dossiers_client_idx
  on public.verification_dossiers (shop_id, client_key, cree_le desc);

create table if not exists public.verification_journal (
  id uuid primary key default gen_random_uuid(),
  shop_id text not null default 'boutique',
  dossier_id uuid not null references public.verification_dossiers(id) on delete cascade,
  acteur_type text not null check (acteur_type in ('systeme','agent','bot')),
  acteur_id uuid,
  evenement text not null,
  details jsonb not null default '{}'::jsonb,
  cree_le timestamptz not null default now()
);

alter table public.verification_dossiers enable row level security;
alter table public.verification_journal enable row level security;
revoke all on public.verification_dossiers from anon, authenticated;
revoke all on public.verification_journal from anon, authenticated;
grant all on public.verification_dossiers to service_role;
grant all on public.verification_journal to service_role;

-- Bucket privé : seuls les services backend utilisant service_role peuvent lire/écrire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'corner69-verification-private',
  'corner69-verification-private',
  false,
  12582912,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm','application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 12582912,
    allowed_mime_types = excluded.allowed_mime_types;

-- Aucun policy SELECT/INSERT pour anon/authenticated n'est créé volontairement.
-- Le backend devra émettre des URLs signées très courtes après autorisation.
commit;
