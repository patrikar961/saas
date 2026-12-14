# ShopTavitrine V193 — style Marché modernisé et variantes du bouton « + »

## Styles
- **Marché (épicerie)** entièrement repensé, dans l'esprit des applis de courses actuelles : fond crème chaud, vert forêt, touches citron vert et tomate, grand bandeau en dégradé vert, cartes blanches arrondies à ombre douce, photos sur fond teinté, prix sur pastille citron vert. Visuels des produits d'exemple en version pastel.
- **Comptoir (café)** : le cadre en bois laisse place à une ardoise sombre arrondie avec lumières douces, pastilles et carte arrondies.

## Bouton « + » du catalogue : 7 variantes
Rond · Carré · Contour · Pilule « + Ajouter » · Icône panier · Pleine largeur « Ajouter au panier » · Lien « + Ajouter ».
- **Commerçant** : Réglages → Apparence → « Bouton d'ajout au panier », avec un aperçu de chaque variante (ou « Selon le modèle »).
- **Administrateur** : fiche boutique → « Bouton « + » du catalogue (par défaut) ». Le choix du commerçant passe avant.
- Les variantes gardent les couleurs du modèle ; le bouton « Réserver » des prestations n'est pas touché ; le prix reste sur une ligne.

## Serveur (déjà en ligne)
- Migration `20261214_corner69_v193_bouton_ajout.sql` : colonne `platform_boutiques.bouton_ajout` (vide par défaut, valeurs contrôlées). Testée d'abord en transaction annulée.
- `boutique-resolve` v37 renvoie `bouton_ajout` ; `admin-boutiques` v39 l'enregistre.

## Tests
- `tests/e2e/e2e-bouton-ajout-v193.js` (13 contrôles) : chaque variante, le clic ajoute au panier, priorité commerçant > administrateur, valeur inconnue ignorée, choix et enregistrement dans la gestion.

## NON VÉRIFIÉ
- Rendu sur un vrai téléphone.
