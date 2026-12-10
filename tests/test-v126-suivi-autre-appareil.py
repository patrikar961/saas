"""V126 : suivi depuis un autre appareil (référence + téléphone), lecture seule, sans fuite."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
sf = L("supabase/functions/tenant-storefront-api/index.ts"); ad = L("docs/tenant-central-storefront.js"); app = L("docs/app.js"); n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
blk = sf.split('action === "track-by-phone") {')[1].split("Suivi client (référence + jeton)")[0]
ok('"track-by-phone"' in sf.split("includes(action)")[0].split("const action")[1] or '"track-by-phone"]' in sf, "action déclarée dans la liste blanche")
ok("/^[A-Z0-9]{8,16}$/" in blk and "digits.length < 9" in blk, "référence et téléphone (9 chiffres) validés")
ok(blk.count('"Suivi introuvable."') >= 2 and "slice(-9) !== digits" in blk, "même réponse pour commande inconnue et mauvais téléphone")
ok("codes_pcs" in blk and "delete c0.codes_pcs" in blk, "codes PCS jamais renvoyés")
ok("jeton" not in blk and "token" not in blk, "aucun jeton de suivi émis : l'accès reste en lecture seule")
ok("track-by-phone" in ad and "lecture_seule = true" in ad, "adaptateur : repli référence + téléphone sans jeton")
ok("formRetrouver" in app and "brancherRetrouver" in app and "if (!API.central) return" in app, "écran de suivi : formulaire réservé au mode central")
print("TOTAL", n, "contrôles OK")
