# CORNER69 — V29

Date : 7 décembre 2026  
Base : archive V28 inspectée, sauvegardée et extraite en copie de travail.

## Objectif

Ajouter un studio de personnalisation visuelle au moteur de templates existant, sans reconstruire la galerie ni modifier les données commerciales.

## Modifications

- `docs/template-design.js` : nouveau module isolé de validation, chargement, sauvegarde vérifiée et réinitialisation des réglages visuels par identifiant de template.
- `docs/reglages.js` : studio intégré à l'aperçu existant ; contrôles de couleurs, typographies, tailles, boutons, blocs, colonnes et position/visibilité du parcours métier ; aperçu ordinateur, tablette et mobile ; confirmation explicite avant application d'un modèle.
- `docs/gestion.css` : présentation du studio et application en direct des variables visuelles dans l'aperçu.
- `docs/reglages.html` : chargement du nouveau module et renouvellement des versions de cache V29.
- `tests-template-design-v29.js` : tests de validation, persistance indépendante par template, réinitialisation et préservation de jeux de données commerciaux de test.
- `tests-local.py` : contrôles structurels V29 ajoutés et versions de cache actualisées.

## Préservation et limites

- Les personnalisations sont enregistrées dans des clés locales `corner69.template.design.v1.<template_id>` ; elles ne sont pas synchronisées au serveur.
- Les clés du catalogue, des commandes, des clients, des prix, des stocks et des médias commerciaux ne sont pas utilisées par le module de design.
- Les changements de visibilité et d'ordre portent sur le rendu de l'aperçu ; le contenu source n'est pas supprimé.
- Les vues panier et commande restent fictives ; aucun paiement ni aucune commande réelle n'est activé.
- Le studio V29 n'est pas une validation de compatibilité iPhone/Safari ni une publication serveur.
- Le chapitre A reste ouvert ; les chapitres B et C restent ouverts.

## Tests exécutés

- `node --check docs/reglages.js` : PASS.
- `node --check docs/template-design.js` : PASS.
- `node tests-templates-v27.js` : PASS.
- `node tests-template-design-v29.js` : PASS.
- `python tests-local.py` : PASS.

Non exécutés : recette interactive complète dans navigateur, test iPhone/Safari réel, test Android réel, test de performance, tests serveur/Supabase, RLS et sécurité Telegram. Une tentative de lancement Chromium headless n'a pas produit de DOM exploitable dans l'environnement ; aucun résultat navigateur n'est revendiqué.
