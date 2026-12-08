-- CORNER69 V31 — registre central des boutiques clientes.
-- Les secrets Telegram sont chiffrés par l'Edge Function avant stockage.
-- Les accès directs anon/authenticated sont interdits : seule l'Edge Function
-- avec service_role peut lire/écrire cette table.
create table if not exists public.platform_boutiques (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}$'),
  nom text not null,
  secteur text not null default 'commerce',
  template_id text not null default '',
  supabase_url text not null,
  supabase_publishable_key text not null,
  telegram_token_cipher text not null default '',
  telegram_token_iv text not null default '',
  telegram_bot_username text not null default '',
  telegram_active boolean not null default false,
  statut text not null default 'brouillon' check (statut in ('brouillon','active','suspendue','archivee')),
  notes text not null default '',
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists platform_boutiques_statut_idx on public.platform_boutiques(statut);
alter table public.platform_boutiques enable row level security;
revoke all on public.platform_boutiques from anon, authenticated;
comment on table public.platform_boutiques is 'Registre privé plateforme CORNER69. Accès uniquement via Edge Function admin-boutiques.';
