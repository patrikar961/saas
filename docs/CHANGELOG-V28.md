# CORNER69 — V28

Date : 7 décembre 2026  
Base : archive V27 inspectée et sauvegardée avant modification

## Objectif

Faire évoluer l’aperçu unique de template vers une prévisualisation de cinq pages, alimentée par les données catalogue disponibles, sans déclencher d’action commerciale.

## Modifications

- `docs/reglages.js` : navigation par onglets entre Accueil, Catalogue, Fiche produit, Panier et Commande.
- `docs/reglages.js` : rendu distinct de chaque page ; les données produits, médias et prix sont lues pour l’aperçu, sans écriture sur le catalogue.
- `docs/reglages.js` : panier et commande explicitement fictifs ; champs de démonstration en lecture seule ; aucune soumission, aucun paiement et aucune création de commande.
- `docs/gestion.css` : styles des onglets, des pages produit, du panier et du parcours de commande, avec adaptations mobiles.
- `docs/reglages.html` : renouvellement des versions de cache des ressources concernées.
- `tests-local.py` : contrôles structurels V28 ajoutés ; assertions de cache V27 actualisées.

## Préservation et limites

- Les cinq vues sont des aperçus locaux, pas cinq pages commerciales déployées.
- Le panier présenté est un exemple visuel et ne lit ni ne modifie le panier réel.
- La commande est une maquette non soumissible ; aucun paiement ni enregistrement n’est possible depuis cet aperçu.
- Les options et variantes présentées sont indicatives ; aucun workflow métier dynamique n’est créé par cette version.
- L’attribution persistante par boutique, la publication contrôlée et le retour arrière multi-pages restent à réaliser.
- Le serveur reste déconnecté.

## Tests exécutés

- `node --check docs/reglages.js` : PASS.
- `node --check docs/storefront-templates.js` : PASS.
- `node tests-templates-v27.js` : PASS.
- `python tests-local.py` : PASS après mise à jour des assertions de cache et ajout des contrôles V28.

Non exécutés : test navigateur interactif, test visuel réel, test iPhone/Safari, tests serveur/Supabase et tests de sécurité multiboutique.
