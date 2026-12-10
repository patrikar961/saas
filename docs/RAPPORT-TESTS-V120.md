# RAPPORT DE TESTS V120
- Python : 83 suites OK (hors `recette-http-v48-2.py`, qui exige SUPABASE_URL et une clé, et un accès réseau).
- Node : 11 suites OK.
- E2E navigateur (Playwright) : 10 suites OK (envoi-v120 9, theme-v120 5, central-settings-v116 12, central-storefront-v118 16, checkout-channel-v115 8, design-apply-v119 9, livreur-gps-v115 10, settings-v113 10, settings-v114 10, tracking-coherence-v115 10).
- Recette SQL en production (transaction annulée) : OK, voir CHANGELOG-V120.md.
- NON VÉRIFIÉ : appels HTTP réels aux Edge Functions déployées, ADMIN_ORIGIN, iPhone, GPS réel, notifications réelles, Leaflet.
