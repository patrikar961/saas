# V186 — Notifications sur le téléphone, même application fermée (étape 2)

## Pour le client
- Dans le suivi d'une commande en cours (boutique en ligne) : bouton discret « 🔔 Me prévenir sur ce téléphone ».
- Le téléphone reçoit ensuite une notification à chaque étape (confirmée, prête, en route, livrée…), avec les mêmes textes que Telegram, adaptés au retrait ou à l'envoi par colis. Toucher la notification rouvre le suivi de la commande.
- L'abonnement est lié à la commande : le serveur vérifie la référence ET le jeton de suivi gardé sur l'appareil. Il est retiré automatiquement quand la commande est livrée ou annulée. 5 appareils au plus par commande.
- iPhone : consigne claire (ajouter d'abord la boutique à l'écran d'accueil) ; notifications bloquées : explication.

## Pour le commerçant
- Réglages → « Alertes et suivi » → « Notifications sur ce téléphone » : « 🔔 Recevoir les commandes sur ce téléphone » / « Arrêter sur ce téléphone ».
- Chaque nouvelle commande arrive en notification (nom du client, montant, référence) ; la toucher ouvre la gestion. À activer sur chaque appareil qui doit sonner (20 au plus). Fonctionne en plus de Telegram.
- Démonstration : message clair, aucun envoi réel.

## Serveur
- Nouvelle fonction `push-api` (sans bibliothèque externe) : chiffrement des messages RFC 8291 et signature VAPID RFC 8292, vérifiés par une implémentation Python indépendante (`tests/notif/test-webpush-v186.mjs`).
- La paire de clés du serveur est créée automatiquement au premier usage ; la clé privée est stockée chiffrée. Aucun réglage à faire.
- Base (migration `20261214_corner69_v186_notifications_push.sql`, appliquée) : tables protégées (RLS, aucun accès visiteur), déclencheur sur les commandes qui n'appelle le serveur que s'il existe un abonné et ne peut jamais bloquer une commande.
- Abonnements expirés (404/410) supprimés, abandon après 10 échecs.

## Vérifié / non vérifié
- Vérifié en production : création de la clé, refus d'une autre origine, refus d'un faux secret interne, refus d'un faux suivi, envoi compté et abonnement expiré supprimé (adresses de test).
- NON VÉRIFIÉ : la réception réelle sur un téléphone (Android, iPhone) — à essayer sur la boutique de test.
- Cache des fichiers : `?v=186` ; service worker `stv-186`.
