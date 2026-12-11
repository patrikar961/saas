# V172 — Vérification d'identité des nouveaux clients

À la **première commande d'un client dans une boutique**, si le commerçant l'a activé, le client envoie à la boutique :
1. une photo de sa pièce d'identité ;
2. un selfie vidéo où il dit un texte choisi par le commerçant (avec {nom}, {ref}, {boutique} remplacés).

L'envoi se fait **directement sur le WhatsApp et/ou le Telegram du commerçant** (ses coordonnées) : la plateforme ne reçoit ni ne conserve aucun document.

- **Réglages → Vérification des nouveaux clients** : activation, texte, canaux (avertissement si le numéro WhatsApp ou le Telegram manque dans les coordonnées).
- **Vitrine** : encart à la commande ; juste après la commande (et dans le suivi), le texte exact à dire et les boutons « Envoyer sur WhatsApp / Telegram » (message pré-rempli avec la référence).
- **Gestion** : « 🪪 à vérifier » ; le bouton de confirmation est remplacé par « Identité vérifiée » ; fiche : « Identité vérifiée » ou « Refuser et annuler ».
- **Serveur** : confirmation refusée tant que l'identité n'est pas vérifiée (annuler reste possible) ; refus = annulation par la transition habituelle ; client Telegram prévenu.
- **Base (migration additive v172)** : `tenant_verified_customers` (empreinte du numéro par boutique, RLS, aucun accès public), `tenant_customer_is_verified_v172`, `tenant_order_verify_client_v172` (même verrou que les transitions de commande). Testée avant application en transaction annulée (10 scénarios).
- Fonctions en ligne : `tenant-storefront-api` v30, `tenant-business-api` v37.

**Tests :** `tests/test-verification-clients-v172.mjs` (10, vrai code serveur), `tests/e2e/e2e-verification-clients-v172.js` (13). Le test V58 vérifie désormais la liste exacte des actions et l'absence de toute action de création.

**Limites :** la vérification se fait à l'œil par le commerçant (pas de reconnaissance automatique) ; un client qui change de numéro sera redemandé. **NON VÉRIFIÉ en ligne** : pas encore de vraie commande avec vérification.
