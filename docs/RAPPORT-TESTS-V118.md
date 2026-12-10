# RAPPORT DE TESTS V118

## Exécutés et réussis (sandbox, sans réseau)
- 80 suites Python + 11 suites Node : toutes passent. `node --check` sur tous les `docs/*.js`.
- Nouveau : `tests/test-v118-storefront-central.py` (25 contrôles statiques : SQL, Edge Function, adaptateur, app.js, loader).
- Nouveau : `tests/e2e/e2e-central-storefront-v118.js` (16 contrôles navigateur Playwright, faux serveur central) : garde V58 levée, produits du serveur seulement, aucun produit de démo (même catalogue vide), « Épuisé » unique, aucun prix/frais/total/boutique_id envoyé, clé d'idempotence, jeton conservé, aucun appel REST/RPC historique, suivi par jeton, libellé du paiement en espèces, réponse perdue puis nouvel essai = une seule commande, refus serveur expliqué.
- Autres E2E (v113, v114, v115 ×3, v116) : toujours verts.
- `test-v58` et `test-v71` réécrits : ils vérifiaient la fermeture du checkout ; ils vérifient maintenant que la vitrine centrale passe uniquement par le module tenant-aware.

## Recette SQL réelle sur la production (transaction annulée, base inchangée : 0 commande, 0 produit, 0 réglage ensuite)
Commande normale (2 × 12,50 + 3,50 de frais = 28,50) ; rejeu avec la même clé (même commande, pas de second décrément) ; stock insuffisant (refus, disponible = 1) ; panier mixte avec 2e ligne en rupture (refus ET stock de la 1re ligne intact) ; variante obligatoire ; prix client ignoré (variante 25 × 2 = 50) ; quantité 0 refusée ; envoi refusé ; annulation restitue le stock (1 → 3). Ce test a révélé une double restitution possible (annulée → archivée → annulée), corrigée par la migration V118b (la séquence n'est pas permise par l'API, mais le trigger est maintenant robuste).

## NON VÉRIFIÉ
- Aucun appel HTTP réel aux 4 Edge Functions (pas de réseau ici). On ne sait donc pas si `COURIER_SECRET_PEPPER` est bien lu, ni si `ADMIN_ORIGIN` correspond à l'adresse du site, ni si CORS fonctionne depuis le vrai site.
- La boutique `gazier` est toujours `brouillon` / `migration_pending` : la vitrine ne peut pas s'ouvrir pour elle tant qu'elle n'est pas activée. Je ne l'ai pas modifiée.
- Concurrence réelle (deux commandes simultanées sur le dernier article) : non exécutée. Le verrou boutique et le `for update` la couvrent par construction, pas par mesure.
- Rien testé sur iPhone, avec un vrai GPS, de vraies notifications ni la carte Leaflet/OSM (hors ligne).
- `recette-http-v48-2.py` non exécuté.
- Les fonctions SQL `gestion_reglages*` ne sont pas dans le dépôt.
- Alerte Supabase : « Leaked password protection » désactivée (Authentication, réglage manuel).
