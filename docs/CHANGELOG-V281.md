# V281 — Alerte sur le téléphone de l'administrateur à chaque inscription

- Administration → bloc « 🔔 Être prévenu des inscriptions » : « Activer » sur ce téléphone, puis « Envoyer un essai ».
- À chaque inscription d'un commerçant : notification « 🆕 Nouvelle inscription — nom · offre · à encaisser · e-mail » ;
  la toucher ouvre l'administration (bloc « 📥 À encaisser »).
- Sur iPhone : ajouter d'abord la page d'administration à l'écran d'accueil (la page le permet désormais), puis l'ouvrir depuis l'icône.
- Sécurité : seul un administrateur (ADMIN_USER_IDS) peut abonner un téléphone ; l'événement exige le secret interne
  déjà utilisé pour les commandes ; jamais bloquant pour l'inscription. Aucun nouveau secret.

Serveur : migration `corner69_v281_alerte_inscription` (table platform_admin_push + déclencheur sur platform_subscriptions),
push-api (actions abonner-admin, tester-admin, événement inscription).
Tests : `tests/test-alerte-inscription-v281.mjs` (10, vrai code serveur), `tests/e2e/e2e-alerte-inscription-v281.js` (7).
Mise en ligne : migration appliquée (testée d'abord dans une transaction annulée) ; push-api v8 vérifiée identique au dépôt ; appels sans session ou sans secret refusés (401), clé des notifications existante inchangée.
Non vérifié sur un vrai téléphone.
