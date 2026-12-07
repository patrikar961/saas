# CORNER69 — V21

## Fiabilité du parcours de commande en démo locale

- La fonction d'écriture locale renvoie désormais un résultat vérifiable au lieu de masquer systématiquement les erreurs de stockage.
- La création d'une commande contrôle le succès de l'écriture et relit la commande enregistrée avant de poursuivre.
- En cas d'échec, la boutique affiche une erreur explicite et réactive le bouton de confirmation.
- Le panier n'est pas vidé lorsqu'une commande locale n'a pas pu être enregistrée.
- Le fonctionnement serveur reste inchangé et désactivé dans la configuration de démonstration.

## Contrôles

- Tests de régression V15 à V20 conservés.
- Tests statiques V21 ajoutés pour l'écriture, la relecture et la gestion d'erreur.
- Syntaxe JavaScript vérifiée.
- Pas de test réel Safari/iPhone ni de test multi-appareils certifié dans cet environnement.
