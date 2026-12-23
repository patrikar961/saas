# V295 — Produits : nom de variante libre

- Signalé : impossible de taper son propre nom de variante. « Nom de la variante » était une liste fermée (Taille,
  Pointure, Couleur, Parfum…). Elle propose maintenant « Autre : je l'écris moi-même… », qui ouvre un champ libre
  (ex. Saveur, Arôme, Pierre, Longueur). Laissé vide : message clair. Un nom personnel déjà enregistré est retrouvé
  à la modification. La boutique affiche ce nom sur la fiche.
- Chaque ligne de variante s'appelle désormais « Choix » (ex. M, Rouge, 500 g) : il n'y a plus deux champs appelés
  « Nom de la variante ».
- Démonstration : le nom de la variante était perdu à l'enregistrement (le vrai serveur le gardait déjà) ; corrigé.

Aucun changement de base ni de fonction serveur.
Test : `tests/e2e/e2e-variante-libre-v295.js` (8).
Non vérifié : sur un vrai téléphone après mise en ligne.
