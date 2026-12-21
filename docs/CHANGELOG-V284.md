# V284 — Vitrine Streetwear : cartes produit et écran de chargement

- Cartes produit sur téléphone (2 colonnes) : « À PARTIR DE 70,00 € » et « 6 pointures » débordaient sur la carte
  voisine. « À partir de » passe en petit au-dessus du prix, le nombre de tailles en dessous. Textes inchangés ;
  les autres modèles ne sont pas touchés (le préfixe a simplement sa propre balise).
- Écran de chargement : à partir de la 2e visite, il montrait d'abord les couleurs du studio (fond clair) puis passait au
  noir quand le modèle Streetwear s'appliquait. Le modèle de vitrine est maintenant retenu avec les couleurs et posé dès
  le premier affichage. (La toute première visite après la mise à jour peut encore le montrer une fois, le temps que le
  téléphone retienne le modèle.)

Aucun changement de base de données ni de fonction serveur.
Test : `tests/e2e/e2e-vitrine-streetwear-v284.js` (5 ; le contrôle des cartes échoue sur l'ancien code).
Non vérifié : sur le téléphone du commerçant après mise en ligne.
