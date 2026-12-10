"""V128 : limitation de débit serveur (suivi par téléphone, codes de parrainage) + aperçu du studio."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
sql = L("supabase/migrations/20261210_corner69_v128_rate_limits.sql"); sf = L("supabase/functions/tenant-storefront-api/index.ts"); g = L("docs/tenant-central-gestion.js"); n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("force row level security" in sql and "to service_role" in sql and "to anon" not in sql, "table de compteurs réservée au service_role")
ok("window_start < now() - make_interval" in sql and "r.hits + 1" in sql, "fenêtre fixe qui se réarme")
blk = sf.split('action === "track-by-phone") {')[1].split("Suivi client (référence + jeton)")[0]
ok('"tp:ip:"' in blk and '"tp:ref:"' in blk and "429" in blk, "suivi par téléphone limité par IP et par référence (429)")
ok('"vr:"' in sf.split('action === "verify-referral") {')[1][:300], "vérification des codes de parrainage limitée par IP")
ok("return true; }" in sf.split("async function limite")[1][:500], "en cas d'erreur du limiteur la boutique n'est jamais coupée")
ok("function majApercuStudio" in g and "surFormStudio" in g and "majApercuStudio();" in g, "aperçu en direct du studio relié au formulaire")
print("TOTAL", n, "contrôles OK")
