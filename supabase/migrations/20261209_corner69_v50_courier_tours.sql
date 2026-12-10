-- CORNER69 V50 — livreurs, affectations, tournées et notes (central, multi-boutique).
-- ⚠️ PRÉPARÉE, NON EXÉCUTÉE. À relire puis appliquer par le propriétaire de la
-- plateforme uniquement, d'abord sur un environnement de test.
-- Additive : ne modifie aucune table existante.
-- Accès : fermé par défaut. Seules les Edge Functions (service_role) lisent et
-- écrivent ; ni les commerçants ni les livreurs n'accèdent à Supabase.
begin;

-- Un livreur appartient à UNE boutique. Aucun compte e-mail Supabase.
-- Trois modes d'accès : code historique, mot de passe généré, lien personnel
-- temporaire à usage unique. Le secret n'est jamais stocké en clair :
-- secret_lookup = HMAC-SHA256(pepper serveur, boutique_id || ':' || secret).
create table if not exists public.tenant_couriers (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  nom text not null check (char_length(nom) between 1 and 80),
  vehicule text not null default '' check (char_length(vehicule) <= 60),
  mode_acces text not null default 'code' check (mode_acces in ('code','password','link')),
  secret_lookup text,
  lien_expire_le timestamptz,
  lien_utilise_le timestamptz,
  voir_montants boolean not null default false,
  voir_articles boolean not null default false,
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, id)
);
create unique index if not exists tenant_couriers_secret_uidx
  on public.tenant_couriers (boutique_id, secret_lookup) where secret_lookup is not null;

-- Session livreur : jeton aléatoire, seul son hash SHA-256 est conservé.
create table if not exists public.tenant_courier_sessions (
  token_hash text primary key,
  boutique_id uuid not null,
  courier_id uuid not null,
  expire_le timestamptz not null,
  cree_le timestamptz not null default now(),
  foreign key (boutique_id, courier_id) references public.tenant_couriers(boutique_id, id) on delete cascade
);
create index if not exists tenant_courier_sessions_exp_idx on public.tenant_courier_sessions (expire_le);

-- Affectation + ordre de tournée (une commande, un livreur, une position).
create table if not exists public.tenant_order_assignments (
  boutique_id uuid not null,
  order_id uuid not null,
  courier_id uuid not null,
  position integer not null default 0 check (position >= 0),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, order_id),
  foreign key (boutique_id, order_id) references public.tenant_orders(boutique_id, id) on delete cascade,
  foreign key (boutique_id, courier_id) references public.tenant_couriers(boutique_id, id) on delete cascade
);
create index if not exists tenant_order_assignments_tour_idx
  on public.tenant_order_assignments (boutique_id, courier_id, position);

-- Notes livreur -> client : historique, liées à la commande ET au livreur.
create table if not exists public.tenant_order_notes (
  boutique_id uuid not null,
  id uuid not null default gen_random_uuid(),
  order_id uuid not null,
  courier_id uuid not null,
  texte text not null check (char_length(texte) between 1 and 400),
  cree_le timestamptz not null default now(),
  primary key (boutique_id, id),
  foreign key (boutique_id, order_id) references public.tenant_orders(boutique_id, id) on delete cascade,
  foreign key (boutique_id, courier_id) references public.tenant_couriers(boutique_id, id) on delete cascade
);
create index if not exists tenant_order_notes_order_idx
  on public.tenant_order_notes (boutique_id, order_id, cree_le);

-- Cache de géocodage (adresse -> coordonnées), partagé entre appareils de la boutique.
create table if not exists public.tenant_order_geo (
  boutique_id uuid not null,
  order_id uuid not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  adresse_hash text not null,
  maj_le timestamptz not null default now(),
  primary key (boutique_id, order_id),
  foreign key (boutique_id, order_id) references public.tenant_orders(boutique_id, id) on delete cascade
);

do $$
declare t text;
begin
  foreach t in array array['tenant_couriers','tenant_courier_sessions',
    'tenant_order_assignments','tenant_order_notes','tenant_order_geo'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

comment on table public.tenant_couriers is 'V50 livreurs par boutique. Secret haché. Accès exclusif via tenant-courier-api.';
comment on table public.tenant_order_assignments is 'V50 affectation + ordre de tournée, persistants côté serveur.';
comment on table public.tenant_order_notes is 'V50 historique des notes livreur -> client.';

commit;
