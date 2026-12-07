# CORNER69 — V19

## Finition du centre de démonstration et préparation serveur

- Refonte de `docs/lancer.html` en portail mobile-first : quatre espaces clairement identifiés, parcours de démonstration conseillé, codes de démonstration affichés et statut local explicite.
- Avertissement de sécurité renforcé : données fictives uniquement, aucun paiement réel, aucune notification externe, aucune création de compte serveur.
- Ajout de `docs/GUIDE-DEMO.md` avec les étapes de recette avant présentation et les limites du stockage local.
- Ajout de `docs/PREPARATION-SERVEUR.md` : variables attendues, séparation des secrets, ordre de branchement, exigences RLS/multiboutique et tests préalables.
- Conservation de `URL_BASE` et `CLE_PUBLIQUE` vides : aucune connexion serveur n'est activée.
- Aucun changement aux données de catalogue, commandes, clients ou paramètres métier.

## Contrôles

- Tests locaux V15 à V18 conservés.
- Contrôles supplémentaires sur les liens du hub, les documents de préparation, le mode démo par défaut et l'absence de secrets côté client.
- Vérification statique uniquement : une recette visuelle sur iPhone/Safari reste nécessaire avant de déclarer la présentation validée.
