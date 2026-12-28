# V307 — Deux modèles de plus (« Brut » et « Pastel ») et une galerie plus simple à parcourir

Nouveaux modèles, dessinés de zéro (aucun logo, image ni texte d'une autre marque), un par activité :
- **Brut** (c69-91 à c69-100) — néo-brutalisme : fond crème pointillé, gros contours noirs, ombres décalées pleines,
  jaune et rose francs, titres très gras en capitales, boutons qui « s'enfoncent » au toucher.
- **Pastel** (c69-101 à c69-110) — doux et arrondi : dégradés rose-lavande-menthe, bulles très arrondies,
  boutons et mots du titre en dégradé.

Ergonomie :
- Gestion → choix du modèle : nouveau filtre « Tous les styles / ☀️ Clairs / 🌙 Sombres » (le modèle en place reste
  toujours visible). Chaque modèle à couleurs fixes connaît son ton ; les autres suivent les couleurs du commerçant.
- Lumière, Minuit, Brut, Pastel : menus, catégories et boutons « + » d'au moins 44 px (taille de doigt), contour
  de focus visible au clavier, animations coupées pour qui les refuse.
- Les identifiants de modèle passent à trois chiffres (c69-100+), pris en charge partout (vitrine, écran de
  chargement, aperçu des exemples, administration).

Serveur : migration `corner69_v307_modeles_brut_pastel` (jusqu'à c69-110 ; activité = numéro − 91 ou − 101), testée
dans une transaction annulée puis appliquée ; `admin-boutiques` redéployée (v46, vérifiée identique au dépôt).
Tests : `e2e-modeles-brut-pastel-v307.js` ; v189 et v27 comptent désormais 110 modèles. NON VÉRIFIÉ sur un vrai téléphone.
