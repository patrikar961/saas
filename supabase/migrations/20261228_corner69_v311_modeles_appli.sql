-- ShopTavitrine V311 — modèles « Appli » (c69-151 à c69-160, clair) et « Appli Nuit » (c69-161 à c69-170, sombre),
-- un par activité (activité = numéro - 151, ou numéro - 161).
-- Additive et rejouable : on accepte seulement de nouveaux identifiants ; aucune boutique n'est modifiée.
begin;

do $$ begin
  alter table public.platform_modeles drop constraint if exists platform_modeles_template_id_check;
  alter table public.platform_modeles add constraint platform_modeles_template_id_check
    check (template_id ~ '^c69-(0[1-9]|[1-9][0-9]|1[0-6][0-9]|170)$');
end $$;

create or replace function public.platform_modele_activite_v189(p_template_id text)
returns int language sql immutable set search_path = public as $$
  select case
    when coalesce(p_template_id, '') ~ '^c69-(0[1-9]|[1-4][0-9]|50)$' then (substr(p_template_id, 5)::int - 1) / 5
    when coalesce(p_template_id, '') ~ '^c69-(5[1-9]|60)$' then substr(p_template_id, 5)::int - 51
    when coalesce(p_template_id, '') ~ '^c69-(6[1-9]|70)$' then substr(p_template_id, 5)::int - 61
    when coalesce(p_template_id, '') ~ '^c69-(7[1-9]|80)$' then substr(p_template_id, 5)::int - 71
    when coalesce(p_template_id, '') ~ '^c69-(8[1-9]|90)$' then substr(p_template_id, 5)::int - 81
    when coalesce(p_template_id, '') ~ '^c69-(9[1-9]|100)$' then substr(p_template_id, 5)::int - 91
    when coalesce(p_template_id, '') ~ '^c69-(10[1-9]|110)$' then substr(p_template_id, 5)::int - 101
    when coalesce(p_template_id, '') ~ '^c69-(11[1-9]|120)$' then substr(p_template_id, 5)::int - 111
    when coalesce(p_template_id, '') ~ '^c69-(12[1-9]|130)$' then substr(p_template_id, 5)::int - 121
    when coalesce(p_template_id, '') ~ '^c69-(13[1-9]|140)$' then substr(p_template_id, 5)::int - 131
    when coalesce(p_template_id, '') ~ '^c69-(14[1-9]|150)$' then substr(p_template_id, 5)::int - 141
    when coalesce(p_template_id, '') ~ '^c69-(15[1-9]|160)$' then substr(p_template_id, 5)::int - 151
    when coalesce(p_template_id, '') ~ '^c69-(16[1-9]|170)$' then substr(p_template_id, 5)::int - 161
    else null end;
$$;

commit;
