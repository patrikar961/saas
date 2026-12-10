# Installation du suivi GPS V101 — préparation, pas de déploiement automatique

Ce guide ne demande aucune manipulation au commerçant. **Seul le propriétaire de CORNER69 intervient sur Supabase.** Ne pas appliquer directement en production.

## Fichiers concernés
- Migrations additives à appliquer dans l’ordre : `20261209_corner69_v63_live_courier_gps.sql`, puis `20261209_corner69_v69_gps_retention_cleanup.sql`, puis `20261209_corner69_v70_atomic_settings_gps.sql`, puis `20261209_corner69_v77_atomic_gps_live_save.sql`, puis `20261209_corner69_v79_atomic_gps_throttle.sql`, puis `20261209_corner69_v80_atomic_gps_assignment_purge.sql`, puis `20261209_corner69_v82_atomic_courier_gps_revoke.sql`, puis `20261209_corner69_v83_gps_session_revalidation.sql`, puis `20261209_corner69_v84_gps_stop_session_revalidation.sql`, puis `20261209_corner69_v85_gps_wallclock_session_expiry.sql`, puis `20261209_corner69_v86_atomic_courier_session_create.sql`, puis `20261209_corner69_v87_atomic_one_time_link_login.sql`, puis `20261210_corner69_v88_atomic_public_gps_read.sql`, puis `20261210_corner69_v89_atomic_courier_delivery_gps_purge.sql`, puis `20261210_corner69_v90_atomic_courier_session_revalidation.sql`, puis `20261210_corner69_v91_atomic_courier_note.sql`, puis `20261210_corner69_v92_courier_note_order_state.sql`, puis `20261210_corner69_v93_tour_payload_integrity.sql`, puis `20261210_corner69_v95_atomic_tracking_notes_read.sql`, puis `20261210_corner69_v96_atomic_courier_tour_read.sql`, puis `20261210_corner69_v97_atomic_courier_geocode_save.sql`.
- Edge Functions à redéployer après revue : `tenant-courier-api` et `tenant-business-api`.
- Frontend : `docs/tenant-central-gestion.js`, `docs/courier-api.js`, `docs/livreur.js`, `docs/livreur-map.js`, `docs/app.js`.

## Préconditions
1. La fondation centrale V36/V42/V50/V53 est déjà installée et validée sur une préproduction.
2. La boutique de test est en runtime central `ready` par la procédure normale de validation, jamais par contournement.
3. Les Edge Functions disposent de leurs secrets serveur habituels. Aucun secret service-role ou pepper ne doit être ajouté au navigateur.
4. Le parcours de commande central doit fournir un jeton de suivi valide au client.

