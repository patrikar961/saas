# V285 — Palettes de couleurs pour les modèles Streetwear et Néon

- Gestion → Réglages → Modèle et studio visuel : quand le modèle est Streetwear (c69-51) ou Néon (c69-61 à 70),
  un bloc « 🎨 Couleurs du modèle » propose 10 choix avec aperçu : Vert acide (d'origine), Orange, Rouge, Rose fluo,
  Violet, Bleu électrique, Bleu glace, Or, Noir et blanc, et « Ma couleur » (accent au choix ; fond légèrement teinté ;
  alerte si la couleur se voit mal sur le fond noir). Toujours sur fond sombre.
- Vitrine : toute la page suit (fond, cartes, boutons, prix, menus, néon, écran de chargement, barre du navigateur).
  Le texte des boutons passe en noir ou blanc selon ce qui se lit le mieux. La palette est retenue pour la visite
  suivante (affichée dès le début).
- Sans palette choisie, les couleurs d'origine sont exactement les mêmes. Les autres modèles ne sont pas touchés
  (ils ne lisent pas ces couleurs). Changer de modèle garde le choix pour quand on revient à Streetwear/Néon.

Technique : nouveau `palettes-modeles.js` (vitrine + gestion) ; réglage `infos.palette_modele` ({ id } ou
{ id: "perso", accent }) — aucun changement de base ni de fonction serveur (infos est déjà enregistré et publié tel quel).
Les couleurs figées des feuilles Streetwear/Néon lisent maintenant des variables avec la même valeur par défaut.
Test : `tests/e2e/e2e-palettes-modeles-v285.js` (15).
Non vérifié : sur un vrai téléphone après mise en ligne.
