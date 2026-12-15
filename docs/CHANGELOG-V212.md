# V212 — Page d'accueil sur téléphone (audit + corrections)

## Audit (avant modification)
Mesuré sur 320, 375, 393, 430 px (téléphones), 768 px (tablette), 1366 px (ordinateur), thèmes sombre et clair.

| Constat | Cause dans le code (`docs/lancer.html`) |
|---|---|
| « 01 / 06 » sur des contenus différents | Pas un bug de compteur : chacun des 6 écrans défilait **à l'intérieur** sur 2 à 5,6 hauteurs d'écran (`.slide{overflow-y:auto}`), le compteur restait sur l'écran en cours. |
| Barre du bas encombrante | 66 px fixes ; sur iPhone en appli installée, la zone du bas était prise **dans** les 66 px (`padding … env(safe-area-inset-bottom)` sans l'ajouter à la hauteur). |
| Notification qui cache le prix et le nom | `.scene__notif{top:268px}` sous 520 px, posée sur le prix. |
| Téléphone incliné, logos imposants | `rotate(-4deg)`, pastilles de 58 px. |
| Nom ShopTavitrine absent sur iPhone | `@media (max-width:380px){.brand span{display:none}}`. |
| Message cookies invisible | Inséré en haut de page, **sous** l'en-tête fixe. |

## Corrections
- **Téléphone (≤ 720 px)** : les six parties forment une seule page qui défile ; points et compteur suivent la partie affichée ; « Suivant », points et menus descendent à la bonne partie. Tablette et ordinateur : écrans glissants inchangés.
- **Barre du bas** : 54 px sur téléphone, zone du bas de l'iPhone ajoutée à la hauteur (plus de tassement).
- **Visuel du téléphone** : presque droit, notification sous le téléphone, logos plus petits et répartis ; version plus étroite sur iPhone SE.
- **En-tête** : nom visible de 341 à 480 px, boutons 40 px, « Connexion » jamais coupé.
- **Message cookies** : posé au-dessus de la barre du bas (visible et fermable).
- **Textes** (fonctions réelles uniquement) : « Un lien pour recevoir et gérer toutes tes commandes. », sous-titre et 5 avantages de la note.
- Identité conservée : couleurs, polices, logo, animations de l'ordinateur.

## Tests
- `tests/e2e/e2e-accueil-mobile-v212.js` (10 contrôles ; échoue sur l'ancienne page, passe sur la nouvelle).
- Tests existants de la page d'accueil (V190, V197, V202, V208, parcours démo, V40/V41) : OK.

## Anomalies restantes / non vérifié
- Non vérifié sur un vrai iPhone (Safari et appli installée) : seulement Chromium aux tailles d'iPhone.
- Sur tablette et ordinateur, le logo Snapchat touche le bord du téléphone (choix de mise en page d'origine, non modifié).
