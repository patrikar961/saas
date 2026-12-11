#!/usr/bin/env python3
"""V163 : codes de parrainage « STV-XXXXX » (marque ShopTavitrine) ; les anciens « C69- » restent acceptés."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent
mig = (R / "supabase/migrations/20261211_corner69_v163_parrainage_stv.sql").read_text()
api = (R / "supabase/functions/tenant-storefront-api/index.ts").read_text()
app = (R / "docs/app.js").read_text()
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("v_code := 'STV-' ||" in mig, "les nouveaux codes commencent par STV-")
ok(mig.count("'^(STV|C69)-[A-Z0-9]{5}$'") >= 2, "vérification et contrainte de table acceptent STV- et C69-")
ok("drop constraint if exists tenant_referral_codes_code_check" in mig, "contrainte remplacée de façon rejouable")
ok("/^(STV|C69)-[A-Z0-9]{5}$/" in api, "l'API vitrine accepte les deux préfixes")
ok('placeholder="STV-XXXXX"' in app and 'return "STV-" + s2;' in app and "C69-" not in app, "plus aucun « C69- » visible dans la vitrine")
print(f"\nTOTAL {n} contrôles OK")
