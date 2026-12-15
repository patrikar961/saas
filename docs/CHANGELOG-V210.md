# V210 — Mise à jour de l'application, « Trouver mon ID » par le bot, commandes annulées dans le suivi

## Mise à jour automatique de l'application installée (signet)
- Le téléphone vérifie s'il existe une nouvelle version à chaque retour sur l'application (`pwa.js`).
- La nouvelle version s'installe d'elle-même : l'application se recharge si on vient de la rouvrir, sinon un bandeau « Nouvelle version disponible · Actualiser » s'affiche.
- Les pages sont relues sur le réseau avant le cache (`sw.js`), le cache ne sert qu'hors connexion.
- Sur un téléphone qui a encore l'ancienne version : fermer complètement l'application et la rouvrir une fois.

## « Trouver mon ID » ouvre le bot de la boutique
- Le bouton ouvre `t.me/<bot de la boutique>?start=id_<boutique>` (bot propre du commerçant, sinon bot partagé).
- Le bot répond avec l'identifiant, un bouton « 📋 Copier mon identifiant » et un bouton « ⬅️ Revenir à ma commande ».
- Le client a ainsi démarré le bot : les messages d'étape pourront lui parvenir.
- Sans bot connu, l'ancien lien d'aide reste proposé.
- Fonctions mises en ligne : boutique-resolve v38, shopvitrine-bot v10, telegram-link v27.

## Commande annulée dans le suivi client
- Une commande annulée (bot, tableau de bord ou identité refusée) affichait « Commande reçue ».
- Le suivi affiche maintenant « ❌ Commande annulée », un bandeau d'explication, sans frise, sans position du livreur ni « Me prévenir ».

## Inclut V208
- Correctif du débordement de l'accueil sur iPhone (PR #87).

## Tests
- `tests/test-v210-sw-maj.js`, `tests/e2e/e2e-telegram-id-v210.js`, `tests/e2e/e2e-suivi-annulee-v210.js` (échoue sur l'ancienne version, passe avec le correctif).

## NON VÉRIFIÉ en réel
- Mise à jour sur un vrai iPhone, bouton « Copier » dans Telegram, ouverture du bot depuis Safari.
