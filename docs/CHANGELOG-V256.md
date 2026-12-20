# V256 — Mini app Telegram en plein écran

- Au lancement dans Telegram (iPhone et Android, Telegram 8.0 ou plus récent), la boutique demande le plein écran (`requestFullscreen`). Ailleurs (ordinateur, vieux Telegram) : comportement précédent (`expand`).
- Marges de sécurité : en plein écran, l'en-tête et la barre du bas sont décalés de la somme des marges fournies par Telegram, pour ne pas passer sous l'encoche ni sous les boutons Fermer / Menu de Telegram.
- Barres de Telegram (haut, fond, bas) aux couleurs de la palette de la boutique, mises à jour si la palette change.
Fichiers : docs/app.js, docs/theme.css, docs/tenant-loader.js, docs/index.html, docs/sw.js.
Non testé dans Telegram (impossible depuis ici) : à essayer sur iPhone après dépôt, en rouvrant la mini app.
