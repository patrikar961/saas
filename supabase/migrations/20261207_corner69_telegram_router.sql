-- CORNER69 V33 — routage Telegram par boutique.
-- À exécuter sur le projet CENTRAL après la migration platform_admin.
alter table public.platform_boutiques
  add column if not exists telegram_chat_id text not null default '',
  add column if not exists telegram_webhook_secret_hash text not null default '';

comment on column public.platform_boutiques.telegram_chat_id is
  'Destination Telegram du commerçant pour les nouvelles commandes. Donnée privée du registre central.';
comment on column public.platform_boutiques.telegram_webhook_secret_hash is
  'SHA-256 du secret webhook propre à la boutique ; le secret en clair est remis à l’admin une seule fois.';

revoke all on public.platform_boutiques from anon, authenticated;