## Déploiement en préproduction
1. Sauvegarder la base de préproduction.
2. Relire la migration V63 et vérifier les tables référencées `tenant_orders` et `tenant_couriers`.
3. Appliquer la migration V63 en préproduction uniquement.
4. Relire puis appliquer la migration V69 de purge GPS. Elle crée une fonction serveur et programme un job toutes les cinq minutes uniquement si `pg_cron` est déjà disponible ; elle n’installe pas l’extension.
5. Relire puis appliquer la migration V70 de sauvegarde atomique des réglages. Elle crée `tenant_setting_gps_enabled` et `tenant_settings_save_atomic`, utilisées par `tenant-business-api` pour enregistrer les réglages et purger les positions dans une seule transaction.
6. Relire puis appliquer V77. Elle crée `tenant_courier_gps_live_save` et `tenant_courier_gps_live_stop`, qui prennent le même verrou transactionnel que V70.
7. Relire puis appliquer V79. Le RPC `tenant_courier_gps_live_save_v79` effectue dans la même transaction le contrôle du GPS activé, de la commande en route, de son affectation au livreur et du délai anti-throttle. Un retour `throttled` ne peut donc plus contourner les contrôles d’autorisation.
8. Relire puis appliquer V80. Elle remplace `tenant_courier_tour_replace` afin que les réaffectations et retraits de tournée partagent le verrou GPS et purgent la position de l’ancien livreur.
9. Relire puis appliquer V82. Le RPC `tenant_courier_gps_live_save_v82` vérifie aussi que le compte livreur est toujours actif sous le verrou boutique ; `tenant_courier_disable_atomic_v82` désactive le compte, révoque ses sessions et purge ses positions dans la même transaction. Il empêche une requête déjà authentifiée de recréer une position après révocation. La suppression d’un livreur utilise aussi `tenant_courier_delete_if_unused_v82`, qui vérifie affectations et notes sous les verrous GPS/tournée avant de supprimer le compte.
10. Relire puis appliquer V83. Le RPC `tenant_courier_gps_live_save_v83` exige le hash SHA-256 d’une session livreur encore présente et non expirée. Il empêche une requête déjà authentifiée avant révocation de reprendre après une réactivation du compte.
11. Relire puis appliquer V84. Le RPC `tenant_courier_gps_live_stop_v84` revalide lui aussi la session sous verrou avant de purger les positions. Une ancienne requête `geo-stop` arrivée après une révocation ne peut donc pas arrêter le partage d’une nouvelle session du même livreur.
12. Relire puis appliquer V85. Les RPC V83 et V84 utilisent désormais `clock_timestamp()` pour refuser une session qui expire pendant l’attente du verrou.
13. Relire puis appliquer V86. La création d’une session livreur partage désormais le verrou SQL de la désactivation : aucune session ne peut être créée après qu’une révocation a gagné la course.
14. Relire puis appliquer V87. La vérification du secret, l’expiration et la consommation d’un lien à usage unique ainsi que la création de session sont atomiques.
15. Relire puis appliquer V88. La lecture publique du GPS vérifie le jeton, l’opt-in, le statut de la commande et la fraîcheur de la position dans une transaction sérialisée avec le OFF commerçant ; la route Edge n’effectue plus ces lectures séparément.
16. Relire puis appliquer V89. Le passage à « livrée » et la purge GPS sont atomiques et sérialisés avec les opérations GPS.
17. Relire puis appliquer V90. La session du livreur et son état actif sont revérifiés sous le verrou boutique au moment du changement de statut.
18. Relire puis appliquer V91. La création d’une note livreur revérifie sous verrou la session, l’état actif et l’affectation.
19. Relire puis appliquer V92. Le RPC refuse aussi les notes sur les commandes hors livraison ou terminales ; redéployer `tenant-courier-api`.
20. Relire puis appliquer V93. Le RPC de tournée refuse directement en SQL les commandes dupliquées, les suppressions dupliquées et les commandes présentes à la fois dans les listes de retrait et de réaffectation.
21. Relire puis appliquer V95. La lecture publique des notes valide le jeton et assemble les notes/prénoms dans une opération SQL unique, sérialisée avec les insertions de notes et les rotations concurrentes du jeton. Redéployer `tenant-courier-api`.
22. Relire puis appliquer V96. Le RPC `tenant_courier_tour_read_v96` revalide la session et assemble la tournée, les notes et le géocodage dans un instantané SQL unique.
23. Relire puis appliquer V97. Le RPC `tenant_courier_order_geo_save_v97` revalide la session, le livreur actif et l’affectation sous le verrou boutique avant d’écrire le cache de géocodage ; redéployer `tenant-courier-api`.
24. Si `pg_cron` est activé, vérifier dans `cron.job` la tâche `corner69-gps-live-position-cleanup`. Sinon, prévoir un appel serveur planifié à la fonction de purge ou conserver la purge opportuniste.
25. Redéployer les deux Edge Functions modifiées avec leurs secrets déjà configurés.
26. Publier les fichiers frontend du même ZIP, sans mélanger les fichiers d’une version antérieure.
27. Dans la console commerçant, vérifier que le suivi est décoché par défaut.

## Recette obligatoire
- Suivi décoché : le livreur ne transmet aucune position destinée au client ; l'API publique refuse la lecture.
- Suivi coché par le commerçant : le bouton de partage apparaît dans la page livreur.
- Sans clic/autorisation du livreur : aucune position n'est envoyée.
- Après clic et autorisation : seule une commande affectée et marquée « en route » reçoit la position.
- Le client doit présenter le jeton de suivi de sa commande ; un autre jeton ne donne aucune position.
- Une position de plus de 120 secondes n’est pas affichée et est supprimée lorsqu’elle est détectée ; la migration V69 ajoute une purge périodique serveur si `pg_cron` est disponible.
- Désactivation commerçant : lecture refusée immédiatement et positions précédentes purgées.
- Déconnexion du livreur : arrêt local du GPS et tentative de purge serveur.
- Désactivation commerçant pendant un partage : au prochain retour de l’API, le téléphone arrête son suivi local et purge les positions du livreur.
- Commande livrée, annulée ou archivée : sa position est purgée et le client arrête les consultations automatiques.
- Vérifier le cloisonnement avec deux boutiques distinctes.

