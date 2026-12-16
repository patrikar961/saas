-- ShopTavitrine V224 — accès assistance : le commerçant autorise l'équipe ShopTavitrine à gérer sa boutique
-- pendant une durée qu'il choisit, sans jamais donner ses identifiants. Tout est vérifié côté serveur
-- (compte administrateur + autorisation encore valide), et chaque modification est inscrite au journal.
-- Additive et rejouable.
create table if not exists public.platform_support_access (
  boutique_id uuid primary key references public.platform_boutiques(id) on delete cascade,
  accorde_par uuid not null,
  accorde_le timestamptz not null default now(),
  fin timestamptz not null,
  revoque_le timestamptz,
  constraint platform_support_access_duree check (fin > accorde_le and fin <= accorde_le + interval '31 days')
);
create table if not exists public.platform_support_journal (
  id bigserial primary key,
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  admin_id uuid not null,
  ressource text not null check (char_length(ressource) <= 24),
  action text not null check (char_length(action) <= 24),
  cree_le timestamptz not null default now()
);
create index if not exists platform_support_journal_boutique on public.platform_support_journal (boutique_id, cree_le desc);
alter table public.platform_support_access enable row level security;
alter table public.platform_support_journal enable row level security;
revoke all on public.platform_support_access from anon, authenticated;
revoke all on public.platform_support_journal from anon, authenticated;
revoke all on sequence public.platform_support_journal_id_seq from anon, authenticated;

-- Fin de l'autorisation en cours (null si aucune autorisation valide).
create or replace function public.platform_assistance_fin_v224(p_boutique_id uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select fin from public.platform_support_access
  where boutique_id = p_boutique_id and revoque_le is null and fin > now();
$$;
revoke all on function public.platform_assistance_fin_v224(uuid) from public, anon, authenticated;
