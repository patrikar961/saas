# CORNER69 — V31

Date : 7 décembre 2026
Base : V30.

## Administration plateforme
- Création d'une console indépendante `docs/admin.html`.
- Authentification par Supabase Auth et liste d'autorisation serveur `ADMIN_USER_IDS`.
- Gestion centralisée des fiches boutiques et des clés publiques Supabase.
- Test de disponibilité du projet Supabase client.
- Vérification du bot Telegram via `getMe` et chiffrement AES-256-GCM du token dans l'Edge Function avant stockage.
- Ajout de la migration `platform_boutiques`, RLS activé et accès directs anon/authenticated révoqués.
- Ajout du guide `ADMIN-PLATEFORME.md`.
- Correction du chargement en double de `template-design.js` dans `reglages.html`.

## Limites
Le registre admin est une première brique : l'application des connexions par boutique dans les pages du site, le résolveur de slug/domaine, le schéma métier multi-tenant, les politiques RLS par boutique et le routage des notifications Telegram par bot restent à développer. Ne pas mettre en production avant ces étapes.