## Limites fonctionnelles connues
- Le partage fonctionne uniquement tant que la page livreur reste ouverte et que le téléphone autorise la géolocalisation ; pas de fonctionnement en arrière-plan.
- Le client voit une carte intégrée avec la dernière position horodatée ; le marqueur est actualisé toutes les 15 secondes lorsque la fiche est ouverte et visible.
- Sans `pg_cron`, la purge périodique V69 ne se programme pas automatiquement ; la fonction SQL reste disponible pour un planificateur serveur. Les positions périmées ne sont jamais retournées au client et la purge opportuniste est conservée. L’actualisation client est limitée à une requête toutes les 15 secondes, onglet visible.
- Ces migrations et fonctions ne sont pas déployées par le présent ZIP.


## Correctif V65 — compatibilité des formats de réglages
L’API commerçant compare désormais l’état GPS avant/après sauvegarde en tenant compte des trois formats historiques : `suivi_gps_client` à la racine, `infos.suivi_gps_client` et `p_infos.suivi_gps_client`. Cela évite de purger les positions à chaque sauvegarde lorsque le suivi est activé dans l’ancien écran Réglages.

## Correctif V66 — carte intégrée côté client
La page de suivi charge Leaflet uniquement lorsqu’une position GPS récente et autorisée est disponible. Le marqueur est créé une seule fois puis déplacé à chaque réponse valide ; la carte se recentre sur le point reçu. Les coordonnées sont contrôlées avant affichage. Si le fournisseur cartographique ne répond pas, un lien Google Maps de secours reste disponible.


## Correctifs V68/V69 — révocation et rétention
- Le passage serveur du réglage ON vers OFF arrête le watch local du livreur et demande la purge des positions, même si le watch était déjà arrêté.
- Une commande livrée, annulée ou archivée entraîne la purge de sa position et l’arrêt du polling client.
- Une position de plus de deux minutes est supprimée dès sa détection. La migration V69 ajoute une purge périodique toutes les cinq minutes si `pg_cron` est déjà installé.


## Correctif V77 — sérialisation serveur du OFF commerçant et des envois GPS
La fonction Edge `geo-live` n'effectue plus directement un `upsert` ni une purge GPS hors verrou. Elle appelle le RPC V77, qui prend le même verrou advisory que la sauvegarde atomique V70, relit le réglage GPS sous verrou, verrouille la commande et son affectation, vérifie que la commande est toujours `expediee` et affectée à ce livreur, puis écrit la position. Si le GPS est OFF ou si l'affectation/l'état n'est plus valide, aucune position n'est écrite et la fonction renvoie `active: false`. L'action `geo-stop` utilise le second RPC sous ce même verrou pour purger les positions après les envois déjà engagés. Cela ferme la course serveur que le seul arrêt du navigateur ne pouvait pas éliminer.


## Correctif V78 — arrêt serveur sur erreur de géolocalisation
Le navigateur déclenche désormais le callback d’arrêt serveur V77 lorsque `watchPosition` échoue (permission refusée, délai dépassé ou position indisponible). Aucun SQL supplémentaire n’est requis pour V78 : il s’agit d’un correctif du fichier `docs/livreur-map.js`. Il faut toutefois publier le fichier avec le reste du site et tester les erreurs de permission/localisation sur appareils réels. Le partage serveur est purgé après les envois déjà engagés grâce à la file V76/V77.


## Correctif V79 — contrôle atomique du délai anti-throttle
`geo-live` n'effectue plus de lecture séparée de la dernière position pour décider de répondre `throttled`. Le nouveau RPC V79 revérifie d'abord le réglage, le statut et l'affectation sous verrou, puis applique le délai de huit secondes uniquement si la position précédente appartient au même livreur. En cas de réaffectation, le nouveau livreur peut donc mettre à jour immédiatement la position et un ancien partage ne reste pas bloqué par le throttle.


## Correctif V80 — révocation des positions lors d'une réaffectation
La modification de tournée prend désormais le même verrou advisory boutique que les RPC GPS, puis le verrou de tournée historique. Toute commande retirée de la tournée perd sa position live ; toute commande affectée à un autre livreur perd également la position précédente. Un simple changement d'ordre pour le même livreur ne purge pas inutilement sa position. Le RPC reste réservé à `service_role`.


## Correctif V82 — révocation atomique du compte livreur
La désactivation et la suppression d'un livreur utilisent désormais un RPC transactionnel qui prend le verrou GPS boutique, marque le compte inactif, supprime ses sessions et purge ses positions. Le RPC d'écriture GPS contrôle lui aussi l'état `actif` sous le même verrou avant tout enregistrement. Une requête `geo-live` déjà authentifiée avant la révocation ne peut donc plus réécrire une position après la purge.


