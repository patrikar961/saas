# CORNER69 — V18

## Gestionnaire local de modèles personnalisés

- Ajout d'un gestionnaire dans Réglages pour créer un modèle personnalisé à partir d'une architecture métier et d'une famille visuelle.
- Modification du nom, de la description, de l'architecture et du style ; duplication, publication/retrait de la galerie et archivage.
- Les modèles personnalisés sont conservés dans le stockage local du navigateur, indépendamment du catalogue, des commandes et des clients.
- Les modèles en brouillon ou archivés ne sont pas proposés dans la galerie de choix du commerçant.
- En mode connecté, l'application d'un modèle personnalisé local est bloquée : la bibliothèque n'est pas encore synchronisée côté serveur et ne doit pas produire un identifiant de modèle indisponible sur les autres appareils.
- Cette brique n'est pas une console administrateur multiboutique sécurisée : les rôles, autorisations, attribution à un commerçant, publication globale, historique serveur et rollback restent à développer avec le backend.

## Tests V18

- Syntaxe JavaScript des modules modifiés contrôlée avec Node.js.
- Tests locaux V15 à V17 conservés et complétés par les contrôles du gestionnaire V18.
- Aucune migration SQL et aucune réécriture de données produits/commandes.
