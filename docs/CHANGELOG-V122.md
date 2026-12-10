# CHANGELOG V122 — notifications Telegram par boutique, deux modes

- Mode par boutique (`platform_boutiques.telegram_mode`) : `off`, `own` (bot propre : token chiffré par PLATFORM_ENCRYPTION_KEY, chat de la boutique) ou `shared` (bot de la plateforme : secret TELEGRAM_SHARED_TOKEN, chat lié par code). `telegram_shared_allowed` permet à la plateforme d'interdire le bot partagé à une boutique (par SQL). Migration `20261210_corner69_v122_telegram_modes.sql` appliquée en production : les boutiques ayant déjà un bot propre actif passent en `own`.
- Table `platform_telegram_links` : codes de liaison à usage unique, 15 minutes, fermée (service_role).
- Envoi direct depuis les fonctions (sans webhook de base de données, pg_net absent) via `notify.ts` : nouvelle commande, paiement déclaré (boutique) ; confirmation de réception, étapes confirmée / préparée / expédiée / livrée / annulée, paiement confirmé (client qui a choisi Telegram). Jamais bloquant pour la commande, jamais de code PCS ni de coordonnée de paiement dans un message.
- `tenant-business-api` v17 : ressource `telegram` (get / save / link-code / test), propriétaire uniquement ; le token n'est jamais renvoyé (« enregistré ✓ »).
- `tenant-storefront-api` v4 : alertes à la création de commande et à la déclaration de paiement.
- `telegram-link` v1 (nouvelle) : webhook du bot partagé, secret `X-Telegram-Bot-Api-Secret-Token`, `/start CODE` lie le chat à la boutique.
- Tableau de bord central, Réglages : section Notifications Telegram (mode, chat, token, code de liaison, message de test). Cache `?v=122`.

## Mise en route côté plateforme
- Bot propre : il faut le secret `PLATFORM_ENCRYPTION_KEY` (32 octets en base64). Sans lui, la saisie d'un token est refusée avec un message clair.
- Bot partagé (facultatif) : secrets `TELEGRAM_SHARED_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (≥ 16 caractères), `TELEGRAM_SHARED_BOT_USERNAME` (nom du bot sans @) ; puis une fois : ouvrir `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/telegram-link&secret_token=<TELEGRAM_WEBHOOK_SECRET>`.

## Tests
`tests/test-v122-telegram-modes.py` (10 contrôles). NON VÉRIFIÉ : envois réels à Telegram (pas de réseau dans l'environnement de travail), liaison par code, déchiffrement du token en production.
## Limites
- L'ancienne fonction `notify` et `telegram-router` (table historique `commandes`) restent non déployées et ne servent plus au central.
- L'interrupteur par boutique `telegram_shared_allowed` se règle en SQL (pas encore dans la console admin).
