# CORNER69 — note de reprise du chantier GPS (V82)

## Chantier actif
GPS livreur uniquement. Médias V74 et checkout restent en pause.

## Avancée V82
- Un défaut subsistait en V81 : `geo-live` pouvait avoir passé son contrôle de session avant la désactivation, puis tenter une écriture après la purge.
- Le RPC `tenant_courier_gps_live_save_v82` contrôle maintenant `tenant_couriers.actif` sous le même verrou advisory boutique que la révocation.
- Le RPC `tenant_courier_disable_atomic_v82` désactive le compte, supprime ses sessions et purge ses positions en une transaction.
- L'API propriétaire appelle le RPC avant la mise à jour des champs et avant la suppression du livreur.

## Ordre des migrations GPS
V63, V69, V70, V77, V79, V80, puis V82. V81 ne nécessite pas de migration propre.

## À faire pour clôturer
1. Revoir puis exécuter les migrations sur une préproduction Supabase.
2. Redéployer `tenant-courier-api` et `tenant-business-api` avec le même lot de fichiers.
3. Tester la révocation concurrente, la réaffectation, le OFF boutique et le cloisonnement de deux boutiques.
4. Effectuer la recette sur téléphones réels : autorisation, refus, passage arrière-plan, fermeture, réseau coupé, arrêt manuel.
5. Vérifier la purge cron ou mettre en place un planificateur serveur si `pg_cron` est absent.

## Limites
Pas de déploiement Supabase, pas de test réel sur téléphone dans cette version. Le GPS n'est donc pas déclaré terminé.
- La suppression d’un livreur contrôle désormais l’absence d’affectations et de notes sous les verrous GPS/tournée, puis supprime le compte dans la même transaction.
