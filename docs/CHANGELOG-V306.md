# V306 — Deux modèles modernes : « Lumière » (clair) et « Minuit » (sombre)

Dans l'esprit des sites qui marchent le mieux aujourd'hui, dessinés de zéro (aucun logo, image ni texte d'une autre marque) :
très grands titres serrés avec un mot en italique, cartes très arrondies, boutons « pilule », pastilles en grille
« bento », en-tête et barre du bas floutés.

- **Lumière** (c69-71 à c69-80, un par activité) : fond crème, texte noir, boutons noirs, une touche orange vif,
  première pastille en bloc noir.
- **Minuit** (c69-81 à c69-90, un par activité) : noir profond avec reflets violet et bleu, cartes en verre dépoli,
  mot du titre en dégradé, boutons blancs.
- Choix dans la gestion comme les autres modèles (« Signature · Lumière » / « Signature · Minuit ») ; vignettes
  à leurs couleurs. Les couleurs du logo restent claires sur Lumière et sombres sur Minuit.
- Sans impact sur les autres modèles : tout le style est rangé sous `data-template-style="lumiere"|"minuit"`
  (`docs/styles-moderne.css`).

Serveur : migration `corner69_v306_modeles_modernes` (accepte jusqu'à c69-90 ; activité = numéro − 71 ou − 81),
testée dans une transaction annulée puis appliquée ; `admin-boutiques` redéployée (v45, vérifiée identique au dépôt).
Tests : `e2e-modeles-modernes-v306.js` (20 modèles + Néon et un classique inchangés) ; `e2e-modeles-vitrine-v189.js`
compte désormais 90 modèles. NON VÉRIFIÉ sur un vrai téléphone.
