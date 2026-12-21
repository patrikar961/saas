-- ShopTavitrine V282 — surveillance du site toutes les 15 minutes.
-- * platform_surveillance : réglage unique (secret d'appel, échecs d'affilée par service, pannes déjà signalées).
-- * platform_surveillance_journal : une ligne par vérification, gardée 14 jours.
-- * platform_surveillance_lancer_v282() : appelée par pg_cron, lance la fonction « surveillance » et purge le journal.
-- Lecture/écriture par le serveur seulement. Additive et rejouable.
begin;

create table if not exists public.platform_surveillance (
  id int primary key check (id = 1),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  echecs jsonb not null default '{}'::jsonb,
  alerte jsonb not null default '[]'::jsonb,
  maj_le timestamptz not null default now()
);
insert into public.platform_surveillance (id) values (1) on conflict (id) do nothing;

create table if not exists public.platform_surveillance_journal (
  id bigint generated always as identity primary key,
  verif_le timestamptz not null default now(),
  ok boolean not null,
  resultats jsonb not null default '{}'::jsonb
);
create index if not exists platform_surveillance_journal_verif_le on public.platform_surveillance_journal (verif_le desc);

alter table public.platform_surveillance enable row level security;
alter table public.platform_surveillance force row level security;
alter table public.platform_surveillance_journal enable row level security;
alter table public.platform_surveillance_journal force row level security;
revoke all on public.platform_surveillance, public.platform_surveillance_journal from public, anon, authenticated;

create or replace function public.platform_surveillance_lancer_v282()
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare v_secret text;
begin
  delete from public.platform_surveillance_journal where verif_le < now() - interval '14 days';
  select secret into v_secret from public.platform_surveillance where id = 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url := 'https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/surveillance',
    body := jsonb_build_object('action', 'verifier'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-surv-secret', v_secret),
    timeout_milliseconds := 60000
  );
end $$;
revoke all on function public.platform_surveillance_lancer_v282() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'shoptavitrine-surveillance') then
    perform cron.unschedule('shoptavitrine-surveillance');
  end if;
  perform cron.schedule('shoptavitrine-surveillance', '*/15 * * * *', 'select public.platform_surveillance_lancer_v282()');
end $$;

commit;
