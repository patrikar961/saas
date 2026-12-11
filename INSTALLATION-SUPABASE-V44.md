# ShopTavitrine — installation Supabase et mise en service contrôlée

> **État : guide de préparation, pas une autorisation de mise en production.**
> Le dépôt contient des migrations centrales sélectionnées, mais ne contient pas l'ensemble des migrations intermédiaires historiques. Ne pas appliquer ce dépôt seul sur une base vierge en supposant qu'il reconstruit toute l'application.

## 1. Prérequis

- Un projet Supabase dédié à ShopTavitrine.
- Un environnement de préproduction distinct de toute boutique en production.
- Les clés publiques configurées dans la configuration publique du site.
- Les secrets privilégiés uniquement dans les secrets Supabase / Edge Functions. **Aucune `service_role`, clé privée ou clé Telegram ne doit être intégrée à `docs/*.js`, au HTML ou au dépôt public.**
- Un compte propriétaire de test et un compte non propriétaire pour vérifier les refus d'accès.

## 2. Ordre des migrations centrales connues

Les fichiers présents dans `supabase/migrations/` couvrent plusieurs étapes de la plateforme : fondation de vérification, registre central V36, cœur métier multi-tenant V42, idempotence Telegram, routeur Telegram, administration de plateforme et modules métier V48.

Cet ordre indicatif ne constitue pas un historique complet et ne remplace pas l'inventaire des migrations déjà appliquées sur le projet Supabase cible. Avant toute application, comparer la table `supabase_migrations.schema_migrations` avec les fichiers réellement disponibles et vérifier les dépendances SQL.

Le dépôt **ne contient pas l'ensemble des migrations intermédiaires** attendues par toutes les versions historiques de l'application. Sur une base Supabase **vierge**, ne pas lancer les migrations isolément en espérant obtenir un schéma complet : reconstruire d'abord la chaîne complète et validée.

## 3. Edge Functions

Fonctions versionnées dans ce dépôt :

- `admin-boutiques`
- `boutique-resolve`
- `tenant-business-api`
- `tenant-owner-accept`
- `telegram-router`
- `notify`

Vérifier leurs variables d'environnement, leurs politiques JWT et leurs dépendances avant déploiement. Conserver la vérification JWT activée, sauf pour un webhook dont l'authentification est explicitement réalisée par un secret dédié dans le code.

## 4. Recette obligatoire en préproduction

Avant toute mise en service :

1. Vérifier les migrations réellement appliquées et l'absence de dérive du schéma.
2. Vérifier les politiques RLS et les privilèges des rôles `anon` et `authenticated`.
3. Tester un propriétaire autorisé, un utilisateur non membre et un utilisateur d'une autre boutique.
4. Tester le résolveur avec un slug valide, un domaine non vérifié et un runtime non prêt.
5. Tester les opérations de lecture et d'écriture sur chaque ressource métier, avec deux boutiques distinctes.
6. Tester les notifications Telegram et leur idempotence sans exposer de jeton côté navigateur.
7. Exécuter les tests statiques et la recette HTTP avec des comptes de test dédiés.
8. Vérifier les journaux Edge Functions et Postgres après les tests.

La recette HTTP exige `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY`, ainsi que les JWT des comptes de test décrits dans le script. Sans ces variables, elle ne peut pas être exécutée ; ne pas remplacer ce contrôle par une affirmation de réussite.

## 5. Activation du runtime

ne passe aucun `central_runtime_status` à `ready` tant que les migrations, les fonctions, la configuration, les domaines, les tests d'isolation et les parcours métier ne sont pas validés. Le runtime central doit rester bloqué tant que cette recette n'est pas entièrement concluante.

## 6. Mise en production

Après validation de la préproduction seulement : planifier une sauvegarde, une fenêtre de déploiement, un plan de retour arrière et une vérification post-déploiement. Ne jamais tester une migration destructive directement sur la base de production.
