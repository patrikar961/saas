-- V186 : notifications sur le téléphone, application fermée (Web Push).
-- Additive et rejouable. Aucune donnée existante n'est modifiée.
-- Envoi : à chaque nouvelle commande (commerçant) et à chaque changement d'étape (client qui suit SA commande),
-- la base appelle la fonction push-api via pg_net, APRÈS validation de la transaction. Une panne d'envoi
-- n'empêche jamais une commande ni un changement d'étape.

create extension if not exists pg_net with schema extensions;

-- Configuration unique : clé publique, clé privée CHIFFRÉE (par la fonction, avec PLATFORM_ENCRYPTION_KEY),
-- et secret interne qui authentifie les appels de la base vers la fonction.
create table if not exists public.platform_push_config (
  id smallint primary key default 1 check (id = 1),
  public_key text,
  private_cipher text,
  private_iv text,
  internal_secret text not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  created_at timestamptz not null default now()
);
insert into public.platform_push_config (id) values (1) on conflict (id) do nothing;
alter table public.platform_push_config enable row level security;
revoke all on public.platform_push_config from anon, authenticated;

create table if not exists public.tenant_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  audience text not null check (audience in ('client', 'commercant')),
  order_ref text not null default '',
  user_id uuid,
  endpoint text not null check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,30}$'),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fail_count integer not null default 0,
  constraint tenant_push_subscriptions_cible check (
    (audience = 'client' and order_ref <> '') or (audience = 'commercant' and user_id is not null)
  ),
  constraint tenant_push_subscriptions_unique unique (boutique_id, audience, endpoint, order_ref)
);
create index if not exists tenant_push_subscriptions_envoi on public.tenant_push_subscriptions (boutique_id, audience, order_ref);
create index if not exists tenant_push_subscriptions_endpoint on public.tenant_push_subscriptions (endpoint);
alter table public.tenant_push_subscriptions enable row level security;
revoke all on public.tenant_push_subscriptions from anon, authenticated;

create or replace function public.tenant_orders_push_v186()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog'
as $$
declare
  v_type text;
  v_secret text;
begin
  if tg_op = 'INSERT' then
    v_type := 'nouvelle';
  elsif new.statut is distinct from old.statut then
    v_type := 'etape';
  else
    return null;
  end if;
  -- Aucun appareil abonné : aucun appel.
  if not exists (
    select 1 from public.tenant_push_subscriptions s
     where s.boutique_id = new.boutique_id
       and ((v_type = 'nouvelle' and s.audience = 'commercant')
         or (v_type = 'etape' and s.audience = 'client' and s.order_ref = new.ref))
  ) then
    return null;
  end if;
  select internal_secret into v_secret from public.platform_push_config where id = 1;
  begin
    perform net.http_post(
      url := 'https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/push-api',
      body := jsonb_build_object('action', 'evenement', 'type', v_type, 'boutique_id', new.boutique_id, 'order_id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      timeout_milliseconds := 10000
    );
  exception when others then
    -- Jamais bloquant pour la commande.
    null;
  end;
  return null;
end;
$$;
revoke all on function public.tenant_orders_push_v186() from public, anon, authenticated;

drop trigger if exists tenant_orders_push_v186 on public.tenant_orders;
create trigger tenant_orders_push_v186
  after insert or update of statut on public.tenant_orders
  for each row execute function public.tenant_orders_push_v186();
