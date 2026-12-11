# CHANGELOG V174 — retour arrière vers la boutique

## Correction
- Après un clic sur les liens « Infos » ou « Avis » en bas de page, le bouton « retour » du navigateur (ou le geste retour du téléphone) laissait la vitrine sur la page Infos/Avis : l'adresse redevenait celle de la boutique, mais l'affichage ne suivait pas. Il ramène maintenant sur la boutique, onglet allumé.
- `app.js` : une ancre vide est lue comme « boutique » dans l'écoute de `hashchange`. Les ancres inconnues sont toujours ignorées ; les onglets ne créent toujours aucune entrée d'historique.
- Cache `?v=174`.

## Tests
- `tests/e2e/e2e-retour-accueil-v174.js` (7 vérifications). Lancé sur l'ancien `app.js`, il échoue bien au retour depuis Infos.

## NON VÉRIFIÉ
- Pas essayé dans Telegram ni sur la boutique en ligne.