## Correctif V84 — revalidation de session à l’arrêt GPS

L’action `geo-stop` appelle désormais `tenant_courier_gps_live_stop_v84` avec le hash SHA-256 de la session. Le RPC vérifie que la session existe encore, n’est pas expirée et appartient au bon livreur, sous le même verrou boutique que les écritures et révocations. Une ancienne requête d’arrêt ne peut plus purger le partage d’une nouvelle session.

## Correctif V83 — revalidation de session à chaque écriture GPS

Appliquer `20261209_corner69_v83_gps_session_revalidation.sql` après V82. L’Edge Function transmet le hash SHA-256 de la session courante ; le RPC vérifie sous verrou que cette session existe toujours, appartient au livreur et n’est pas expirée. Une ancienne requête déjà authentifiée ne peut donc pas réécrire une position après révocation, même si le compte est réactivé ensuite. Le jeton en clair n’est jamais transmis au RPC ni stocké dans la table.


## Correctif V87 — liens de connexion à usage unique
Le login appelle désormais `tenant_courier_session_create_v87`. Sous le verrou boutique, le RPC vérifie que le secret présenté est toujours celui du livreur, que son mode d'accès n'a pas changé, que le compte est actif et, pour un lien, que le lien n'a pas déjà été utilisé et n'est pas expiré selon l'horloge PostgreSQL. La consommation du lien et la création de session sont dans la même transaction : en cas d'échec, aucune consommation partielle n'est conservée. Appliquer V87 après V86.


## Correctif V88 — lecture GPS publique atomique
La route `tracking-gps` appelle désormais `tenant_courier_tracking_gps_read_v88`. Le RPC prend le même verrou advisory boutique que le OFF commerçant, vérifie le hash du jeton de suivi, relit le réglage GPS et le statut de la commande, puis lit ou purge la position dans la même transaction. Une lecture publique ne peut donc plus passer entre la vérification ON et la purge OFF. Les positions futures ou âgées de plus de 120 secondes ne sont pas retournées. Appliquer V88 après V87 et redéployer `tenant-courier-api`.


## Correctif V89 — livraison et purge GPS atomiques
La route `mark` appelle `tenant_courier_order_mark_v89`. Sous le verrou advisory boutique, le RPC vérifie le statut attendu et l’affectation du livreur, effectue la transition vers `expediee` ou `livree`, puis purge la position live dans la même transaction si la commande est livrée. Appliquer V89 après V88 et redéployer `tenant-courier-api`.


## Correctif V90 — session livreur revérifiée au moment de l'action
La route `mark` transmet le hash de la session présentée. Le RPC V90 prend le verrou boutique partagé avec la désactivation, puis vérifie que la session existe toujours, n'est pas expirée et que le livreur est actif avant de modifier la commande. Cela ferme la fenêtre entre l'authentification Edge et la transaction métier. Appliquer V90 après V89 et redéployer `tenant-courier-api`.


### V91 — Notes livreur atomiques
Appliquer `supabase/migrations/20261210_corner69_v91_atomic_courier_note.sql` après V90, puis redéployer `tenant-courier-api`. Le RPC de création de note revérifie la session, le livreur actif et l’affectation sous le verrou boutique.


## Correctif V92 — état de commande contrôlé pour les notes livreur
Le RPC de note V91 est remplacé sans changer son contrat. En plus de la session, de l’état actif et de l’affectation, il verrouille la commande et refuse l’insertion si le mode n’est pas `livraison` ou si la commande est `livree`, `annulee` ou `archivee`. Appliquer V92 après V91, puis redéployer `tenant-courier-api`.


## Correctif V93 — intégrité des lots de tournée
Appliquer `20261210_corner69_v93_tour_payload_integrity.sql` après V92. Le RPC `tenant_courier_tour_replace` refuse désormais lui-même les commandes dupliquées, les suppressions dupliquées et les commandes simultanément retirées et réaffectées. Les verrous GPS/tournée et la purge GPS sur réaffectation sont conservés.


## Correctif V95 — lecture publique atomique des notes
La route `tracking-notes` appelle désormais `tenant_courier_tracking_notes_read_v95`. Le RPC prend le verrou boutique partagé avec l’insertion des notes, verrouille la commande pendant la vérification du hash de suivi et renvoie un agrégat ordonné limité aux 100 dernières notes. Les données exposées restent limitées au texte, à la date et au prénom du livreur. La fonction est exécutable uniquement par `service_role`. Appliquer la migration V95 après V93 puis redéployer `tenant-courier-api`.


