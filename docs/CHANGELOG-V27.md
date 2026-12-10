# CORNER69 — V27

Date : 7 décembre 2026
Base : archive V26 validée

## Objectif de cette livraison

Renforcer le moteur de templates sans toucher aux données métier. Cette version ajoute un historique local de sélection et un retour au modèle précédent dans la démo.

## Modifications

- `docs/storefront-templates.js` : ajout d’un historique local borné aux 20 derniers changements, avec validation des entrées, enregistrement vérifié et fonction de retour arrière.
- `docs/reglages.js` : enregistrement de chaque changement de modèle, commande de retour au précédent et messages explicites. Le commerçant doit toujours enregistrer les réglages pour conserver le choix actif.
- `docs/gestion.css` : présentation responsive des commandes d’historique.
- `tests-templates-v27.js` : tests unitaires isolés du moteur de templates avec stockage local simulé.

## Sécurité et limites

- L’historique est local à cet appareil et ne constitue pas un historique serveur ou multiboutique.
- Le retour arrière est désactivé en mode connecté, car aucune persistance serveur de l’historique n’est implémentée.
- Aucun produit, variante, prix, stock, média, commande, client ou historique commercial n’est modifié par ces fonctions.
- La connexion serveur reste désactivée.

## Tests

- `node --check docs/storefront-templates.js` : PASS.
- `node --check docs/reglages.js` : PASS.
- `node tests-templates-v27.js` : PASS (registre 50/10/5, historique, limite 20, retour arrière, rejet incohérent, absence d’écriture sur le catalogue, cycle modèle personnalisé).
- `python tests-local.py` : PASS (suite existante et contrôles V27).

Non exécutés : test navigateur interactif, test iPhone/Safari, tests serveur/Supabase et vérification visuelle multi-écrans.
