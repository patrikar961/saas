# V276 — Tests remis à jour, 4 défauts corrigés

## Défauts trouvés et corrigés
- **Vitrine : produit épuisé commandable.** Un produit sans variantes marqué « épuisé » n'affichait plus « Épuisé » et gardait son bouton « + » (sa variante interne était considérée disponible). Corrigé dans app.js.
- **Gestion : lien de contact invisible.** En tapant son numéro WhatsApp (ou un autre lien) dans un champ vide, la case « Afficher ce lien sur ma boutique » restait décochée : le lien n'apparaissait pas sur la boutique. Elle se coche maintenant toute seule (décochable).
- **Gestion : icônes personnelles des rubriques accentuées jamais trouvées** (« Prévenir mes clients » cherchait `pre-venir-mes-clients`). Accents correctement retirés.
- **Admin : recherche** — même erreur : « prevenir » ne trouvait pas « Prévenir ».
- **Versions de cache désynchronisées** : un même fichier était appelé avec deux numéros (la gestion en ligne chargeait la console v268 et la démo v269 ; pwa.js, styles.css, theme.js, storefront-templates.js, installer-guide, tenant-loader aussi). Tous alignés.
- Admin : le texte « À encaisser » indique où se trouve « Offrir la Complète » (dans « Réglages et informations avancées »).

## Tests
- Les anciens tests figeaient « ?v=226 » : remplacés par la vérification que chaque module est chargé, plus un contrôle général `tests/test-v276-versions-synchro.py` (un même fichier = un seul numéro partout). Aucun contrôle retiré.
- Tests mis à jour pour les changements voulus des V241–V274 : résolveur qui publie aussi le logo (V252), nouvelle fiche admin, feuille « Plus » plus haute, lien « Voir ma boutique » en démo, icônes déposées dans docs/icones, carte livreur (bouton « Tout voir », tracé double), détection élargie des navigateurs intégrés iOS.
- `tests/test-v116-central-settings.py` : écrit en partie en JavaScript (indexOf/includes) → corrigé en Python.
- Nouveau : `tests/test-v276-accents-stock.js` (4, échoue sur l'ancien code).

Fichiers : app.js, tenant-central-gestion.js, admin.js, tenant-loader.js, admin.html, gestion.html, index.html, livreur.html, lancer.html, inscription.html, reglages.html, sw.js (stv-276).
NON VÉRIFIÉ : sur téléphone.
