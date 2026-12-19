# V241 — Finition du modèle Streetwear (c69-51)

## Périmètre
Correctif isolé au modèle de boutique identifié par `data-template-id="c69-51"`. Les données produits, le moteur de templates, les commandes, le panier, les paiements et les autres modèles ne sont pas modifiés.

## Constat sur la branche main
- Le modèle Streetwear c69-51 est déjà défini dans `docs/storefront-templates.js`.
- Son identité visuelle de base est déjà présente dans `docs/styles-signature.css`.
- `docs/index.html` référençait `vitrine-premium-v239.css?v=1`, fichier absent du dépôt (réponse GitHub 404).
- Les cartes catalogue utilisent les classes `.carte__media`, `.carte__corps`, `.carte__nom` et `.prix`.

## Correctif apporté
- Remplacement du lien CSS cassé par la feuille dédiée V241.
- Finition limitée à c69-51.
- Grille catalogue en 2 colonnes sur mobile, 3 sur tablette et 4 sur grand écran.
- Visuels produits affichés sans recadrage forcé (`object-fit: contain`).
- Ajustements de lisibilité et prévention des débordements sur petits écrans.

## Limites de validation
Les fichiers ont été relus à partir du dépôt GitHub et le correctif est isolé sur une branche dédiée. Aucun test navigateur réel, test de commande, paiement ou recette multi-boutiques n'a été exécuté dans cette opération. Ne pas fusionner ni publier avant validation visuelle et fonctionnelle.
