# V217 — Mise à jour automatique sans risque pour l'installation sur iPhone

**Problème.** Depuis la V210, une nouvelle version publiée faisait recharger la page toute seule, y compris dans un onglet Safari et quand la page passait en arrière-plan. Sur iPhone, « Sur l'écran d'accueil » met justement la page en arrière-plan pendant l'installation. Un rechargement à ce moment-là pouvait bloquer l'installation, et l'iPhone gardait alors une app « fantôme » impossible à supprimer.

**Correction (`docs/pwa.js`).**
- Le rechargement automatique ne se fait plus que dans l'**application installée**, quand elle est **visible** et vient d'être rouverte (moins de 15 secondes).
- Dans un onglet du navigateur ou en arrière-plan, il n'y a jamais de rechargement : seul le bandeau « Nouvelle version disponible · Actualiser » s'affiche.
- La vérification des mises à jour au retour sur la page ne se fait plus que dans l'application installée. Dans un onglet, la page est déjà relue à chaque visite.

**Test.** `tests/test-v217-maj-sure.js` (5 scénarios). Il échoue sur l'ancienne version et passe sur la nouvelle.

Version de cache : `?v=213` / `stv-213`.
