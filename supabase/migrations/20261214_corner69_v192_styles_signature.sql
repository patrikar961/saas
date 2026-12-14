-- ShopTavitrine V192 — modèles Signature (styles complets par activité) et boutique d'exemple streetwear.
--   * Les identifiants de modèles c69-51 à c69-60 sont acceptés (Signature ; activité = numéro - 51).
--   * Les boutiques d'exemple passent sur leur modèle Signature (seulement les lignes marquées « exemple »).
--   * Nouvelle boutique d'exemple « Avenue 69 » (streetwear), mêmes règles : aucune commande possible.
-- Additive et rejouable : aucune vraie boutique n'est modifiée.
begin;

do $$ begin
  alter table public.platform_modeles drop constraint if exists platform_modeles_template_id_check;
  alter table public.platform_modeles add constraint platform_modeles_template_id_check
    check (template_id ~ '^c69-(0[1-9]|[1-5][0-9]|60)$');
end $$;

create or replace function public.platform_modele_activite_v189(p_template_id text)
returns int language sql immutable set search_path = public as $$
  select case
    when coalesce(p_template_id, '') ~ '^c69-(0[1-9]|[1-4][0-9]|50)$' then (substr(p_template_id, 5)::int - 1) / 5
    when coalesce(p_template_id, '') ~ '^c69-(5[1-9]|60)$' then substr(p_template_id, 5)::int - 51
    else null end;
$$;

update public.platform_boutiques b set template_id = v.tpl, maj_le = now()
  from (values ('exemple-cafe','c69-52'),('exemple-restaurant','c69-54'),('exemple-mode','c69-51'),
               ('exemple-fleuriste','c69-53'),('exemple-beaute','c69-56'),('exemple-epicerie','c69-57')) as v(slug, tpl)
 where b.slug = v.slug and b.exemple;
update public.tenant_settings s set donnees = jsonb_set(s.donnees, '{infos,template_id}', to_jsonb(b.template_id)), maj_le = now()
  from public.platform_boutiques b
 where b.id = s.boutique_id and b.exemple and b.template_id like 'c69-5%';

