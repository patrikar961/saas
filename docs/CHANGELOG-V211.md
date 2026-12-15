# V211 — Le bot Telegram de chaque boutique : vitrine, messages des clients, vérification d'identité

## Vitrine de la boutique dans le bot (bot partagé ou bot propre)
- Lien propre à chaque boutique : `t.me/<bot>?start=b_<boutique>` (Réglages → Messages du bot : copier, partager, essayer).
- Le client voit l'image d'accueil, le message d'accueil et le menu réglés par le commerçant :
  Voir la boutique (mini app), Suivre ma commande, Texte (horaires, zone, FAQ…), WhatsApp, Appeler. 6 boutons au plus.
- Aperçu en direct dans les réglages.

## Les commandes et les messages ne se croisent jamais
- Le bot retient la boutique active de chaque client (dernière boutique ouverte ou qui lui a écrit).
- Message libre du client → transmis à CETTE boutique seulement ; le commerçant répond en citant le message, la réponse repart au bon client.
- Sur le bot partagé, chaque message de suivi commence par le nom de la boutique ; « 🔁 Mes boutiques » pour changer.
- Un commerçant ne peut répondre qu'aux messages de SA boutique ; un bot propre ne sert que sa boutique.
- Relais désactivable par le commerçant. « /start » seul ramène à la présentation ShopTavitrine.

## Vérification d'identité guidée dans le bot (première commande seulement)
- Nouveau canal « Votre bot Telegram » dans Vérification des nouveaux clients.
- Le client touche « Vérifier dans le bot » : vidéo (visage, phrase + date et heure), puis photo de la pièce d'identité.
- Le commerçant reçoit les deux dans Telegram avec « ✅ Identité vérifiée » / « ❌ Refuser » ; le client est prévenu.
- Rien n'est conservé par la plateforme (copie directe dans Telegram). « Annuler » ou « /start » font toujours sortir.

## Base
- Tables `platform_bot_sessions`, `platform_bot_clients`, `platform_bot_relais` (RLS, accès serveur uniquement).

## Tests
- `tests/test-bot-vitrine-v211.mjs` (35), `tests/test-shopvitrine-routage-v211.mjs` (12), `tests/e2e/e2e-bot-vitrine-v211.js` (15).

## NON VÉRIFIÉ en réel
- Envoi de photo/vidéo et boutons dans un vrai Telegram, bouton « Vérifier dans le bot » sur un vrai téléphone.
