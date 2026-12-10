# CHANGELOG V121 — avis clients en central

- Migration `20261210_corner69_v121_central_reviews.sql` (appliquée en production) : `tenant_storefront_review_create_v121`. Un avis n'est possible que pour une commande LIVRÉE, authentifiée par son jeton de suivi, une seule fois par commande ; il naît « en_attente ».
- `tenant-storefront-api` v3 : action `leave-review` ; le catalogue renvoie les avis publiés (auteur, note, texte, date), 30 maximum.
- Vitrine centrale : les avis publiés s'affichent ; le dépôt d'avis essaie les commandes de l'appareil jusqu'à en trouver une livrée ; le formulaire explique la règle.
- Tableau de bord central, onglet Modules métier > Avis : bouton Publier / Masquer.
- Cache `?v=121`.

## Tests
`tests/test-v121-avis-centraux.py` (8), `tests/e2e/e2e-central-avis-v121.js` (4), `e2e-central-storefront-v118.js` mis à jour. Recette SQL annulée en production : non livrée refusée, mauvais jeton refusé, note invalide refusée, avis accepté en attente, doublon refusé.

## Limites
Pas d'appel HTTP réel aux fonctions déployées depuis l'environnement de travail.
