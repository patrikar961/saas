# V242 — adaptation Streetwear c69-51 vers la référence Jeu

## Périmètre
- Modèle visé : `c69-51` uniquement.
- Référence visuelle : dépôt `patrikar961/Jeu`.
- Aucun changement au moteur JavaScript, aux données produit, au panier, aux commandes, au paiement, à la livraison, au suivi, aux avis ou à l'administration.

## Changements réalisés
- Nouvelle feuille `vitrine-mode-v242.css`.
- Le chargement de la feuille V241 est remplacé par V242 dans `docs/index.html`.
- Renforcement de la typographie Anton / Inter, du hero éditorial, de la navigation sombre, des filtres arrondis et de la grille catalogue à deux colonnes sur mobile.
- Retour des visuels catalogue au format carré de la référence Jeu, avec image entière (`object-fit: contain`).
- Grille à trois colonnes sur tablette et quatre sur grand écran.
- Tous les sélecteurs sont limités à `data-template-id="c69-51"`.

## Contrôles et limites
- Vérification statique des fichiers modifiés et des sélecteurs CSS.
- Le moteur JavaScript et les composants fonctionnels ne sont pas modifiés.
- Aucun test navigateur réel, test mobile automatisé, test de panier/commande/paiement ni test d'isolation multi-boutiques n'a été exécuté dans cette livraison.
- Le rendu ne doit donc pas être considéré comme validé avant contrôle visuel sur la boutique et tests fonctionnels.

## Livraison
Branche : `stv/v242-jeu-faithful-c69-51`
