"""V125 : le livreur central prévient la boutique et le client (Telegram), sans jamais bloquer."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
c = L("supabase/functions/tenant-courier-api/index.ts"); n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok('from "./notify.ts"' in c and "notifyOwner(db, bid" in c, "le livreur prévient la boutique")
ok('cl.contact_canal === "telegram"' in c and "notifyClient(db, bid" in c, "le client est prévenu seulement s'il a choisi Telegram")
ok("Promise.race([Promise.allSettled(alertes)" in c, "alertes non bloquantes (4,5 s max)")
ok(c.index("tenant_courier_order_mark_v90") < c.index("notifyOwner(db, bid"), "alerte envoyée après la transition atomique réussie")
ok(L("supabase/functions/tenant-courier-api/notify.ts") == L("supabase/functions/tenant-storefront-api/notify.ts"), "notify.ts identique aux autres fonctions")
ok("codes_pcs" not in c.split("notifyOwner(db, bid")[1][:600], "aucun secret de paiement dans les alertes")
print("TOTAL", n, "contrôles OK")
