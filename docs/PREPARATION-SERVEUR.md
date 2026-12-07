# CORNER69 — Préparation du branchement serveur (sans activation)

## État volontaire de cette archive

Cette version reste une démonstration locale. `docs/config.js` doit conserver `URL_BASE = ""` et `CLE_PUBLIQUE = ""`. Dans cet état, `CORNER69_EN_LIGNE` reste faux : aucune connexion Supabase n'est activée par la configuration.

Ne renseignez pas ces valeurs pour une présentation client. Le branchement sera une opération distincte, après validation des migrations, des politiques RLS, des fonctions RPC/Edge Functions et des tests de sécurité.

## Préparation de l'environnement futur

À préparer dans le tableau de bord Supabase, sans copier de secrets dans le dépôt :

- un projet Supabase dédié à l'environnement de test ;
- l'URL du projet ;
- la clé publique `publishable` destinée au navigateur ;
- la clé `secret` / `service_role`, conservée exclusivement dans les secrets serveur ;
- le jeton Telegram, conservé exclusivement dans les secrets Edge Functions ;
- les domaines autorisés, politiques CORS et URL de retour nécessaires ;
- un jeu de données fictives, séparé de toute donnée client réelle.

## Ordre obligatoire avant activation

1. Revoir le schéma SQL et convertir l'isolation mono-boutique actuelle en véritable modèle multiboutique (`boutique_id` sur les données concernées).
2. Écrire et tester les politiques RLS pour clients, commerçants, agents et livreurs ; vérifier qu'une boutique ne peut jamais lire les données d'une autre.
3. Déplacer toutes les opérations privilégiées dans des fonctions serveur/RPC avec validation stricte, autorisation et journalisation.
4. Déployer les Edge Functions et stocker les secrets dans Supabase ; ne jamais les intégrer au JavaScript public.
5. Tester les webhooks avec signature, idempotence, erreurs, rejeu et événements en double.
6. Brancher un prestataire de paiement en environnement test uniquement ; vérifier le retour serveur avant toute évolution de commande.
7. Tester les parcours sur plusieurs comptes et appareils, puis effectuer une recette iPhone/Safari.
8. Seulement après validation, renseigner l'URL et la clé publique dans `docs/config.js`.

## Variables de configuration

| Variable | Où la conserver | Valeur actuelle |
|---|---|---|
| `URL_BASE` | `docs/config.js` | vide |
| `CLE_PUBLIQUE` | `docs/config.js` | vide |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret Edge Function uniquement | non configurée |
| `TELEGRAM_TOKEN` | Secret Edge Function uniquement | non configuré |
| `TELEGRAM_CHAT` | Secret serveur facultatif | non configuré |

## Limites à ne pas masquer

- `localStorage` est propre au navigateur et à l'origine : ce n'est pas une synchronisation.
- Les mots de passe et codes de démonstration sont publics et ne constituent pas une authentification.
- La présence de tables ou de fonctions SQL ne prouve pas qu'elles sont correctement sécurisées ni testées en production.
- La vérification d'identité, le paiement par carte et les notifications ne doivent pas être présentés comme opérationnels avant recette bout en bout.

## Démonstration locale

Depuis le dossier `docs`, servir les fichiers en HTTP (par exemple `python3 -m http.server 8000`) puis ouvrir `/lancer.html`. Éviter `file://`, qui peut empêcher certains comportements du navigateur. Les espaces client, commerçant, livreur et réglages doivent être testés dans le même navigateur pour partager les données de démonstration.
