# CORNER69 — V17

## Studio de templates — aperçu alimenté par le catalogue

- Correction du raccordement des filtres métier et famille visuelle : les cartes portent désormais l'identifiant attendu par le filtrage.
- Application des filtres dès l'ouverture des réglages, en cohérence avec le métier sélectionné.
- L'aperçu récupère les produits réellement disponibles : catalogue Supabase lorsque le mode connecté est configuré, catalogue local personnalisé en démonstration, puis catalogue de base en solution de repli.
- Les cartes d'aperçu reprennent le nom, le format, la description, le prix ou le prix promotionnel, les photos et l'indication de présence d'une vidéo.
- Les images raster intégrées (JPEG, PNG, WebP, GIF) restent affichables ; les schémas de données non image ne sont pas injectés dans les aperçus.
- Les produits épuisés restent visibles dans l'aperçu : leur statut commercial n'est pas modifié par le studio.
- Aucun produit, prix, variante, stock, photo, vidéo, commande ou historique n'est réécrit par l'ouverture ou la sélection d'un aperçu.

## Tests

- Syntaxe JavaScript de `reglages.js` contrôlée.
- Tests statiques locaux étendus : filtres, source catalogue local/Supabase et médias.
- La suite de tests locale passe.

## Limites restantes

- Le studio administrateur (création, duplication, publication, archivage, autorisations et attribution) n'est pas encore livré.
- Les aperçus restent des compositions de présentation ; les 50 modèles ne sont pas encore 50 parcours métier complets.
- La prévisualisation Safari iPhone et la persistance Supabase doivent être testées sur une instance connectée réelle.
