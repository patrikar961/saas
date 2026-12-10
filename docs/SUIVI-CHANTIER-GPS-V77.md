# CORNER69 — note de reprise du chantier GPS (V77)

## Ordre de travail
Le GPS livreur reste le seul chantier actif. Médias V74 et checkout restent en pause.

## Avancée V77
- V76 corrigeait la course navigateur : callback GPS obsolète ignoré et envois déjà engagés attendus avant la demande de purge.
- La revue V77 a révélé une seconde course, cette fois côté serveur : `geo-live` pouvait lire le réglage ON, puis effectuer son upsert après que la sauvegarde OFF ait purgé les positions.
- V77 ajoute `tenant_courier_gps_live_save`, qui prend le même verrou advisory par boutique que `tenant_settings_save_atomic` (V70).
- Sous ce verrou, le RPC relit le réglage, contrôle le statut de la commande et son affectation au livreur, puis écrit ou refuse la position.
- `tenant-courier-api` utilise maintenant ce RPC au lieu d'un upsert direct.
- L'arrêt explicite du livreur passe également par `tenant_courier_gps_live_stop`, qui prend le même verrou avant la purge ; un envoi concurrent ne peut donc pas réapparaître après le stop.

## Migrations / déploiement
Ordre requis : V63, V69, V70, V77. Aucun déploiement n'a été effectué. V77 dépend de `tenant_setting_gps_enabled` créé en V70.

## Résultats de tests locaux
- V76 navigateur : 8/8 contrôles anti-course réussis.
- V77 serveur : 14/14 contrôles statiques réussis.
- Suite Python : 41/41 scripts réussis (hors recette HTTP nécessitant Supabase).
- JavaScript autonome : 8/8 scripts réussis.
- Syntaxe JavaScript : 24/24 fichiers valides.
- Détail : `RAPPORT-TESTS-V77.md`.

## Vérifications restantes
1. Les tests statiques et de syntaxe locaux sont exécutés ; les rejouer après toute modification.
2. Revoir les interactions concurrentes OFF/geo-live sur une vraie préproduction Supabase.
3. Vérifier le refus d'une commande non affectée, non expédiée, et d'une boutique GPS OFF.
4. Tester l'isolation entre deux boutiques et deux livreurs.
5. Tester sur téléphone réel : consentement, arrêt manuel, onglet masqué, désactivation commerçant, livraison terminée et perte réseau.
6. Vérifier `pg_cron` ou installer un planificateur serveur pour la purge périodique.

## Limites connues
Pas de déploiement Supabase, pas de credentials de préproduction et pas de téléphone réel testés dans ce chantier. La fermeture brutale ou la perte réseau peut empêcher la purge immédiate ; l'expiration à deux minutes et la purge périodique restent le filet de sécurité.
