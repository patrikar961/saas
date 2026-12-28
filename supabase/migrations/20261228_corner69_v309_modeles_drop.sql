-- ShopTavitrine V309 — modèles « Drop » (c69-111 à c69-120, sombre) et « Drop Blanc » (c69-121 à c69-130, clair),
-- un par activité (activité = numéro - 111, ou numéro - 121).
-- Additive et rejouable : on accepte seulement de nouveaux identifiants ; aucune boutique n'est modifiée.
begin;

do $$ begin
  alter table public.platform_modeles drop constraint if exists platform_modeles_template_id_check;
  alter table public.platform_modeles add constraint platform_modeles_template_id_check
    check (template_id ~ '^c69-(0[1-9]|[1-9][0-9]|1[0-2][0-9]|130)$');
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
    else null end;
$$;

commit;
