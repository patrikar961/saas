# V277 — Réglages sur téléphone : plus clair, plus pratique

Retour du commerçant (captures iPhone) : icônes mal alignées, titres trop gros, flèches ▾ peu parlantes,
bouton « Enregistrer » qui cache les rubriques, texte de démonstration coupé sous la barre d'onglets.

Sur téléphone uniquement (≤ 700 px), sans changer l'ordinateur :

- Les cinq familles forment une liste compacte façon « Réglages » du téléphone : icône dans une tuile alignée,
  titre lisible, description sur deux lignes maximum, chevron ›.
- Une famille ouverte prend tout l'écran, avec « ‹ » pour revenir à la liste. Une seule famille ouverte à la fois.
- Les rubriques à l'intérieur ont la même icône en petite tuile ; les rubriques sans icône en ont une
  (Messages envoyés ✉️, Comment vos clients 💡, Sur ce téléphone 📱, Assistance 🛟). Les icônes personnelles
  de `docs/icones/` restent prioritaires.
- Le bouton « Enregistrer » reste à sa place tant que rien n'a changé. Dès une modification, il se colle en bas
  avec « Modifications non enregistrées » et devient « Enregistrer les modifications ». Après l'enregistrement, il reprend sa place.
- Le texte de bas de page ne passe plus sous la barre d'onglets.

Fichiers : `gestion-mobile.css` (v277), `tenant-central-gestion.js` (v277), `sw.js` (stv-277).
Test : `tests/e2e/e2e-reglages-v277.js` (8 contrôles ; échoue sur l'ancien code).
Non vérifié sur un vrai téléphone.
