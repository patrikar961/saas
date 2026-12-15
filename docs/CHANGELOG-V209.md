# V209 — Telegram : « Voir et traiter » répond, tableau de bord en mini app

- Cause : le bot des alertes commerçants est le même que le bot de présentation ShopTavitrine. Telegram n'envoie les messages d'un bot qu'à une seule adresse (`shopvitrine-bot`), qui ignorait les boutons de gestion : « Voir et traiter » ne faisait rien.
- `shopvitrine-bot` transmet désormais à `telegram-link` (gestion des commandes), signé avec la même empreinte : les boutons de gestion (`o:`, `s:`, `x:`, `b:`, filtres `f:`, `h`, `l`, `j`, `r`), le code de liaison `/start CODE` et les messages d'un commerçant déjà lié. Seulement si les deux bots ont le même jeton ; la présentation et le captcha ne changent pas.
- `telegram-link` ne reprend plus l'adresse du bot quand il est partagé avec la présentation (sinon la présentation cesserait de répondre).
- « 🖥️ Ouvrir mon tableau de bord » s'ouvre en **mini app Telegram** (bouton `web_app`) en conversation privée ; lien classique dans un groupe (Telegram y refuse ce bouton). Si Telegram refuse le bouton, l'alerte part quand même sans bouton.
- Déployé : `telegram-link` (v26), `shopvitrine-bot` (v9), `tenant-storefront-api` (v41). Copies identiques de `notify.ts` dans `tenant-business-api` et `tenant-courier-api` (sans effet : elles n'envoient pas ce bouton).
- Vérifié en ligne : catalogue 200, appels sans clé refusés (401) sur les deux bots. NON VÉRIFIÉ : appui réel sur les boutons depuis Telegram.
