# CHANGELOG V120 — thème central publié, envoi de colis et paiements déclaratifs en central

## 1. Thème, présentation et design en central (chantier « public shop theme »)
- La présentation du catalogue enregistrée au premier niveau par le tableau de bord central est maintenant lue par la vitrine (`tenant-central-storefront.js` l'aligne sur `infos.catalogue_layout`).
- Bug corrigé, aussi en local : `Corner69Templates.apply` remettait la présentation du secteur à chaque rendu de la boutique, écrasant le choix du commerçant quand aucun modèle n'était choisi (`app.js`).
- En central, le serveur fait foi : une palette ou un design locaux périmés du visiteur ne l'emportent plus, et un design supprimé par le commerçant disparaît du cache du visiteur.

## 2. Envoi de colis et paiements déclaratifs (crypto, PCS, virement) en central
- Migration `20261210_corner69_v120_envoi_paiements_declaratifs.sql` (appliquée en production) :
  - `tenant_storefront_order_create_v118` (même signature) accepte `envoi` avec crypto / pcs / virement ; espèces uniquement pour retrait et livraison.
  - `tenant_storefront_declare_payment_v120` : déclaration authentifiée par jeton, validations hash / codes / référence.
  - `tenant_business_order_set_payment_v120` : le commerçant confirme ou annule la réception (impossible d'annuler après expédition).
  - `tenant_business_order_pcs_codes_v120` : codes PCS lus sur demande uniquement.
  - Garde-fou (trigger) : un envoi ne passe ni « expédiée » ni « livrée » sans paiement reçu.
- `tenant-storefront-api` (v2) : action `declare-payment`, `modes_publics.envoi` ouvert seulement si demandé ET frais configurés, coordonnées de règlement publiées (`crypto_adresse`, `crypto_reseau`, `iban`, `titulaire`), codes PCS jamais renvoyés.
- `tenant-business-api` (v16) : actions `orders/set-payment` et `orders/pcs-codes`, codes PCS retirés de la liste des commandes, message clair si l'expédition est refusée faute de paiement.
- Front : `declarerPaiement` branché ; tableau de bord central : coordonnées de règlement, état du paiement par commande, bouton « Confirmer la réception du paiement », affichage des codes PCS sur demande.
- Cache `?v=120`.

## Tests
`tests/test-v120-envoi-paiements.py` (11), `tests/e2e/e2e-central-theme-v120.js` (5), `tests/e2e/e2e-central-envoi-v120.js` (9). Recette SQL en transaction annulée sur la production : envoi + crypto accepté (total 25,00 pour 2×10 + 5 de port), espèces refusées en envoi, crypto refusé en retrait, expédition bloquée sans paiement puis après simple déclaration, débloquée après confirmation, annulation refusée après expédition. La production a été revérifiée vide (0 commande, 0 produit, 0 réglage).

## Limites connues
- Aucun appel HTTP réel aux fonctions déployées n'a pu être fait depuis l'environnement de travail (pas de réseau).
- Le tableau de bord central ne propose pas encore le studio de modèles : le design par modèle ne se publie que depuis la page Réglages historique.
- Les frais d'envoi réutilisent ceux de la livraison (`livraison.frais`, `gratuiteAPartirDe`).
