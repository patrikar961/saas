# CORNER69 V36 — architecture centrale multi-boutique (fondation)

## Décisions
- Un seul projet Supabase central pour toutes les boutiques.
- Un compte propriétaire par boutique (contrainte unique sur boutique et user).
- Sous-domaine CORNER69 automatique + domaine personnalisé facultatif.
- Tokens Telegram toujours chiffrés côté serveur et indépendants par boutique.

## Changements
- Migration `20261208_corner69_central_tenants_v36.sql` : memberships propriétaires, domaines, catalogue de templates versionnés et affectations.
- Les colonnes `supabase_url` et `supabase_publishable_key` historiques deviennent nullable et sont dépréciées.
- La console admin ne demande plus de projet Supabase client.
- La fonction admin invite le propriétaire via Supabase Auth, crée le sous-domaine et enregistre éventuellement un domaine personnalisé en attente de preuve DNS.
- Le résolveur public accepte un slug ou un domaine vérifié et ne renvoie aucun identifiant Supabase client.
- L'activation est refusée tant que le runtime central n'a pas été migré et validé.
- Le loader bloque explicitement les boutiques dont le runtime central est encore en préparation.

## Limites importantes
- V36 est une fondation de registre/identité/domaines/templates, pas encore le runtime métier multi-tenant.
- Les tables et RPC métier de `supabase/schema.sql` sont encore mono-boutique. Les exposer à plusieurs clients serait dangereux.
- La vérification DNS des domaines personnalisés et le routage DNS/TLS réel restent à développer.
- Le routage Telegram historique basé sur des webhooks de projets clients doit être adapté à la base centrale après migration métier.
- Aucun test réel Supabase Auth, SQL, Edge Function, DNS, TLS ou Telegram n'a été exécuté dans cet environnement.

Lire `AUDIT-PLAN-SUITE-V36.md` avant déploiement ou poursuite.
