# V307 — Modèles « Enseigne » (codes des grandes marques) et une galerie plus simple à parcourir

Nouveaux modèles, un par activité, qui reprennent les codes des sites des grandes enseignes de sport et de mode,
dessinés de zéro (aucun logo, police, image ni texte d'une autre marque) :
- **Enseigne** (clair, c69-91 à c69-100) et **Enseigne Noir** (c69-101 à c69-110) :
  - bandeau d'infos tout en haut, fait des pastilles de l'accueil, qui défilent une par une ;
  - grande photo bord à bord (la bannière de la boutique), collée à l'en-tête ;
  - gros titre en capitales serrées centré sous la photo, texte et boutons pilule centrés ;
  - grille produits sans cadre : photos sur fond gris clair, catégorie en couleur, nom et prix en petit et net ;
  - en-tête et menu minimalistes, barre du bas sobre.
- (« Brut » et « Pastel », d'abord proposés, ont été retirés avant mise en ligne.)

Ergonomie :
- Gestion → choix du modèle : filtre « Tous les styles / ☀️ Clairs / 🌙 Sombres » (le modèle en place reste toujours visible).
- Lumière, Minuit, Enseigne, Enseigne Noir : menus, catégories et boutons d'au moins 44 px, contour de focus visible,
  animations coupées pour qui les refuse.
- Identifiants de modèle à trois chiffres (c69-100+) pris en charge partout.

Serveur : migration `corner69_v307_modeles_brut_pastel` (jusqu'à c69-110), testée dans une transaction annulée puis
appliquée ; `admin-boutiques` v46, vérifiée identique au dépôt.
Tests : `e2e-modeles-enseigne-v307.js` ; v189/v27 comptent 110 modèles. NON VÉRIFIÉ sur un vrai téléphone.
