# PRÉPARATION WHATSAPP BUSINESS (V123) — code préparé, NON activé

État : le site continue d'utiliser le lien WhatsApp pré-rempli (`wa.me`). Aucun envoi automatique WhatsApp n'est branché, aucune fonction déployée, aucune migration appliquée.

**V167 (en attendant Meta)** : après chaque changement d'étape, la gestion propose « 🟢 Prévenir … sur WhatsApp » (ou « par SMS » si le client l'a choisi) avec le message déjà écrit ; le commerçant touche « Envoyer ». Les clients Telegram sont prévenus automatiquement. Les modèles Meta à faire approuver devront reprendre ces textes (étape adaptée au mode : retrait, envoi, livraison).

## Fichiers préparés
- `supabase/prepared/whatsapp-cloud-api.ts` : envoi d'un modèle de message via l'API Cloud de Meta, normalisation du numéro.
- `supabase/prepared/20261210_corner69_v123_whatsapp_modes_PREPAREE.sql` : colonnes de mode (off / own / shared), identifiant de numéro et token chiffré.

## Prérequis côté Meta (à faire par l'utilisateur)
1. Compte Meta Business vérifié et application WhatsApp Business Platform.
2. Un numéro dédié (qui ne peut plus servir dans l'application WhatsApp classique).
3. Créer et faire approuver, en français, trois modèles : `corner69_commande_recue` ({{1}} référence, {{2}} total), `corner69_etape_commande` ({{1}} référence, {{2}} étape), `corner69_paiement_confirme` ({{1}} référence).
4. Un jeton d'accès permanent (utilisateur système) et l'identifiant du numéro (Phone number ID).

## Pour activer (plus tard)
1. Déplacer `whatsapp-cloud-api.ts` à côté de `notify.ts` dans `tenant-storefront-api` et `tenant-business-api`.
2. Appliquer la migration préparée.
3. Étendre `resolveBot` (mode whatsapp) et ajouter les appels aux mêmes points que Telegram (commande, déclaration de paiement, étapes), puis la section Réglages « Notifications WhatsApp » dans le tableau de bord.
4. Secrets : `PLATFORM_ENCRYPTION_KEY` (déjà utilisée pour Telegram), et pour le mode plateforme `WHATSAPP_SHARED_TOKEN`, `WHATSAPP_SHARED_PHONE_ID`.
5. Tester avec le numéro de test fourni par Meta avant toute mise en production.

## Règles à conserver
Jamais de code PCS ni de coordonnée de paiement dans un message ; un échec d'envoi ne doit jamais faire échouer une commande ; une notification ne part que si le client a choisi WhatsApp comme canal.
