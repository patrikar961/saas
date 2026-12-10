# CHANGELOG V126 — Suivi d'une commande depuis un autre appareil (central, déployé)
- `tenant-storefront-api` v12 : action `track-by-phone` (référence + téléphone de la commande), lecture seule. Même réponse « Suivi introuvable » pour commande inconnue et mauvais téléphone ; référence validée (8-16 car.), 9 derniers chiffres comparés ; codes PCS jamais renvoyés ; aucun jeton de suivi émis (donc ni avis ni déclaration de paiement depuis cet appareil).
- Front : l'écran Suivi propose « Retrouver une commande » (mode central uniquement) quand l'appareil n'a aucune commande ou ne reconnaît pas la référence ; le téléphone saisi est mémorisé par référence pour les relectures.
- Cache `?v=126`. Tests : `test-v126-suivi-autre-appareil.py` (7), `e2e-central-suivi-autre-appareil-v126.js` (5).
- Limite : l'accès repose sur la référence (10 caractères aléatoires) ET le téléphone ; pas de limitation de débit dédiée.
