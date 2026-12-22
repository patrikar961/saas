# V292 — Bannière : diaporama ou vidéo en fond, pour toutes les boutiques

- Gestion → Réglages → Ma boutique (accueil) : **Style de la bannière** — Photo (comme avant), **Diaporama** (les photos
  défilent toutes seules, une toutes les 3 à 10 s) ou **Vidéo** (en fond, en boucle, sans son). Choisir un style active
  la bannière. Les photos et la vidéo s'ajoutent toujours dans Produits → « Bannières du catalogue ».
- Vitrine, tous les modèles (Streetwear compris, qui n'avait pas de bannière : elle n'y apparaît que pour Diaporama ou Vidéo) :
  - Diaporama : fondu entre les photos (8 au plus), points pour choisir une photo, glisser du doigt, bouton pause ;
  - Vidéo : lecture automatique sans son, en boucle ; la première photo s'affiche pendant le chargement ; bouton pause ;
  - arrêt quand la bannière sort de l'écran ou que l'onglet est quitté ; aucune animation automatique si le téléphone
    demande « moins d'animations » ou d'économiser les données (bouton ▶ pour lancer) ;
  - « Vidéo » sans vidéo déposée, ou diaporama avec une seule photo : la photo s'affiche, comme avant.
- Sans choix du commerçant, rien ne change (style « Photo »).

Aucun changement de base ni de fonction serveur (réglages dans `infos.bandeau_mode` et `infos.bandeau_vitesse`).
Test : `tests/e2e/e2e-banniere-v292.js` (18), avec des photos et une courte vidéo de test dans `tests/e2e/donnees/`.
Non vérifié : sur un vrai iPhone (lecture automatique de la vidéo, glisser) après mise en ligne.
