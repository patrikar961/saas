# V293 — Filtre « Taille » du catalogue : vêtements et pointures

Signalé sur L'accessible 69 (Streetwear) : la liste « Taille » ne montrait que les pointures.
- Avant, seules les variantes nommées « Taille » ou « Pointure » comptaient ; l'ensemble Under Armour (XS à XXL,
  variante sans nom) était absent. Les variantes sans nom qui sont des tailles sont maintenant reconnues
  (XS…XXL, 2XL…5XL, TU, 38, 42.5, 38/40…). Des couleurs ou autres choix (Rouge, Bleu…) ne sont pas pris pour des tailles.
- Quand la boutique a des vêtements et des chaussures : deux groupes dans la liste, « Tailles » (dans l'ordre XS, S, M,
  L, XL…) puis « Pointures ». Choisir une taille affiche les produits qui l'ont en stock, comme avant.

Aucun changement de base ni de fonction serveur.
Test : `tests/e2e/e2e-filtre-taille-v293.js` (6, catalogue réel anonymisé ; échoue sur l'ancien code).
Non vérifié : sur un vrai téléphone après mise en ligne.
