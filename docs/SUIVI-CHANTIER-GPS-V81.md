# CORNER69 — note de reprise du chantier GPS (V81)

## Ordre de travail
Le GPS livreur reste le seul chantier actif. Médias V74 et checkout restent en pause.

## Avancée V81
- La désactivation d'un livreur supprimait ses sessions, mais n'appelait pas explicitement la purge de ses positions live.
- V81 appelle `tenant_courier_gps_live_stop` après la révocation des sessions ; la purge prend le verrou boutique commun V77.
- La suppression d'un livreur appelle également la purge avant suppression du compte.
- Une erreur du RPC de purge remonte comme erreur : l'API ne prétend pas avoir désactivé/supprimé le livreur si la révocation GPS a échoué.
- Le test Edge mocké `test-v50-courier-api.js` vérifie maintenant qu'une désactivation retire bien les positions du livreur.

## Déploiement
- Pas de migration supplémentaire en V81.
- Redéployer `tenant-courier-api` après revue.
- Précondition : migrations GPS V63, V69, V70, V77, V79 et V80 appliquées en préproduction.

## Tests ciblés
- V81 révocation du compte livreur : 6/6 contrôles statiques.
- Test Edge API en mémoire : 54 contrôles, 0 échec.

## Limites
Tester sur préproduction la désactivation et la suppression, la portée par boutique, ainsi que la concurrence avec une requête GPS en cours. Aucun déploiement ou test sur téléphone réel n'a été effectué.
