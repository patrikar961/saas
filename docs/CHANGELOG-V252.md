# V252 — Logo en arrière-plan et couleurs tirées du logo

Deux interrupteurs par boutique, dans Réglages → Préchargeur → « Logo sur la boutique » (désactivés par défaut) :

- **Mettre mon logo en arrière-plan** : logo en filigrane fixe derrière la boutique (`infos.logo_fond`).
- **Adapter les couleurs du site à mon logo** : couleur dominante du logo pour l'accent et les fonds, en gardant le choix clair/sombre de la palette (`infos.theme_logo`).

Aucune table ni migration : les deux valeurs vivent dans `infos`, déjà enregistré et publié.

Fichiers : `docs/logo-theme.js` (nouveau), `docs/theme.css`, `docs/app.js`, `docs/tenant-loader.js`, `docs/tenant-central-gestion.js`, `docs/index.html`, `docs/sw.js`, `supabase/functions/boutique-resolve/index.ts`.

`boutique-resolve` (à déployer sur accord) expose aussi `logo` même si le préchargeur n'est pas activé. Sans ce déploiement, les options fonctionnent seulement quand le préchargeur est activé.

Tests : palettes générées vérifiées (rouge, bleu, jaune, gris ; clair et sombre) ; calque de fond vérifié dans Chrome (z-index -1, fond du body transparent) ; couleur dominante d'un logo bleu de test = #238ae5. Non testé : rendu sur la vraie boutique (adresse https du logo) et lecture CORS de l'image Supabase.
