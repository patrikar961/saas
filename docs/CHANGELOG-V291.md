# V291 — Modèle Néon sur téléphone : grand titre et en-tête

Signalé sur la boutique d'exemple Café Lumière au modèle Néon (iPhone) :
- Le grand titre coloré (« COMMENCE ICI ») sortait de l'écran : un mot trop long pour la largeur est maintenant réduit
  juste ce qu'il faut (ex. 90 → 72 px sur 375 px). Un titre qui tient garde sa taille. Recalcul quand la police arrive
  et quand l'écran change de taille. Le texte penché n'est plus rogné à gauche (« ICI »).
- Un long slogan envoyait la recherche et le panier sur une ligne à part : le slogan se coupe proprement (…) dans
  l'en-tête, les boutons restent à côté du nom. Au-dessus du titre, le slogan est un peu moins espacé.
- Le réglage de taille s'applique à tous les modèles mais ne fait rien quand le titre tient (Streetwear vérifié inchangé).

Aucun changement de base ni de fonction serveur.
Test : `tests/e2e/e2e-neon-titre-v291.js` (5 ; échoue sur l'ancien code).
Non vérifié : sur un vrai iPhone après mise en ligne.
