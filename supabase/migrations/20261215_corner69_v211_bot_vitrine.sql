-- V211 : bot vitrine par boutique (bot partagé ou bot propre).
-- Sessions : la boutique « active » de chaque client sur chaque bot (ses messages libres partent chez ELLE).
-- Clients  : les boutiques qu'un client a ouvertes dans le bot (« 🔁 Mes boutiques »).
-- Relais   : quel message du commerçant correspond à quel client (pour répondre en citant le message).
-- Accès réservé aux fonctions serveur (RLS activée, aucune règle publique). Additive et rejouable.
create table if not exists public.platform_bot_sessions (
  bot_key text not null,
  telegram_user_id bigint not null,
  boutique_id uuid references public.platform_boutiques(id) on delete set null,
  maj_le timestamptz not null default now(),
  primary key (bot_key, telegram_user_id)
);
create table if not exists public.platform_bot_clients (
  bot_key text not null,
  telegram_user_id bigint not null,
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  vu_le timestamptz not null default now(),
  primary key (bot_key, telegram_user_id, boutique_id)
);
create table if not exists public.platform_bot_relais (
  id bigserial primary key,
  bot_key text not null,
  marchand_chat text not null,
  marchand_message_id bigint not null,
  client_chat text not null,
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  cree_le timestamptz not null default now()
);
create index if not exists platform_bot_relais_msg_idx on public.platform_bot_relais (bot_key, marchand_chat, marchand_message_id);
create index if not exists platform_bot_relais_client_idx on public.platform_bot_relais (bot_key, client_chat, boutique_id, cree_le desc);
alter table public.platform_bot_sessions enable row level security;
alter table public.platform_bot_clients enable row level security;
alter table public.platform_bot_relais enable row level security;
revoke all on public.platform_bot_sessions, public.platform_bot_clients, public.platform_bot_relais from anon, authenticated;
revoke all on sequence public.platform_bot_relais_id_seq from anon, authenticated;

-- V211 (suite) : vérification d'identité guidée par le bot (vidéo puis pièce d'identité).
-- etape = ce que le bot attend de ce client ; commande_id = la commande à vérifier. Rien n'est stocké d'autre :
-- la vidéo et la photo sont copiées directement au commerçant dans Telegram.
alter table public.platform_bot_sessions add column if not exists etape text;
alter table public.platform_bot_sessions add column if not exists commande_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'platform_bot_sessions_etape_chk') then
    alter table public.platform_bot_sessions add constraint platform_bot_sessions_etape_chk check (etape is null or etape in ('verif_video','verif_piece'));
  end if;
end $$;
