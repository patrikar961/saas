-- CORNER69 V122 — notifications Telegram par boutique, deux modes au choix.
--  off    : aucune notification
--  own    : bot propre à la boutique (token chiffré, PLATFORM_ENCRYPTION_KEY) + chat de la boutique
--  shared : bot de la plateforme (secret TELEGRAM_SHARED_TOKEN) + chat de la boutique, lié par code
-- Additif et idempotent.
alter table public.platform_boutiques add column if not exists telegram_mode text not null default 'off';
alter table public.platform_boutiques add column if not exists telegram_shared_allowed boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'platform_boutiques_telegram_mode_check') then
    alter table public.platform_boutiques add constraint platform_boutiques_telegram_mode_check check (telegram_mode in ('off','own','shared'));
  end if;
end $$;
update public.platform_boutiques set telegram_mode = 'own'
 where telegram_mode = 'off' and telegram_active is true and coalesce(telegram_token_cipher, '') <> '';

create table if not exists public.platform_telegram_links (
  code_hash text primary key,
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists platform_telegram_links_boutique_idx on public.platform_telegram_links (boutique_id);
alter table public.platform_telegram_links enable row level security;
alter table public.platform_telegram_links force row level security;
revoke all on public.platform_telegram_links from anon, authenticated;
grant all on public.platform_telegram_links to service_role;
