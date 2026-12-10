-- CORNER69 V123 — PRÉPARÉE, NON APPLIQUÉE. À appliquer seulement quand le compte Meta Business est vérifié.
-- Mêmes trois modes que Telegram. Additif et idempotent.
alter table public.platform_boutiques add column if not exists whatsapp_mode text not null default 'off';
alter table public.platform_boutiques add column if not exists whatsapp_phone_number_id text not null default '';
alter table public.platform_boutiques add column if not exists whatsapp_token_cipher text not null default '';
alter table public.platform_boutiques add column if not exists whatsapp_token_iv text not null default '';
alter table public.platform_boutiques add column if not exists whatsapp_shared_allowed boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'platform_boutiques_whatsapp_mode_check') then
    alter table public.platform_boutiques add constraint platform_boutiques_whatsapp_mode_check check (whatsapp_mode in ('off','own','shared'));
  end if;
end $$;
