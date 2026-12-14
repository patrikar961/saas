-- ShopTavitrine V193 — variante par défaut du bouton « + » du catalogue, choisie par l'administrateur.
-- Vide = le bouton prévu par le modèle. Le commerçant peut choisir une autre variante dans ses réglages (infos.bouton_ajout).
-- Additive et rejouable.
begin;
alter table public.platform_boutiques add column if not exists bouton_ajout text not null default '';
do $$ begin
  alter table public.platform_boutiques drop constraint if exists platform_boutiques_bouton_ajout_check;
  alter table public.platform_boutiques add constraint platform_boutiques_bouton_ajout_check
    check (bouton_ajout in ('', 'rond', 'carre', 'contour', 'pilule', 'panier', 'plein', 'texte'));
end $$;
commit;
