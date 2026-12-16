# V225 — Accès livreur en un geste

- **Lien de connexion directe** : à la création d'un livreur (ou avec « 📤 Renvoyer son accès »), le message WhatsApp / SMS / Telegram contient un lien `livreur.html?boutique=…#cle=…`. Le livreur le touche et arrive sur sa tournée, sans rien taper. Le code reste dans le message comme « code de secours ».
- **Plus de code à retaper** : la session du livreur (jeton du serveur, jamais son code) reste sur son téléphone quand il ferme la page ou l'application. Elle expire côté serveur au bout de 12 h, puis il retouche le lien.
- Le lien est réutilisable tant que le commerçant ne change pas l'accès ; « Renvoyer son accès » ou « Désactiver » le coupe aussitôt, avec un message clair pour le livreur.
- Écran de connexion livreur : rappel « touchez le lien reçu de la boutique ».
- Fiche d'envoi de l'accès simplifiée : « Envoyez son accès à … », boutons WhatsApp / Telegram / SMS en premier, « Copier le message », « C'est envoyé ».
- Le mode « Lien à usage unique (24 h) » reste disponible.

Tests : `tests/e2e/e2e-livreur-simple-v225.js` (7 contrôles) ; `tests/test-v50-livreur-browser.js` inchangé et toujours vert (le code n'est jamais conservé dans le navigateur).
NON VÉRIFIÉ : ouverture du lien depuis WhatsApp sur un vrai iPhone / Android. Sur iPhone, une page ajoutée à l’écran d’accueil a son propre stockage : dans cette icône, le livreur saisit son code de secours quand sa session de 12 h a expiré.
