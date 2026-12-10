# CORNER69 — note de reprise du chantier GPS (V75)

## Ordre de travail
Le GPS est le chantier actif prioritaire. Le chantier médias V74 est mis en pause et ne doit pas recevoir de nouvelles modifications avant clôture et recette GPS.

## Règles fonctionnelles non négociables
- GPS client facultatif et OFF par défaut.
- Seul le commerçant active/désactive le suivi pour sa boutique.
- Le réglage est isolé par boutique.
- Le livreur doit être informé et doit lancer volontairement le partage, puis autoriser la géolocalisation.
- Le client ne voit une position que si le réglage de sa boutique est ON, avec un jeton de suivi valide, pour une commande en route.
- Le livreur ne transmet que pour les commandes qui lui sont affectées.
- Le partage s'arrête lorsque la page passe en arrière-plan ou que le livreur l'arrête. Pas de suivi en arrière-plan.
- Les positions expirent après 2 minutes et doivent être purgées à désactivation et à la fin de livraison.

## État confirmé jusqu'à V74
- V63 : table dédiée `tenant_courier_live_positions`, accès service-role uniquement.
- V64 : cycle de vie navigateur, arrêt du watch et arrêt de partage.
- V65 : compatibilité des anciens formats de réglages.
- V66 : carte client Leaflet et rafraîchissement périodique.
- V67 : priorité au OFF explicite et purge quand le commerçant désactive.
- V68 : purge à fin de commande et suppression des positions expirées lors de leur lecture.
- V69 : fonction SQL de purge périodique si `pg_cron` existe déjà.
- V70 : sauvegarde atomique des réglages et purge GPS.
- V75 : information persistante du livreur sur l'activation du GPS, la nécessité de son action et la portée du partage.

## V75 réellement modifié
- `docs/livreur-map.js` : notice de consentement et correction du commentaire technique obsolète.
- `tests/test-v75-gps-courier-notice.py` : contrôles ciblés.
- `CHANGELOG-V75.md`, `RAPPORT-TESTS-V75.md`.

## À faire pour terminer GPS — dans cet ordre
1. Revue des migrations V63, V69 et V70 et de l'Edge Function `tenant-courier-api`.
2. Appliquer les migrations en préproduction, dans l'ordre, puis redéployer l'Edge Function.
3. Recette avec deux boutiques pour prouver l'isolation du réglage et des positions.
4. Recette sur téléphone réel : OFF par défaut, ON commerçant, information livreur, clic volontaire, permission navigateur, transmission uniquement sur livraison affectée, arrêt manuel, onglet masqué, désactivation commerçant, livraison terminée.
5. Vérifier la purge à 2 minutes et le job `pg_cron` (ou définir un planificateur serveur si absent).
6. Corriger tout écart observé et refaire les tests avant de clôturer GPS.

## Hors périmètre de cette reprise
- Aucun développement média supplémentaire.
- Aucun développement checkout.
- Aucun déploiement Supabase automatique.
- Aucun suivi GPS en arrière-plan.
