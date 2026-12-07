# CORNER69 — V33

Base : V32.

## Routage Telegram central par boutique
- Ajout de `telegram-router`, Edge Function centrale pour les notifications Telegram des boutiques clientes.
- Authentification par secret webhook aléatoire et distinct pour chaque slug ; seul son hash SHA-256 est stocké dans le registre central. Le slug est transmis par en-tête `x-corner69-store`, compatible avec le payload standard du Database Webhook Supabase.
- Vérification serveur du statut actif et du bot activé avant envoi.
- Déchiffrement AES-256-GCM du token uniquement côté serveur avec `PLATFORM_ENCRYPTION_KEY`.
- Notification des nouvelles commandes vers le Chat ID commerçant configuré dans l'administration.
- Notification d'étape au client lorsque `telegram_id` est présent et que l'étape change.
- Aucun token ou secret webhook renvoyé par le résolveur public.
- Ajout du champ Chat ID Telegram dans la console administrateur.
- La sauvegarde d'une fiche fait tourner le secret webhook ; il est affiché une seule fois.

## Limites
- Migration centrale à exécuter et fonctions à redéployer.
- Database Webhook à configurer dans chaque projet client avec le slug et le secret affiché lors de la sauvegarde.
- Le routage Telegram n'est pas certifié avant test réel sur bots et projets Supabase de recette.
- L'isolation RLS métier, le routage de toutes les notifications historiques, les domaines personnalisés et la recette navigateur multi-boutiques restent ouverts.
