# V296 — Catalogues en liste : photos en hauteur (9:16) sans déformer le catalogue

- Signalé : dans un catalogue en liste (photo à gauche, texte à droite), une photo prise en hauteur au téléphone
  agrandissait sa carte : cartes de tailles différentes, bandes noires autour de la photo.
- La photo remplit maintenant son cadre (recadrée au centre) et ne change plus la hauteur de la carte : toutes les
  cartes ont la même taille (ex. 187/148 px → 148 px partout). Concerne les cartes en liste (épicerie, général,
  restaurant/menu) et les mises en page à image latérale (Élégant, Premium, et les grandes cartes Éditorial/Dynamique).
- Catalogues en grille : inchangés.

Aucun changement de base ni de fonction serveur.
Test : `tests/e2e/e2e-photos-portrait-v296.js` (4 ; échoue sur l'ancien code), photos de test dans `tests/e2e/donnees/`.
Non vérifié : sur un vrai téléphone après mise en ligne.
