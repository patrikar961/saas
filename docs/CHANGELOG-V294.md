# V294 — Catégories : taper son propre emoji (régression V283 corrigée)

- Signalé : impossible d'entrer son emoji pour une catégorie. En V283, en refaisant le bloc « Icône », le champ où l'on
  tapait son emoji avait été caché par erreur : seuls les 30 emojis de la grille restaient possibles.
- Le champ revient, visible sous la grille : « Votre emoji n'est pas dans la liste ? Tapez-le ici » (grand, centré).
  Un emoji tapé s'affiche dans l'aperçu et désélectionne la grille ; il est enregistré avec la catégorie.

Aucun changement de base ni de fonction serveur.
Test : `tests/e2e/e2e-icone-categorie-v283.js` corrigé (il vérifiait à tort que le champ était caché) et complété (6).
Non vérifié : sur un vrai iPhone (clavier emoji) après mise en ligne.
