# RAPPORT DE TESTS V128
- Recette SQL en production (transaction annulée) : 3 appels autorisés, 4e refusé, clés indépendantes, fenêtre réarmée (hits=1).
- Test statique V128 : 6/6. E2E studio : 11/11 (aperçu).
- Régression : Python 90 fichiers, Node 11, E2E 14, 0 échec. TypeScript : 0 diagnostic.
- NON VÉRIFIÉ : appels HTTP réels vers la fonction déployée (pas de réseau), l'IP réelle vue derrière le proxy Supabase, iPhone, notifications réelles.
