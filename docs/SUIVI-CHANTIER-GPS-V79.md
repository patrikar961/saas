# CORNER69 — note de reprise du chantier GPS (V79)

## Ordre de travail
Le GPS livreur reste le seul chantier actif. Médias V74 et checkout restent en pause.

## Avancée V79
- V78 libère le watch navigateur et purge le partage serveur si `watchPosition` échoue.
- La revue V79 a identifié que l'Edge Function vérifiait le délai anti-throttle de huit secondes avant le RPC atomique. Un appel rapide pouvait donc répondre `throttled` sans revérifier l'affectation et le réglage actuels.
- V79 déplace le throttle dans `tenant_courier_gps_live_save_v79`, sous le verrou advisory commun de la boutique.
- Le RPC vérifie d'abord le GPS ON, la commande `expediee` et l'affectation au livreur. Il applique ensuite le délai uniquement si la position précédente appartient au même livreur.
- Une réaffectation ne reste donc pas bloquée par le timestamp d'un ancien livreur : la nouvelle position remplace l'ancienne immédiatement.
- L'Edge Function distingue `saved`, `throttled` et `inactive`.

## Migrations / déploiement
Ordre requis : V63, V69, V70, V77, V79. Aucune migration n'a été appliquée et aucune Edge Function n'a été déployée.

## Tests ciblés
- V79 anti-throttle : 10/10 contrôles statiques.
- V77 révocation atomique : 14/14 contrôles statiques avec l'appel V79.

## Limites
La migration doit être exécutée sur une vraie préproduction PostgreSQL/Supabase. Il reste à tester la concurrence OFF/geo-live, les réaffectations, les statuts terminaux, deux boutiques et deux livreurs, puis les appareils iOS/Android. Le suivi reste dépendant du navigateur ouvert et de l'autorisation de géolocalisation ; aucun suivi en arrière-plan.
