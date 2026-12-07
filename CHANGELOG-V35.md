# CORNER69 V35 — contrôle préalable du projet client

## Objectif
Renforcer le parcours d'activation depuis la console administrateur. Le test Supabase précédent vérifiait seulement `/auth/v1/health`, ce qui ne prouvait pas que le schéma métier CORNER69 était installé.

## Changements
- Ajout de l'action authentifiée `verify_connection` à l'Edge Function `admin-boutiques`.
- Vérification en lecture seule de l'accessibilité des tables `produits`, `categories`, `reglages` et `avis` via la clé publique du projet client.
- Requêtes `select=id&limit=0` : aucune donnée métier n'est téléchargée.
- Délai maximal de 8 secondes par vérification.
- Le bouton « Tester la connexion Supabase » de la console utilise désormais ce contrôle serveur.
- Une activation (`statut=active`) est refusée si l'une des quatre tables est absente ou inaccessible ; le contrôle est rejoué au moment de l'enregistrement.
- Ajout de tests structurels dédiés et maintien des tests de régression précédents.

## Limites
- Ce préflight vérifie l'accessibilité de quatre tables, pas la validité complète de toutes les colonnes, RPC, politiques RLS, triggers, Edge Functions ou workflows.
- Une réponse 200 ne prouve pas qu'une commande peut être créée, suivie et traitée de bout en bout.
- Les vérifications nécessitent le déploiement de la nouvelle Edge Function pour être actives.
- Pas de test réel sur projet Supabase client dans cet environnement.
- Le modèle retenu reste un projet Supabase distinct par boutique. La V35 ne prétend pas fournir une isolation multi-tenant de plusieurs boutiques partageant une même base.
