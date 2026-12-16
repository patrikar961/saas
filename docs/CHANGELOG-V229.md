# V229 — Règlement à la main tant que le paiement en ligne n'est pas ouvert

- **Inscription** : sans paiement en ligne, plus de bouton « Payer » qui mène à une erreur. La page dit : « écrivez-nous à contact@shoptavitrine.fr en indiquant l'adresse de votre boutique, nous vous répondons sous 24 h pour convenir du règlement ; votre vitrine s'ouvre dès réception ». Le commerçant peut déjà préparer ses produits.
- **Espace commerçant** : même consigne quand la boutique est fermée. Une boutique ouverte à la main affiche « Formule Complète ouverte jusqu'au … » et comment prolonger (mensualité de 50 €).
- **Admin** : bloc « 📥 À encaisser » en tête de liste (commerçants inscrits qui n'ont pas encore réglé, avec leur e-mail). L'ouverture va désormais jusqu'à 60 ou 90 jours ; chaque ajout s'ajoute à la date déjà prévue.
- **CGU** : règlement direct possible tant que le paiement en ligne n'est pas ouvert, sans renouvellement automatique.
- **Bascule vers Stripe automatique** : dès que STRIPE_SECRET_KEY est saisie, le bouton « Payer » revient partout tout seul (aucune mise à jour à faire).

Tests : `tests/e2e/e2e-paiement-main-v229.js` (6) ; `e2e-abonnements-v176.js` ajusté (un appel « etat » part maintenant avant le paiement).
NON VÉRIFIÉ : une vraie inscription sur un téléphone.
Pas encore fait : prévenir automatiquement l'administrateur d'une nouvelle inscription (il faut regarder « À encaisser » dans l'admin).
