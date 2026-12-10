-- CORNER69 V128 — limitation de débit serveur (suivi par téléphone, vérification des codes de parrainage).
-- Additif et idempotent. Fenêtre fixe par clé ; table réservée au service_role.
create table if not exists public.tenant_rate_limits (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 120),
  window_start timestamptz not null default now(),
  hits integer not null default 0,
  primary key (boutique_id, key)
);
alter table public.tenant_rate_limits enable row level security;
alter table public.tenant_rate_limits force row level security;
revoke all on public.tenant_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.tenant_rate_limits to service_role;

-- Retourne true si l'appel est autorisé (et le compte), false si la limite est atteinte.
create or replace function public.tenant_rate_limit_hit_v128(p_boutique_id uuid, p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_hits integer;
begin
  if p_boutique_id is null or p_key is null or p_max < 1 or p_window_seconds < 1 then
    raise exception using errcode = '22023', message = 'Invalid rate limit request';
  end if;
  insert into public.tenant_rate_limits as r (boutique_id, key, window_start, hits)
  values (p_boutique_id, left(p_key, 120), now(), 1)
  on conflict (boutique_id, key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  if random() < 0.02 then
    delete from public.tenant_rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_max;
end;
$$;
revoke all on function public.tenant_rate_limit_hit_v128(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.tenant_rate_limit_hit_v128(uuid, text, integer, integer) to service_role;
