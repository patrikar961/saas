# CHANGELOG V177 — présentation, réglages en familles, option « Pro », abonnements dans l'administration

## Page de présentation (`lancer.html`)
- « La boutique SaaS » devient « Mon abonnement » : mensuel 29,90 €, annuel 280 € (22 % d'économie), une seule liste « Inclus ».
- L'offre clé en main devient un encadré avec contact par e-mail.
- Un seul parcours de démonstration : bouton « Créer ma boutique de démonstration » et 4 étapes numérotées. Le guide en double et le bouton « Voir un exemple » sont retirés.
- Textes et boutons plus grands et centrés ; deux colonnes sur ordinateur.

## Espace commerçant
- Les réglages sont rangés en 4 familles repliables : Ma boutique, Ventes et livraison, Clients, Alertes et suivi. L'enregistrement lit toujours toutes les familles, ouvertes ou non.
- **Option** « Pro » (Réglages → Apparence → Présentation du tableau de bord) : menu latéral sur ordinateur, onglets défilants sur téléphone, cartes nettes, une famille de réglages s'ouvre comme une page. Nouvelles couleurs « Clair net » et « Sombre net ». Rien ne change pour qui ne la choisit pas.

## Console d'administration
- Chaque boutique affiche son abonnement : accès libre (boutiques créées par l'administrateur), essai jusqu'au…, essai terminé (vitrine fermée), payé avec échéance, paiement en retard, arrêté.
- « Prolonger l'essai » (7, 14 ou 30 jours) pour une boutique en essai ou arrêtée. Une boutique terminée ou arrêtée rouvre tout de suite. Refusé pour une boutique en accès libre (pour ne jamais lui créer d'abonnement par erreur) et pour un abonnement payé.
- Migration `20261211_corner69_v177_admin_abonnements.sql` (`platform_trial_extend_v177`, réservée au serveur) : 7 scénarios testés en transaction annulée, puis appliquée.
- Nouvelle fonction `admin-abonnements` v1 (déployée), réservée aux comptes administrateurs (`ADMIN_USER_IDS`). Elle n'expose jamais l'identifiant Stripe.
- L'autorisation du bot Telegram partagé par boutique existait déjà dans la fiche de chaque boutique (case « bot partagé »).

## Tests
- `tests/test-admin-abonnements-v177.mjs` (4) et `tests/e2e/e2e-admin-abonnements-v177.js` (3).
- `e2e-settings-v113.js` ouvre d'abord la famille « Ma boutique » avant la rubrique Apparence (nouvelle navigation, contrôles inchangés).
- `tests-v40-launch.js` et `tests-v41-integrity.py` attendent « Mon abonnement » au lieu de « La boutique SaaS » (renommage demandé).
- Cache `?v=177`.

## NON VÉRIFIÉ
- Pas essayé sur la vraie console d'administration (compte administrateur) ni sur `gazier`.

# V178 — finitions (même livraison)
- **Espace commerçant sur téléphone** : moins de cadres imbriqués et plus de largeur utile. Le style « Rail d'icônes » n'affiche plus que les icônes sur téléphone (les libellés restent lus par les lecteurs d'écran).
- **Questions fréquentes** sur la page de présentation (9 questions : essai, fin d'essai, résiliation, commission, technique, notifications, livraison et rendez-vous, obligations légales, nom de domaine).
- **Information cookies** (`info-cookies.js`) en haut de la vitrine, de la page de présentation et de l'inscription : aucun cookie publicitaire ni de suivi, lien « En savoir plus » et croix pour fermer (mémorisé). Comme le site ne stocke que le nécessaire, aucun consentement n'est demandé.
- Nouvelle page **`confidentialite.html`** pour ShopTavitrine (données des commerçants, Stripe, stockage, services tiers, droits). Liens depuis le pied de la page de présentation et l'inscription.
- Cache `?v=178`.
