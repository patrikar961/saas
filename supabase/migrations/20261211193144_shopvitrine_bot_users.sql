-- Bot de présentation ShopTavitrine (fonction shopvitrine-bot) : état de vérification de chaque utilisateur Telegram.
-- Reconstitué le 14/12/2026 à partir de la base (migration appliquée le 11/12/2026 hors dépôt). Rejouable.
create table if not exists public.shopvitrine_bot_users (
  telegram_user_id bigint primary key,
  chat_id bigint not null,
  verified_at timestamptz,
  captcha_answer smallint,
  captcha_nonce text,
  captcha_expires_at timestamptz,
  captcha_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Accès réservé au serveur : RLS active sans aucune règle, aucun droit pour les visiteurs.
alter table public.shopvitrine_bot_users enable row level security;
revoke all on public.shopvitrine_bot_users from anon, authenticated;
