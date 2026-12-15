# V218 — Mise à jour 100 % automatique, sans bandeau

À la demande du propriétaire, le bandeau « Nouvelle version disponible · Actualiser » est supprimé. La nouvelle version s'installe toute seule, au premier moment sûr :
- **Application installée, rouverte :** passage immédiat à la nouvelle version.
- **Application en cours d'utilisation :** la mise à jour se fait au prochain retour sur l'application. Rien n'est rechargé pendant une saisie.
- **Onglet du navigateur :** rien à faire, car chaque page est relue sur le réseau. La page suivante est donc déjà à jour.
- **Jamais de rechargement en arrière-plan ni dans Safari** (protection de la V217 pour « Sur l'écran d'accueil »).

Tests : `tests/test-v218-maj-auto.js` (5 scénarios, aucun bandeau) et `tests/test-v210-sw-maj.js` mis à jour.

Version de cache : `?v=214` / `stv-214`.
