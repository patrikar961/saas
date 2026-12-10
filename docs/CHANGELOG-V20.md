# CORNER69 — V20

## Repère de démonstration sur tous les espaces

- Ajout d'un bandeau discret et accessible dans la boutique client, l'espace commerçant, l'espace livreur et les réglages.
- Mention explicite que les essais restent sur l'appareil courant en mode local.
- Lien permanent de retour vers le centre de démonstration.
- Le bandeau n'est pas injecté si `CORNER69_EN_LIGNE` est vrai ; il ne prétend donc pas qu'un espace connecté est local.
- Styles adaptés aux petits écrans et aux zones de sécurité iOS.
- Aucun effacement, déplacement ou changement des données métier.
- Cache-busting des scripts de templates et des applications concernés pour limiter le chargement d'anciennes versions après publication.

## Contrôles

- Tests statiques V15 à V19 conservés.
- Nouveau contrôle sur la présence du repère dans les quatre espaces, son accessibilité, son comportement en mode connecté et l'absence de toute opération sur le stockage local.
- Vérification syntaxique JavaScript réalisée.
- Le test visuel réel sur iPhone/Safari reste à faire sur un hébergement HTTPS de prévisualisation.
