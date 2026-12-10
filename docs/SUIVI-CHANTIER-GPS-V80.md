# CORNER69 — note de reprise du chantier GPS (V80)

## Ordre de travail
Le GPS livreur reste le seul chantier actif. Médias V74 et checkout restent en pause.

## Avancée V80
- V79 avait déplacé le contrôle anti-throttle dans le RPC SQL, après validation du GPS ON, du statut et de l'affectation.
- La revue de la fonction de tournée V53 a révélé qu'une réaffectation pouvait modifier `tenant_order_assignments` sans prendre le verrou GPS et sans purger la position de l'ancien livreur.
- V80 remplace `tenant_courier_tour_replace` en lui faisant prendre d'abord le verrou advisory boutique `70070`, puis le verrou historique de tournée `53053`.
- Retirer une commande purge sa position live.
- Affecter à un autre livreur (ou affecter à nouveau une commande dont l'affectation avait disparu) purge la position existante avant l'upsert.
- Réordonner la tournée du même livreur conserve sa position, sans purge inutile.
- Les contrôles existants de validité de commande, livreur actif, unicité des positions et exécution `service_role` sont conservés.

## Migrations / déploiement
Ordre requis : V63, V69, V70, V77, V79, V80. Aucune migration n'a été appliquée et aucune Edge Function n'a été déployée.

## Tests ciblés
- V80 purge à la réaffectation : 10/10 contrôles statiques.

## Limites
Il faut exécuter les migrations sur une vraie préproduction et tester `tour-set` en concurrence avec `geo-live`, deux boutiques, deux livreurs, retrait de tournée, réaffectation et simple réordonnancement. Les essais iOS/Android restent nécessaires. Le suivi dépend du navigateur ouvert ; pas de suivi en arrière-plan.
