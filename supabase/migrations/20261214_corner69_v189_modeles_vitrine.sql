-- ShopTavitrine V189 — modèles de vitrine pilotés depuis l'administration.
--   * Galerie : l'administrateur peut retirer un modèle de la liste proposée aux commerçants
--     ou le marquer « conseillé ». Sans ligne, un modèle est proposé et non conseillé.
--   * Par boutique : modèles proposés = tous / ceux de l'activité du modèle attribué / seulement le modèle attribué.
--   * Le serveur vérifie le modèle choisi par le commerçant à chaque enregistrement des réglages.
--     Le modèle déjà en place reste toujours accepté : rien ne change pour une boutique existante.
-- Les identifiants c69-01 … c69-50 suivent l'ordre du registre storefront-templates.js :
-- 10 activités × 5 styles, l'activité vaut (numéro - 1) / 5.
-- Additive et rejouable.
begin;

create table if not exists public.platform_modeles (
  template_id text primary key check (template_id ~ '^c69-(0[1-9]|[1-4][0-9]|50)$'),
  propose boolean not null default true,
  conseille boolean not null default false,
  maj_le timestamptz not null default now()
);
alter table public.platform_modeles enable row level security;
revoke all on public.platform_modeles from anon, authenticated;

alter table public.platform_boutiques add column if not exists modeles_autorises text not null default 'tous';
do $$ begin
  alter table public.platform_boutiques drop constraint if exists platform_boutiques_modeles_autorises_check;
  alter table public.platform_boutiques add constraint platform_boutiques_modeles_autorises_check
    check (modeles_autorises in ('tous', 'activite', 'attribue'));
end $$;

create or replace function public.platform_modele_activite_v189(p_template_id text)
returns int language sql immutable set search_path = public as $$
  select case when coalesce(p_template_id, '') ~ '^c69-(0[1-9]|[1-4][0-9]|50)$'
    then (substr(p_template_id, 5)::int - 1) / 5 else null end;
$$;

-- Ce que la gestion d'une boutique a besoin de savoir pour afficher la galerie.
create or replace function public.platform_modeles_boutique_v189(p_boutique_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'autorises', b.modeles_autorises,
    'attribue', case when public.platform_modele_activite_v189(b.template_id) is not null then b.template_id else '' end,
    'caches', coalesce((select jsonb_agg(m.template_id order by m.template_id) from public.platform_modeles m where not m.propose), '[]'::jsonb),
    'conseilles', coalesce((select jsonb_agg(m.template_id order by m.template_id) from public.platform_modeles m where m.conseille and m.propose), '[]'::jsonb))
  from public.platform_boutiques b where b.id = p_boutique_id;
$$;

-- Le modèle demandé par le commerçant est-il autorisé ?
create or replace function public.platform_modele_ok_v189(p_boutique_id uuid, p_template_id text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  b record;
  actuel text;
  t text := coalesce(p_template_id, '');
  act_t int := public.platform_modele_activite_v189(t);
  act_a int;
begin
  if t = '' then return true; end if;                       -- « Automatique »
  select modeles_autorises, template_id into b from public.platform_boutiques where id = p_boutique_id;
  if not found then return false; end if;
  select coalesce(donnees #>> '{infos,template_id}', '') into actuel from public.tenant_settings where boutique_id = p_boutique_id;
  if t = coalesce(actuel, '') then return true; end if;     -- le modèle déjà en place reste accepté
  if t = coalesce(b.template_id, '') and act_t is not null then return true; end if;  -- le modèle attribué
  if act_t is null then return false; end if;               -- identifiant inconnu
  if exists (select 1 from public.platform_modeles m where m.template_id = t and not m.propose) then return false; end if;
  if b.modeles_autorises = 'attribue' then
    return public.platform_modele_activite_v189(b.template_id) is null;  -- sans modèle attribué valide : pas de blocage
  end if;
  if b.modeles_autorises = 'activite' then
    act_a := public.platform_modele_activite_v189(b.template_id);
    return act_a is null or act_a = act_t;
  end if;
  return true;
end $$;

revoke all on function public.platform_modeles_boutique_v189(uuid) from public, anon, authenticated;
revoke all on function public.platform_modele_ok_v189(uuid, text) from public, anon, authenticated;
grant execute on function public.platform_modeles_boutique_v189(uuid) to service_role;
grant execute on function public.platform_modele_ok_v189(uuid, text) to service_role;

commit;
