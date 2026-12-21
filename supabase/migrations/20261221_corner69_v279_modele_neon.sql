-- ShopTavitrine V279 — modèle Néon (c69-61 à c69-70, un par activité ; activité = numéro - 61).
-- Additive et rejouable : on accepte seulement de nouveaux identifiants ; aucune boutique n'est modifiée.
begin;

do $$ begin
  alter table public.platform_modeles drop constraint if exists platform_modeles_template_id_check;
  alter table public.platform_modeles add constraint platform_modeles_template_id_check
    check (template_id ~ '^c69-(0[1-9]|[1-6][0-9]|70)$');
end $$;

create or replace function public.platform_modele_activite_v189(p_template_id text)
returns int language sql immutable set search_path = public as $$
  select case
    when coalesce(p_template_id, '') ~ '^c69-(0[1-9]|[1-4][0-9]|50)$' then (substr(p_template_id, 5)::int - 1) / 5
    when coalesce(p_template_id, '') ~ '^c69-(5[1-9]|60)$' then substr(p_template_id, 5)::int - 51
    when coalesce(p_template_id, '') ~ '^c69-(6[1-9]|70)$' then substr(p_template_id, 5)::int - 61
    else null end;
$$;

commit;
