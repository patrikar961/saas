# RAPPORT DE TESTS V119
- 81 suites Python : OK. Seule `recette-http-v48-2.py` ne tourne pas ici (exige SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY, pas de réseau).
- 11 suites Node : OK.
- 8 E2E navigateur (Playwright) : OK (central-settings-v116 12, central-storefront-v118 16, checkout-channel-v115 8, design-apply-v119 9, livreur-gps-v115 10, settings-v113 10, settings-v114 10, tracking-coherence-v115 10).
- NON VÉRIFIÉ : appels HTTP réels aux Edge Functions déployées, iPhone, GPS réel, notifications réelles, carte Leaflet.
