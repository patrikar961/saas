-- Bot de présentation : captcha en image (grille de 9 cases).
-- Reconstitué le 14/12/2026 à partir de la base (migration appliquée le 11/12/2026 hors dépôt). Rejouable.
alter table public.shopvitrine_bot_users add column if not exists captcha_mask integer;
alter table public.shopvitrine_bot_users add column if not exists captcha_selected integer not null default 0;
alter table public.shopvitrine_bot_users add column if not exists captcha_message_id bigint;
