# CORNER69 — note de reprise du chantier GPS (V76)

## Ordre de travail
Le GPS livreur reste le seul chantier actif. Les médias V74 et le checkout sont en pause. Aucun autre chantier ne doit être commencé avant la clôture GPS.

## Règles fonctionnelles non négociables
- GPS client facultatif et OFF par défaut.
- Seul le commerçant active/désactive le suivi pour sa boutique ; réglage isolé par boutique.
- Le livreur est informé, clique volontairement et autorise la géolocalisation.
- Le client ne voit une position que si le réglage de sa boutique est ON, avec un jeton de suivi valide, pour une commande en route.
- Le livreur ne transmet que pour les commandes qui lui sont affectées.
- Le partage s'arrête à la demande du livreur, à la révocation commerçant et lorsque la page passe en arrière-plan. Pas de suivi en arrière-plan.
- Les positions expirent après deux minutes et sont purgées à désactivation et à la fin de livraison.

## État du code confirmé jusqu'à V76
- V63 : table dédiée `tenant_courier_live_positions`, accès service-role uniquement.
- V64 : cycle de vie navigateur, arrêt du watch et arrêt de partage.
- V65 : compatibilité des anciens formats de réglages.
- V66 : carte client Leaflet et rafraîchissement périodique.
- V67 : priorité au OFF explicite et purge quand le commerçant désactive.
- V68 : purge à fin de commande et suppression des positions expirées lors de leur lecture.
- V69 : fonction SQL de purge périodique si `pg_cron` existe déjà.
- V70 : sauvegarde atomique des réglages et purge GPS.
- V75 : information explicite du livreur et consentement par action volontaire.
- V76 : callbacks GPS invalidés après arrêt et transmissions en file ; la purge serveur est demandée après la fin des envois déjà engagés.

## Résultats des tests locaux
- 111/111 contrôles GPS ciblés réussis.
- 40 tests Python du dépôt réussis ; la recette HTTP nécessitant des secrets Supabase n'a pas été lancée.
- 8/8 tests JavaScript autonomes réussis ; le test navigateur Playwright n'a pas été lancé.
- Syntaxe de 24/24 scripts JavaScript contrôlée.

## Étapes restantes pour clôturer le GPS
1. Revue finale des migrations V63, V69 et V70 et de `tenant-courier-api`.
2. Appliquer les migrations en préproduction dans l'ordre puis redéployer l'Edge Function.
3. Recette avec deux boutiques et deux livreurs pour prouver l'isolation du réglage et des positions.
4. Recette sur téléphone réel : OFF par défaut, ON commerçant, consentement, transmission sur commande affectée, arrêt manuel, onglet masqué, désactivation commerçant, livraison terminée.
5. Vérifier la purge à deux minutes et le job `pg_cron` ; définir un planificateur serveur si l'extension n'est pas disponible.
6. Corriger tout écart observé et refaire les tests avant de clôturer.

## Limites
Aucune migration ni Edge Function n'a été déployée. Aucun test sur un téléphone réel n'a été effectué. La fermeture brutale ou la perte réseau peut retarder la demande de purge ; l'expiration et la purge périodique côté serveur restent indispensables.
