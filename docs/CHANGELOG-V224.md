# V224 — Accès assistance (sans identifiants)

Le commerçant peut autoriser l'équipe ShopTavitrine à intervenir sur sa boutique, sans jamais donner son mot de passe.

- **Gestion → Réglages → Ma boutique → « Assistance ShopTavitrine »** : boutons « Autoriser 24 h / 7 jours / 30 jours », « Arrêter l'accès maintenant », et liste des dernières interventions (journal).
- **Admin** : chaque fiche boutique indique si l'assistance est autorisée et jusqu'à quand, avec le lien « 🛟 Ouvrir sa gestion ». L'administrateur se connecte avec son propre compte.
- **Serveur** (tenant-business-api, tenant-media-api, tenant-courier-api) : un compte administrateur (ADMIN_USER_IDS) n'a accès à une boutique que si le commerçant l'a autorisé et que la date de fin n'est pas passée (31 jours maximum). Chaque modification est inscrite au journal.
- **Réservé au commerçant**, même en assistance : liaison Telegram, notifications de ce téléphone, abonnement et gestion des autorisations.
- Bandeau « Mode assistance ShopTavitrine » visible pendant l'intervention.
- CGU : la maintenance de l'offre Complète passe par cette autorisation limitée dans le temps et révocable.
- Base : tables `platform_support_access` et `platform_support_journal` (RLS, aucun accès public), fonction `platform_assistance_fin_v224`.

Tests : `tests/test-assistance-v224.mjs` (11 contrôles, code serveur réel), `tests/e2e/e2e-assistance-v224.js` (6 contrôles navigateur).
NON VÉRIFIÉ : intervention réelle d'un administrateur sur une vraie boutique depuis un téléphone.
