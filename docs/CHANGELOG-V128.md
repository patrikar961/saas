# CHANGELOG V128
- Limitation de débit serveur : table `tenant_rate_limits` + fonction `tenant_rate_limit_hit_v128` (migration appliquée en production).
- `tenant-storefront-api` (v13) : `track-by-phone` limité à 20/10 min par IP et 8/10 min par référence ; `verify-referral` limité à 40/10 min par IP. Dépassement = HTTP 429 « Trop de tentatives ». Si le limiteur tombe en erreur, la boutique reste ouverte.
- Front : message 429 affiché dans « Retrouver une commande ».
- Studio central : aperçu en direct (maquette de boutique) qui suit les champs du formulaire.
- Cache `?v=128`.
