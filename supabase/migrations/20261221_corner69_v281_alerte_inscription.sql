-- ShopTavitrine V281 — l'administrateur est prévenu sur son téléphone à chaque inscription d'un commerçant.
-- * platform_admin_push : téléphones de l'administrateur abonnés (lecture/écriture par le serveur seulement).
-- * Déclencheur sur platform_subscriptions : une nouvelle offre « en attente » (inscription) appelle push-api
--   avec le secret interne déjà utilisé pour les commandes (platform_push_config). Jamais bloquant pour l'inscription.
-- Additive et rejouable.
begin;

create table if not exists public.platform_admin_push (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  fail_count int not null default 0,
  last_ok_at timestamptz,
  cree_le timestamptz not null default now()
);
alter table public.platform_admin_push enable row level security;
alter table public.platform_admin_push force row level security;
revoke all on public.platform_admin_push from public, anon, authenticated;

create or replace function public.platform_admin_push_inscription_v281()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare v_secret text;
begin
  if new.statut is distinct from 'attente' then return null; end if;
  if not exists (select 1 from public.platform_admin_push) then return null; end if;
  select internal_secret into v_secret from public.platform_push_config where id = 1;
  if v_secret is null then return null; end if;
  begin
    perform net.http_post(
      url := 'https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/push-api',
      body := jsonb_build_object('action', 'evenement', 'type', 'inscription', 'boutique_id', new.boutique_id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      timeout_milliseconds := 10000
    );
  exception when others then
    null; -- jamais bloquant pour l'inscription
  end;
  return null;
end $$;
revoke all on function public.platform_admin_push_inscription_v281() from public, anon, authenticated;

drop trigger if exists platform_admin_push_inscription_v281 on public.platform_subscriptions;
create trigger platform_admin_push_inscription_v281
  after insert on public.platform_subscriptions
  for each row execute function public.platform_admin_push_inscription_v281();

commit;
