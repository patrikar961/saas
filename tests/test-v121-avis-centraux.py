"""V121 : avis clients en central (contrôles statiques)."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def lire(p): return open(os.path.join(R, p), encoding="utf-8").read()
sql = lire("supabase/migrations/20261210_corner69_v121_central_reviews.sql")
sf = lire("supabase/functions/tenant-storefront-api/index.ts")
cs = lire("docs/tenant-central-storefront.js"); gs = lire("docs/tenant-central-gestion.js"); app = lire("docs/app.js")
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("o.statut <> 'livree'" in sql and "suivi_hash = p_token_hash" in sql, "SQL : avis réservé à une commande livrée, authentifiée par jeton")
ok("already_reviewed" in sql and "'statut', 'en_attente'" in sql, "SQL : un avis par commande, créé en attente de modération")
ok("to service_role" in sql and "from public, anon, authenticated" in sql, "SQL : fonction réservée au service_role")
ok('"leave-review"' in sf and '"donnees->>statut", "publie"' in sf, "Edge : dépôt d'avis, seuls les avis publiés sont exposés")
ok('appeler("leave-review"' in cs and "d.avis" in cs, "vitrine centrale : lecture et dépôt d'avis branchés")
ok("toggle-review" in gs, "gestion centrale : bouton Publier / Masquer")
ok("Réservé aux clients dont la commande a été livrée" in app, "app : formulaire d'avis expliqué en central")
ok(os.path.exists(os.path.join(R, "tests/e2e/e2e-central-avis-v121.js")), "E2E V121 présent")
print("TOTAL", n, "contrôles OK")
