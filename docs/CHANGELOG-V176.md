# CHANGELOG V176 — inscription autonome et abonnements (Stripe)

## Pour le commerçant
- **Nouvelle page `inscription.html`** : nom de la boutique, adresse (déduite du nom, disponibilité vérifiée en direct), activité, e-mail, mot de passe et acceptation des conditions d'utilisation. Le commerçant confirme son e-mail ; au retour sur la page, sa boutique est créée avec **14 jours d'essai gratuit**, sans carte bancaire, et il arrive connecté dans son espace commerçant.
- **Conditions d'utilisation de ShopTavitrine** (commerçants) affichées sur la page : essai, prix, renouvellement, résiliation, fermeture sans abonnement, obligations, rôle de sous-traitant pour les données des clients, responsabilité, droit français, coordonnées.
- **Tableau de bord → « Mon abonnement »** :
  - pendant l'essai : jours restants, puis « S'abonner — 29,90 € / mois » ou « 280 € / an ». Pendant l'essai, le premier prélèvement n'a lieu qu'à la fin de l'essai ;
  - abonnement actif : formule et prochaine échéance, puis « Gérer mon abonnement » (carte, factures, résiliation) ;
  - paiement échoué : « Mettre à jour mon paiement » ;
  - vitrine fermée : message et boutons pour la rouvrir.
- **Fin d'essai sans abonnement, ou abonnement arrêté** : la vitrine affiche « Boutique momentanément fermée » ; plus de catalogue, de panier, de commande ni de réservation. Le suivi des commandes déjà passées reste possible. Les données sont conservées, et la vitrine rouvre dès le paiement.
- **Page de présentation (`lancer.html`)** : bouton « Créer ma vraie boutique — 14 jours gratuits » ; la démo locale reste disponible.
- Les boutiques créées avant V176 par l'administrateur (dont `gazier`) n'ont pas d'abonnement : elles restent ouvertes, rien ne change pour elles.

## Serveur
- Migration `20261211_corner69_v176_abonnements.sql` :
  - table `platform_subscriptions` (RLS, aucun accès navigateur) ;
  - `platform_boutique_ouverte_v176` ;
  - `platform_signup_v176` (création atomique boutique + propriétaire + essai + réglages de départ ; un compte = une boutique ; adresses réservées) ;
  - `platform_subscription_sync_v176` (statuts Stripe ; un événement en retard ou l'arrêt d'un ancien abonnement n'écrase pas l'état récent).
  - 18 scénarios testés en transaction annulée.
- Nouvelles fonctions :
  - `platform-signup` (disponibilité, création ; e-mail confirmé obligatoire) ;
  - `platform-billing` (état, paiement, espace client ; boutique retrouvée par le compte connecté) ;
  - `stripe-webhook` (signature vérifiée, 5 minutes de tolérance).
- `tenant-storefront-api` : refus `store_closed` pour le catalogue, les commandes, les réservations et l'aperçu de parrainage quand la boutique est fermée.
- Démo : abonnement simulé (essai de 14 jours, aucun paiement).

## À faire par le propriétaire (les secrets ne passent jamais par Claude)
1. Créer le compte Stripe et activer le paiement par carte.
2. Dans Supabase → Edge Functions → Secrets, saisir `STRIPE_SECRET_KEY` (clé secrète Stripe, commence par `sk_`).
3. Dans Stripe → Développeurs → Webhooks, ajouter l'adresse de la fonction `stripe-webhook` avec les événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` et `customer.subscription.deleted`, puis saisir sa clé de signature dans `STRIPE_WEBHOOK_SECRET` (commence par `whsec_`).
4. Dans Stripe → Paramètres → Portail client, enregistrer une configuration (nécessaire pour « Gérer mon abonnement »).
5. Dans Supabase → Authentication → URL Configuration, autoriser l'adresse `https://patrikar961.github.io/saas/inscription.html` comme adresse de retour.

Tant que `STRIPE_SECRET_KEY` n'est pas saisie, l'espace commerçant indique que le paiement en ligne ouvre bientôt et la vitrine reste ouverte jusqu'à la fin de l'essai.

## Tests
- `tests/test-abonnements-v176.mjs` (16) : vrai code des 4 fonctions, Stripe simulé.
- `tests/e2e/e2e-abonnements-v176.js` (10) : inscription complète, vitrine fermée, bloc abonnement.

## NON VÉRIFIÉ
- Aucun vrai paiement Stripe n'a été fait (pas de clé). Le parcours réel inscription → e-mail → boutique n'a pas été fait sur le vrai serveur.
- Les conditions d'utilisation et les prix TTC n'ont pas été relus juridiquement ou fiscalement ; la TVA n'est pas gérée par Stripe (Stripe Tax non configuré).