## Correctif V96 — lecture transactionnelle de la tournée livreur
Appliquer `20261210_corner69_v96_atomic_courier_tour_read.sql` après V95, puis redéployer `tenant-courier-api`. L'action `tour` utilise désormais `tenant_courier_tour_read_v96` : le RPC revalide la session et le livreur actif sous verrou boutique, puis lit affectations, commandes, notes, géocodage et réglage GPS dans une requête SQL unique. Les droits d'affichage des montants et articles sont appliqués dans la réponse. La fonction est réservée à `service_role`. Valider impérativement en préproduction avec des tests concurrents de réaffectation, révocation, notes, statut de commande et réglage GPS avant production.


## Correctif V97 — sauvegarde atomique du géocodage livreur
L'action `geo` n'écrit plus directement dans `tenant_order_geo`. Elle appelle `tenant_courier_order_geo_save_v97`, qui partage le verrou boutique, revalide la session non expirée et le livreur actif, verrouille la commande et l'affectation, puis sauvegarde les coordonnées uniquement si l'affectation est toujours valide. Le RPC refuse les commandes hors livraison, annulées, archivées ou livrées depuis plus de 24 heures. Appliquer la migration V97 après V96 et redéployer `tenant-courier-api`.


## V98 — lectures commerçant atomiques des tournées et notes

Appliquer `supabase/migrations/20261210_corner69_v98_atomic_owner_tour_notes_read.sql` après V97, puis redéployer `tenant-courier-api`. La migration ajoute deux RPC internes accessibles uniquement à `service_role`. L'API Edge continue d'exiger un JWT valide et un membership `owner` actif avant l'appel. Vérifier en préproduction les lectures `tour-list` et `notes-list` pendant une réaffectation, une insertion de note et une modification/suppression de commande. La migration n'est pas exécutée automatiquement par le dépôt.


## Mise à jour V99 — transition de statut commerçant
Appliquer également `supabase/migrations/20261210_corner69_v99_atomic_owner_order_status.sql` après V98. Redéployer ensuite `tenant-business-api`. Cette migration sérialise les changements de statut commerçant avec le verrou GPS boutique et supprime la position live à la clôture de la commande. Ne pas considérer le lot validé avant les tests PostgreSQL de préproduction.

## Mise à jour V100 — audit statique du verrou partagé
V100 n'ajoute aucune migration SQL. Il ajoute un contrôle statique transversal des verrous utilisés par les opérations GPS, tournée, notes, sessions et statut. Exécuter `python3 tests/test-v100-gps-shared-lock-audit.py` dans le dépôt.

## Mise à jour V101 — index des clés étrangères livreur
Après V99, appliquer `supabase/migrations/20261210_corner69_v101_courier_fk_cascade_indexes.sql`. Cette migration ajoute les index `(boutique_id, courier_id)` sur `tenant_courier_sessions`, `tenant_order_notes` et `tenant_courier_live_positions`. Ils couvrent les clés étrangères vers `tenant_couriers` pour limiter les scans lors des contrôles et suppressions en cascade. Elle est additive et ne modifie aucune donnée. Vérifier les index et leurs plans avec `EXPLAIN (ANALYZE, BUFFERS)` en préproduction. V101 n'est pas considérée comme validée avant exécution réelle sur PostgreSQL.

## Mise à jour V102 — plage de position de tournée
Appliquer `supabase/migrations/20261210_corner69_v102_tour_position_constraint.sql` après V101. La migration bloque si des positions existantes sont hors plage `1..9999`. Ne pas corriger les données automatiquement ; examiner les tournées signalées avant de relancer.

## Mise à jour V103 — lien position GPS / affectation courante
Appliquer `supabase/migrations/20261210_corner69_v103_live_position_assignment_fk.sql` après V102. Elle ajoute une FK composite entre `(boutique_id, order_id, courier_id)` de la position live et l'affectation correspondante. Le précontrôle bloque les positions sans affectation exacte. La suppression de l'affectation purge ensuite la position GPS en cascade.

## Mise à jour V105 — unicité différée des positions de tournée
Appliquer `supabase/migrations/20261210_corner69_v105_tour_position_unique_deferred.sql` après V103. Elle interdit deux commandes à la même position pour un même livreur et une même boutique. La contrainte est `DEFERRABLE INITIALLY DEFERRED` afin que le RPC puisse permuter plusieurs positions dans une transaction sans collision temporaire. La migration bloque si des doublons préexistent ou si une contrainte homonyme a une définition différente. L’ajout peut verrouiller la table pendant le scan : planifier en période de faible activité. Tester impérativement les permutations et réaffectations en préproduction PostgreSQL avant validation.
