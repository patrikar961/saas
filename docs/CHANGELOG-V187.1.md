# V187.1 — Installation de l'application : correctif iPhone

- Sur iPhone et iPad, plus aucun manifeste n'est utilisé. Safari installe la page ouverte (avec `?boutique=…`), avec le nom de la boutique et son icône. Le manifeste généré à la volée pouvait faire échouer « Sur l'écran d'accueil ».
- Android et ordinateur : l'espace commerçant installé rouvre maintenant la bonne boutique (`gestion.html?boutique=…`), et plus la page sans boutique.
- Vérifié : simulation iPhone (aucun manifeste) et Android (bonne adresse de départ). NON VÉRIFIÉ : un vrai iPhone (le moteur Safari n'est pas disponible ici).
- Cache : `?v=188`, service worker `stv-188`.