do $seed$
declare s jsonb; c jsonb; p jsonb; bid uuid; i int;
begin
  for s in select * from jsonb_array_elements($d$[{"slug":"exemple-streetwear","nom":"Avenue 69","secteur":"mode","tpl":"c69-51","reglages":{"nom":"Avenue 69","slogan":"Sneakers & streetwear","accroche":"Running et streetwear, livrés en ville et envoyés partout en France. Pointures disponibles affichées, épuisés signalés.","baseline":"Livraison en ville · envoi en France","theme":"charbon","catalogue_layout":"grid","infos":{"secteur":"mode","template_id":"c69-51","hero_titre":"La sneaker","hero_accent":"sans détour.","pastilles":[{"b":"48 h","s":"Livraison"},{"b":"14 j","s":"Pour changer d'avis"},{"b":"100 %","s":"Contrôlé avant envoi"}]},"modes":{"meetup":true,"livraison":true,"envoi":true,"lieu_meetup":""},"livraison":{"frais":5,"gratuiteAPartirDe":80,"minimum":0,"zone":"Centre-ville","creneaux":[]}},"categories":[{"id":"running","nom":"Running","emoji":" "},{"id":"trail","nom":"Trail","emoji":" "},{"id":"ensembles","nom":"Ensembles","emoji":" "}],"produits":[{"id":"xt-6","nom":"XT-6 · Salomon","rayon":"trail","prix":189.9,"contenu":{"description":"La silhouette trail devenue un classique de la ville. Laçage rapide, mesh renforcé, semelle crantée.","media_gallery":[{"type":"image","url":"exemples/streetwear/salomon-1.jpg","name":"XT-6 · Salomon"}],"options":[{"id":"40","nom":"40","prix":189.9},{"id":"41","nom":"41","prix":189.9},{"id":"42","nom":"42","prix":189.9},{"id":"43","nom":"43","prix":189.9},{"id":"44","nom":"44","prix":189.9},{"id":"45","nom":"45","prix":189.9}]},"stock":{"options":{"40":0}}},{"id":"cloudsurfer","nom":"Cloudsurfer · On","rayon":"running","prix":169.9,"contenu":{"description":"Semelle aux alvéoles apparentes, tige en maille légère. Pensée pour dérouler sur le bitume.","media_gallery":[{"type":"image","url":"exemples/streetwear/on-1.jpg","name":"Cloudsurfer · On"}],"options":[{"id":"40","nom":"40","prix":169.9},{"id":"41","nom":"41","prix":169.9},{"id":"42","nom":"42","prix":169.9},{"id":"43","nom":"43","prix":169.9},{"id":"44","nom":"44","prix":169.9},{"id":"45","nom":"45","prix":169.9}]},"stock":{"options":{"45":0}}},{"id":"progrid","nom":"ProGrid · Saucony","rayon":"running","prix":109.9,"contenu":{"description":"Allure running des années 2000 : mesh alvéolé, empiècements argentés, amorti confortable.","media_gallery":[{"type":"image","url":"exemples/streetwear/saucony-1.jpg","name":"ProGrid · Saucony"}],"options":[{"id":"40","nom":"40","prix":109.9},{"id":"41","nom":"41","prix":109.9},{"id":"42","nom":"42","prix":109.9},{"id":"43","nom":"43","prix":109.9},{"id":"44","nom":"44","prix":109.9}]},"stock":{}},{"id":"gel-evate-3","nom":"Gel-Evate 3 · ASICS","rayon":"running","prix":79.9,"contenu":{"description":"Chaussure polyvalente avec amorti GEL et maille aérée. Coloris turquoise très lumineux.","media_gallery":[{"type":"image","url":"exemples/streetwear/asics-1.jpg","name":"Gel-Evate 3 · ASICS"}],"options":[{"id":"37","nom":"37","prix":79.9},{"id":"38","nom":"38","prix":79.9},{"id":"39","nom":"39","prix":79.9},{"id":"40","nom":"40","prix":79.9}]},"stock":{"options":{"37":0}}},{"id":"ensemble-half-zip","nom":"Ensemble training ½ zip","rayon":"ensembles","prix":89.9,"contenu":{"description":"Haut à col zippé et pantalon fuselé assortis, détails réfléchissants. Trois coloris.","media_gallery":[{"type":"image","url":"exemples/streetwear/under-noir.jpg","name":"Ensemble training ½ zip"},{"type":"image","url":"exemples/streetwear/under-gris.jpg","name":"Ensemble training ½ zip"},{"type":"image","url":"exemples/streetwear/under-vert.jpg","name":"Ensemble training ½ zip"}],"options":[{"id":"S","nom":"S","prix":89.9},{"id":"M","nom":"M","prix":89.9},{"id":"L","nom":"L","prix":89.9},{"id":"XL","nom":"XL","prix":89.9},{"id":"XXL","nom":"XXL","prix":89.9}]},"stock":{"options":{"XXL":0}}},{"id":"gel-cumulus-16","nom":"Gel-Cumulus 16 · ASICS","rayon":"running","prix":89.9,"contenu":{"description":"Amorti GEL pour les sorties régulières. Toutes les pointures sont parties : revenez bientôt.","media_gallery":[{"type":"image","url":"exemples/streetwear/asics-2.jpg","name":"Gel-Cumulus 16 · ASICS"}],"options":[{"id":"37","nom":"37","prix":89.9},{"id":"38","nom":"38","prix":89.9},{"id":"39","nom":"39","prix":89.9},{"id":"40","nom":"40","prix":89.9}]},"stock":{"etat":"rupture"}}]}]$d$::jsonb) loop
    insert into public.platform_boutiques (slug, nom, secteur, template_id, statut, central_runtime_status, owner_email, notes, exemple, telegram_shared_allowed)
    values (s->>'slug', s->>'nom', s->>'secteur', s->>'tpl', 'active', 'ready', '',
            'Boutique d''exemple ShopTavitrine (V192) : visible par tous, aucune commande possible.', true, false)
    on conflict (slug) do nothing;
    select id into bid from public.platform_boutiques where slug = s->>'slug' and exemple;
    continue when bid is null;
    insert into public.tenant_settings (boutique_id, donnees) values (bid, s->'reglages') on conflict (boutique_id) do nothing;
    i := 0;
    for c in select * from jsonb_array_elements(s->'categories') loop
      i := i + 1;
      insert into public.tenant_categories (boutique_id, id, nom, emoji, position) values (bid, c->>'id', c->>'nom', c->>'emoji', i) on conflict do nothing;
    end loop;
    for p in select * from jsonb_array_elements(s->'produits') loop
      insert into public.tenant_products (boutique_id, id, nom, rayon, prix, stock, contenu)
      values (bid, p->>'id', p->>'nom', p->>'rayon', (p->>'prix')::numeric, coalesce(p->'stock', '{}'::jsonb), p->'contenu') on conflict do nothing;
    end loop;
  end loop;
end $seed$;

commit;
