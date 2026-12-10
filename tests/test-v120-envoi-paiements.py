"""V120 : envoi de colis et paiements déclaratifs en central (contrôles statiques)."""
import os, re, sys
R = os.path.join(os.path.dirname(__file__), "..")
def lire(p): return open(os.path.join(R, p), encoding="utf-8").read()
sql = lire("supabase/migrations/20261210_corner69_v120_envoi_paiements_declaratifs.sql")
sf = lire("supabase/functions/tenant-storefront-api/index.ts")
bz = lire("supabase/functions/tenant-business-api/index.ts")
gs = lire("docs/tenant-central-gestion.js")
cs = lire("docs/tenant-central-storefront.js")
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("p_paiement not in ('especes','crypto','pcs','virement')" in sql and "(p_mode = 'envoi') <> (p_paiement <> 'especes')" in sql, "SQL : envoi = paiement déclaratif, jamais espèces ; autres modes = espèces")
ok("payment_required" in sql and "before update of statut" in sql, "SQL : rien ne part (expédiée / livrée) sans paiement reçu")
ok(re.search(r"declare_payment_v120.*for update", sql, re.S) is not None and "suivi_hash = p_token_hash" in sql, "SQL : déclaration verrouillée et authentifiée par jeton")
ok(sql.count("to service_role") >= 1 and "revoke all on function public.%s from public, anon, authenticated" in sql, "SQL : fonctions réservées au service_role")
ok('"declare-payment"' in sf and "codes_pcs" in sf and "delete cl.codes_pcs" in sf, "storefront : déclaration exposée, codes PCS jamais renvoyés")
ok('envoi: open("envoi", false) && livOk' in sf, "storefront : envoi public seulement si ouvert et frais configurés")
ok('"set-payment"' in bz and '"pcs-codes"' in bz and "payment_required" in bz, "business : validation du paiement, codes PCS sur demande, message de refus")
ok("delete c.codes_pcs" in bz, "business : les codes PCS ne sont pas dans la liste des commandes")
ok("set-payment" in gs and "show-pcs" in gs and "c46-r-crypto-adresse" in gs, "gestion centrale : confirmation du paiement, codes PCS, coordonnées de règlement")
ok('appeler("declare-payment"' in cs and "r.reglement" in cs, "vitrine centrale : déclaration branchée et coordonnées de règlement exposées")
ok(os.path.exists(os.path.join(R, "tests/e2e/e2e-central-envoi-v120.js")) and os.path.exists(os.path.join(R, "tests/e2e/e2e-central-theme-v120.js")), "E2E V120 présents")
print("TOTAL", n, "contrôles OK")
