# Suivi du chantier GPS — V88

## Chantier
Sécurisation de la lecture publique de la position du livreur.

## Problème corrigé
Avant V88, l'Edge Function lisait le statut/jeton de la commande, lisait ensuite le réglage GPS, puis lisait la position via des requêtes REST séparées. Le OFF du commerçant pouvait se produire entre le contrôle du réglage et la lecture de la position.

## Correction
- RPC `tenant_courier_tracking_gps_read_v88` sous verrou advisory boutique `70070`.
- Contrôle du hash du jeton, du réglage GPS et du statut de commande dans la même transaction.
- Lecture/purge de la position sous le même verrou.
- Position renvoyée seulement si son horodatage est compris entre maintenant et les 120 dernières secondes.
- RPC exécutable uniquement par `service_role`.

## Tests effectués
- V88 : 14/14 contrôles statiques ciblés.

## À faire
- Appliquer V88 en préproduction après revue SQL.
- Tester simultanément polling client et bascule OFF.
- Tester jeton invalide, commande non expédiée, commande terminale, position expirée et horodatage futur.
- Redéployer `tenant-courier-api` puis tester sur deux boutiques et téléphones réels.

Aucun déploiement ni test PostgreSQL réel n'a été effectué.
