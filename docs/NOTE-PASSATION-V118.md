# NOTE DE PASSATION V118 (remplace NOTE-PASSATION-V117.md)
État : V118 = V117 + checkout central ouvert (retrait/livraison, espèces) + production passée de V48 à V108/V118.

## Décision à retenir
Le propriétaire a explicitement choisi « appliquer directement en production » (pas de pré-production disponible : projet unique, sans branches). Les migrations sont additives et idempotentes. Aucune recette HTTP réelle n'a été faite : voir RAPPORT-TESTS-V118.md.

## À faire en premier (prochaine session)
1. Vérifier à la main : secrets `ADMIN_ORIGIN` (adresse exacte du site, sans `/`) et `COURIER_SECRET_PEPPER` (≥ 32 caractères). Les 4 fonctions répondent 503 sinon.
2. Activer la boutique de test (`gazier` est `brouillon` / `migration_pending`) par la procédure d'administration existante, ajouter 2 produits, un stock suivi (`{"quantite":2}`), des réglages livraison, puis passer une vraie commande depuis `index.html?boutique=gazier`, la suivre, l'annuler (le stock doit revenir) et exécuter la recette concurrente sur le dernier article.
3. Activer « Leaked password protection » (Supabase > Authentication).
4. Si utile : jetons `TELEGRAM_TOKEN`, `TELEGRAM_CHAT`, puis déployer `notify` (les notifications après commit ne sont pas branchées en central).

## Limites connues en central
Envoi de colis et paiements déclaratifs fermés (`declarerPaiement` non relié) ; parrainage, avis, promotions non portés ; suivi accessible seulement depuis l'appareil qui a passé la commande (jeton local) ; livreur central et thème public de boutique non appliqués ; la position reste lisible jusqu'à 120 s après expiration de session.

## Contraintes qui restent
Ne pas retirer de contrôle de sécurité pour faire passer un test ; ne pas annoncer de recette non exécutée ; livrer GITHUB (sans .md), DOCUMENTATION et COMPLET séparément.
