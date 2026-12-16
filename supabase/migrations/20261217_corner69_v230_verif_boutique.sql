-- V230 — Vérification d'identité DANS la boutique. Additive et rejouable.
-- Le client dépose la photo de sa pièce d'identité et son selfie vidéo depuis la page de sa commande.
-- Les fichiers vont dans un espace de stockage PRIVÉ (aucune adresse publique) ; seul le commerçant de la
-- boutique les voit, par des liens temporaires de 10 minutes (fonction verif-api).
-- Ils sont effacés dès la décision du commerçant (ou si la commande se termine), et au plus tard 7 jours après dépôt :
-- un minuteur (pg_cron, toutes les heures) demande la purge à verif-api.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('corner69-verif', 'corner69-verif', false, 52428800,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.tenant_verif_files (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  order_ref text not null,
  kind text not null,
  path text not null unique,
  mime text not null default '',
  taille integer not null default 0,
  cree_le timestamptz not null default now(),
  a_effacer boolean not null default false,
  notifie_le timestamptz,
  constraint tenant_verif_files_kind_check check (kind in ('piece', 'selfie')),
  constraint tenant_verif_files_ref_check check (order_ref ~ '^[A-Z0-9]{6,40}$'),
  constraint tenant_verif_files_path_check check (path !~ '\.\.' and length(path) <= 300)
);
create index if not exists tenant_verif_files_commande_idx on public.tenant_verif_files (boutique_id, order_ref);
create index if not exists tenant_verif_files_purge_idx on public.tenant_verif_files (cree_le) ;
alter table public.tenant_verif_files enable row level security;
revoke all on table public.tenant_verif_files from anon, authenticated;

-- Dès que la décision est prise (vérifiée / refusée) ou que la commande se termine, les fichiers sont à effacer.
create or replace function public.tenant_verif_files_marquer_v230()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  if coalesce(old.client->>'verification', '') = 'a_faire'
     and (coalesce(new.client->>'verification', '') <> 'a_faire' or new.statut in ('annulee', 'archivee', 'livree')) then
    update public.tenant_verif_files set a_effacer = true
     where boutique_id = new.boutique_id and order_ref = new.ref and not a_effacer;
  end if;
  return new;
end;
$$;
drop trigger if exists tenant_verif_files_marquer_v230 on public.tenant_orders;
create trigger tenant_verif_files_marquer_v230 after update of client, statut on public.tenant_orders
  for each row execute function public.tenant_verif_files_marquer_v230();

-- Secret interne du minuteur de purge (jamais exposé : RLS, aucun droit public).
create table if not exists public.platform_verif_config (
  id integer primary key default 1,
  internal_secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  constraint platform_verif_config_un check (id = 1)
);
alter table public.platform_verif_config enable row level security;
revoke all on table public.platform_verif_config from anon, authenticated;
insert into public.platform_verif_config (id) values (1) on conflict (id) do nothing;

create or replace function public.platform_verif_purge_v230()
returns bigint
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare v_secret text; v_id bigint;
begin
  select internal_secret into v_secret from public.platform_verif_config where id = 1;
  if not exists (select 1 from public.tenant_verif_files where a_effacer or cree_le < now() - interval '7 days') then return null; end if;
  select net.http_post(
    url := 'https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/verif-api',
    body := jsonb_build_object('action', 'purge'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-purge-secret', v_secret)
  ) into v_id;
  return v_id;
end;
$$;
revoke all on function public.platform_verif_purge_v230() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'corner69-verif-purge';
select cron.schedule('corner69-verif-purge', '17 * * * *', 'select public.platform_verif_purge_v230()');
