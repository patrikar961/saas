# CORNER69 — note de reprise du chantier GPS (V83)

## Chantier actif
GPS livreur uniquement. Les médias V74 restent en pause ; les réglages généraux ne sont pas mélangés à ce chantier.

## Avancée V83
- Défaut identifié : une requête `geo-live` pouvait avoir passé le contrôle de session avant une révocation, puis attendre ; si le compte était réactivé avant son RPC GPS, le simple contrôle `actif = true` ne suffisait pas à invalider cette ancienne requête.
- Nouveau RPC `tenant_courier_gps_live_save_v83` : exige le hash SHA-256 d'une session encore présente, non expirée et liée au bon livreur et à la bonne boutique.
- Le RPC prend le verrou boutique partagé avec la révocation, puis verrouille la ligne de session pendant la validation.
- L'Edge Function transmet uniquement `sha256(token)`, jamais le jeton en clair.
- Une ancienne session révoquée est refusée même si le compte du livreur est ensuite réactivé.
- Si la session est invalide, le RPC ne supprime pas une position potentiellement publiée par une nouvelle session valide.

## Migrations GPS à appliquer dans l'ordre
1. `20261209_corner69_v63_live_courier_gps.sql`
2. `20261209_corner69_v69_gps_retention_cleanup.sql`
3. `20261209_corner69_v70_atomic_settings_gps.sql`
4. `20261209_corner69_v77_atomic_gps_live_save.sql`
5. `20261209_corner69_v79_atomic_gps_throttle.sql`
6. `20261209_corner69_v80_atomic_gps_assignment_purge.sql`
7. `20261209_corner69_v82_atomic_courier_gps_revoke.sql`
8. `20261209_corner69_v83_gps_session_revalidation.sql`

## Prochaines étapes obligatoires
1. Relecture puis application des migrations sur une préproduction Supabase par le propriétaire.
2. Redéploiement de `tenant-courier-api`.
3. Test réel : partage en cours, désactivation, révocation, réactivation rapide, rejeu d'une ancienne requête et vérification qu'elle est refusée.
4. Tester le OFF boutique, le retrait/réaffectation, la livraison terminée et l'isolation de deux boutiques.
5. Recette sur téléphones : autorisation, refus, arrière-plan, fermeture, réseau coupé, arrêt manuel.
6. Vérifier la purge cron ; si `pg_cron` est absent, prévoir un planificateur serveur.

## État honnête
Les tests locaux ciblés V83 passent (11/11), les tests Python locaux disponibles passent (46 fichiers) et les tests JS autonomes hors navigateur passent. Le SQL n'a pas été exécuté sur PostgreSQL/Supabase, Playwright n'est pas installé et aucun téléphone réel n'a été testé. **Le GPS n'est pas terminé ni validé en production.**
