# ShopTavitrine V192 — modèles Signature : un vrai style par activité

Avant, d'un modèle à l'autre, seuls le texte et les couleurs changeaient. Les modèles **Signature** changent tout : police, mise en page du catalogue, forme des cartes et des boutons, en-tête et couleurs.

| Modèle | Activité | Style |
|---|---|---|
| c69-51 Streetwear | Mode | Noir et jaune acide, titres massifs en Anton, grandes photos produit, prix en gros caractères (dans l'esprit de L'ACCESSIBLE 69) |
| c69-52 Comptoir | Café | Papier kraft, ardoise encadrée de bois, carte de comptoir avec photos rondes, police Bitter |
| c69-53 Atelier floral | Fleuriste | Tons poudrés, titres en italique (Lora), photos en arche, grille décalée |
| c69-54 Bistrot | Restaurant | Vert profond et or, cadre double, carte avec prix en pointillés (Cardo) |
| c69-56 Institut | Beauté et services | Ivoire épuré, typographie fine (Crimson), lignes aérées, filtres soulignés |
| c69-57 Marché | Épicerie | Bandeau vert, encart jaune, cartes à bord épais et ombre décalée, étiquettes de prix inclinées (Archivo Black) |

- Polices libres (licence OFL) hébergées sur le site (`docs/polices/`) : aucun appel à un service extérieur.
- Feuille `docs/styles-signature.css`. Les modèles classiques (c69-01 à c69-50) ne changent pas.
- Gestion : les modèles Signature apparaissent dans la galerie de chaque activité (« Signature · … »), avec leur miniature. La personnalisation des couleurs ne s'applique pas à eux (c'est indiqué).
- Administration : la galerie et la liste « Modèle attribué » comprennent les 6 modèles Signature (56 modèles).

## Boutiques d'exemple
- Les 6 boutiques d'exemple utilisent maintenant leur modèle Signature.
- Nouvelle boutique d'exemple **Avenue 69** (streetwear), avec les photos du dépôt Jeu : 6 produits, pointures, une pointure épuisée par modèle, un produit épuisé.
- Page de présentation : « Streetwear » en premier choix du bouton Exemples ; à l'inscription, l'activité Mode mène à Avenue 69.

## Serveur (déjà en ligne)
- Migration `20261214_corner69_v192_styles_signature.sql` : les modèles c69-51 à c69-60 sont acceptés (activité = numéro - 51), boutiques d'exemple basculées, Avenue 69 créée. Testée d'abord en transaction annulée : gazier non touchée, commande refusée sur Avenue 69.
- `admin-boutiques` v38 : la galerie accepte les modèles Signature.

## Tests
- `tests/e2e/e2e-styles-signature-v192.js` : police, fond et mise en page propres à chaque modèle, police chargée depuis le site, modèle classique inchangé.
- Tests V189 et V190 mis à jour (56 modèles, 7 boutiques d'exemple).

## NON VÉRIFIÉ
- Rendu sur un vrai téléphone.
