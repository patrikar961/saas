# V213 — Expérience client plus facile

## Plus d'identifiant Telegram à recopier
- Quand la boutique a un bot, le client qui choisit Telegram n'a plus rien à saisir. Le champ « identifiant » devient facultatif et reste replié (« J'ai déjà mon identifiant Telegram »).
- Après la commande, le suivi affiche « 📲 Recevez chaque étape sur Telegram » avec un bouton « Activer le suivi Telegram ». Il ouvre le bot avec `s_<REF>_<boutique>`, et le bot relie la commande au compte Telegram en un geste.
- Côté serveur, la liaison ne se fait que si la commande a été passée avec Telegram et qu'elle n'est encore reliée à aucun compte. Une commande déjà reliée à un autre compte est refusée. Un bot propre reste limité à sa boutique.

## Recommander en 1 geste
- Dans le suivi, « 🔁 Recommander la même chose » remet le même produit, avec la même variante et la même quantité, puis va à la validation.
- Un article épuisé ou retiré n'est pas ajouté. Le client est prévenu et reste sur son panier.

## « Mes commandes » dans le bot
- Le bouton « 🧾 Mes commandes » de la vitrine du bot, ou la commande `/commandes`, liste les commandes suivies sur ce Telegram (60 derniers jours, 10 au plus), avec un lien de suivi pour chacune.
- Sur le bot propre d'une boutique, un client sans commande voit toujours l'accueil de la boutique.

## Tests
- `tests/e2e/e2e-client-facile-v213.js` (9 contrôles navigateur).
- `tests/test-bot-vitrine-v211.mjs` complété (liaison, refus, Mes commandes).
- `tests/test-bot-suivi-v188.mjs`, `tests/e2e/e2e-telegram-id-v210.js` et `tests/test-shopvitrine-routage-v211.mjs` adaptés.
- Version de cache : `?v=209` / `stv-209`.
