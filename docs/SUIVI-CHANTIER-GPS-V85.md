# CORNER69 — note de reprise du chantier GPS (V85)

## Chantier actif
GPS livreur uniquement. Médias et réglages généraux restent en attente.

## Correctif V85 — expiration réelle des sessions
- PostgreSQL `now()` est stable pendant toute la transaction et représente son heure de début.
- Une requête pouvait démarrer avant l'expiration, attendre le verrou boutique, puis contrôler la session avec un `now()` resté antérieur à l'expiration.
- V85 remplace les RPC `tenant_courier_gps_live_save_v83` et `tenant_courier_gps_live_stop_v84` afin que le filtre `expire_le` utilise `clock_timestamp()`.
- Le contrôle d'expiration est ainsi évalué à l'instant réel où la requête vérifie la session, après l'attente du verrou.

## Migrations GPS
Appliquer dans l'ordre la liste et les instructions de `docs/INSTALLATION-SUIVI-GPS-V63.md`, en terminant par V83, V84 puis V85. V85 doit être appliquée même si V83/V84 sont déjà présentes.

## Tests / limites
Les tests V85 vérifient que les deux fonctions remplacées utilisent `clock_timestamp()` et conservent les contrôles de boutique, livreur, hash, état actif, verrou et privilèges. Aucune migration Supabase distante, aucun déploiement Edge et aucun essai téléphone n'ont été faits.

## Correctif complémentaire V86\nLe login crée désormais la session via un RPC qui partage le verrou de désactivation et relit le compte actif avant l'insertion. Voir `docs/SUIVI-CHANTIER-GPS-V86.md`.\n\n## Suite
1. Appliquer V85 en préproduction après V84.
2. Tester une session qui expire pendant une attente sur verrou.
3. Tester le rejeu de `geo-live` et `geo-stop` après révocation/réactivation.
4. Recette réelle multi-boutiques et multi-téléphones.
