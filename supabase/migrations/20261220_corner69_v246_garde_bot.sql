-- V246 : garde d'entrée du bot Telegram propre à chaque boutique (captcha + « rejoindre le canal »).
-- telegram_garde : réglage du commerçant {captcha:boolean, canal:"@nom"|"-100…", lien:"https://t.me/…"} (vide = aucune garde).
-- platform_telegram_garde : où en est chaque client (défi en cours, validations). Aucune donnée personnelle autre que l'identifiant Telegram déjà reçu par le bot.
-- Accès réservé aux fonctions serveur (RLS activée, aucune règle publique). Additive et rejouable.
alter table public.platform_boutiques add column if not exists telegram_garde jsonb not null default '{}'::jsonb;
create table if not exists public.platform_telegram_garde (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  telegram_id text not null,
  captcha_ok_le timestamptz,
  canal_ok_le timestamptz,
  reponse text,
  expire_le timestamptz,
  essais smallint not null default 0,
  bloque_jusqua timestamptz,
  maj_le timestamptz not null default now(),
  primary key (boutique_id, telegram_id)
);
alter table public.platform_telegram_garde enable row level security;
revoke all on public.platform_telegram_garde from anon, authenticated;
