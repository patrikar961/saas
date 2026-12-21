# V278 — Page livreur plus pratique

- Résumé de tournée compact : « 3 arrêts à effectuer » + barre d'avancement. Les chiffres « À livrer / Livrées »
  restent dans les onglets (ils étaient affichés deux fois).
- Plus de grand vide sous un arrêt court : la zone des arrêts prend la hauteur de l'arrêt affiché et suit quand on glisse.
- Étiquette claire : « 🛍️ Prête à partir » au lieu de « 🛵 En tournée » pour un arrêt pas encore parti
  (le bouton dit « Partir vers ce client »).
- « Google Maps » n'est plus coupé en « Google … ».
- Prévenir le client : les trois messages tout prêts en grille ; en toucher un remplit le message, le marque
  et allume le bouton d'envoi (étape suivante évidente). Aide en bas de carte raccourcie.
- Carte : « 📍 Voir ma position sur la carte » au lieu de « Ma position (locale) ».

Fichiers : `livreur-v278.css` (nouveau), `livreur.js` v278, `livreur-map.js` v278, `tenant-loader.js` v278, `sw.js` stv-278.
Tests : `tests/e2e/e2e-livreur-ergonomie-v278.js` (8 ; échoue sur l'ancien code) ;
`e2e-livreur-gps-v115.js` suit le nouveau libellé et vérifie en plus que le bouton ne propose pas le partage.
Non vérifié sur un vrai téléphone.
