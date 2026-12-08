-- CORNER69 V34 — déduplication des retries Database Webhook Telegram.
-- À exécuter sur le projet CENTRAL après les migrations V31 et V33.
begin;
create table if not exists public.platform_telegram_events (
  id bigint generated always as identity primary key,
  boutique_slug text not null references public.platform_boutiques(slug) on delete cascade,
  event_key text not null,
  event_type text not null check (event_type in ('INSERT','UPDATE')),
  record_identity text not null default '',
  cree_le timestamptz not null default now(),
  unique (boutique_slug, event_key)
);
create index if not exists platform_telegram_events_created_idx
  on public.platform_telegram_events (cree_le desc);
alter table public.platform_telegram_events enable row level security;
revoke all on public.platform_telegram_events from anon, authenticated;
grant all on public.platform_telegram_events to service_role;
comment on table public.platform_telegram_events is
  'Clés d idempotence privées des notifications Telegram CORNER69 ; service_role uniquement.';
commit;
