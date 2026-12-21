# V282 — Surveillance du site

- Toutes les 15 minutes, 9 vérifications : page d'accueil, espace commerçant, base de données, vitrines (vrai catalogue
  d'une boutique ouverte), adresses des boutiques, gestion des commandes, page livreur, notifications, inscriptions.
- Une panne ne déclenche une alerte qu'à la 2e vérification ratée d'affilée (pas de fausse alerte pour une coupure de
  quelques secondes). Alerte « ⚠️ Problème sur ShopTavitrine — service : raison » sur les téléphones où « Être prévenu »
  est activé (V281), une seule fois par panne ; puis « ✅ ShopTavitrine refonctionne ».
- Administration → bloc « 🩺 État du site » : dernière vérification service par service, résumé des 24 dernières heures,
  bouton « Vérifier maintenant ». Journal gardé 14 jours.
- Sécurité : la vérification automatique est lancée avec un secret propre à la surveillance (créé dans la base, jamais affiché) ;
  l'état et « Vérifier maintenant » sont réservés à l'administrateur. Aucun nouveau secret à saisir.

Serveur (en ligne) : migration `corner69_v282_surveillance` (testée dans une transaction annulée puis appliquée, tâche
`shoptavitrine-surveillance` toutes les 15 min) ; nouvelle fonction `surveillance` v1 ; `push-api` v9 (type « alerte »).
Versions en ligne vérifiées identiques au dépôt. Première vérification réelle : 9 services sur 9 OK (73 à 1 503 ms).
Appel sans autorisation → 401.
Tests : `tests/test-surveillance-v282.mjs` (12), `tests/e2e/e2e-surveillance-v282.js` (6), `test-alerte-inscription-v281.mjs` (+1).
Non vérifié : une vraie panne (on ne casse pas le site pour essayer) et la réception de l'alerte sur un vrai téléphone.
