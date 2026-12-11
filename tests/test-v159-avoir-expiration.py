#!/usr/bin/env python3
"""V159 : durée de validité de l'avoir de parrainage, choisie par le commerçant.
Contrôles statiques : migration additive, contrat serveur conservé, API et écrans reliés."""
import pathlib, re, sys

R = pathlib.Path(__file__).resolve().parent.parent
mig = (R / "supabase/migrations/20261211_corner69_v159_avoir_expiration.sql").read_text()
api = (R / "supabase/functions/tenant-storefront-api/index.ts").read_text()
ges = (R / "docs/tenant-central-gestion.js").read_text()
app = (R / "docs/app.js").read_text()
cen = (R / "docs/tenant-central-storefront.js").read_text()
n = 0
def ok(cond, msg):
    global n
    if not cond:
        print("ECHEC —", msg); sys.exit(1)
    n += 1; print("OK —", msg)

ok("add column if not exists expire_le timestamptz" in mig, "colonne d'expiration ajoutée de façon additive et rejouable")
ok(not re.search(r"\b(drop table|drop column|truncate|delete from)\b", mig, re.I), "aucune suppression de données ni de colonne")
ok("tenant_referral_credit_balance_v130(p_boutique_id uuid, p_key text) returns numeric" in mig, "signature du solde V130 inchangée (création de commande non modifiée)")
ok("tenant_storefront_order_create_v124" not in mig, "la fonction de création de commande n'est pas réécrite")
ok("pg_advisory_xact_lock" not in mig, "le verrou anti double dépense reste celui de la commande")
ok("v_exp[j] > r.cree_le" in mig and "v_exp[j] > now()" in mig, "un gain expiré n'est ni consommé ni compté")
ok("x.type = case when l.type = 'usage' then 'remboursement' else 'usage' end" in mig, "une commande annulée et remboursée est neutre")
ok("'avoir', (v_st->>'solde')::numeric" in mig and "'avoir_expire_le'" in mig, "« Mon code » garde le champ avoir et ajoute l'expiration")
ok("make_interval(days => v_jours)" in mig and "least((p_set->'parrainage'->>'avoir_jours')::int, 3650)" in mig, "expiration fixée au moment du gain, bornée à 10 ans")
ok("from public, anon, authenticated" in mig and "to service_role" in mig, "droits : uniquement le service serveur")
ok("avoir_jours: Math.min(3650, Math.trunc(n(p.avoir_jours)))" in api, "la vitrine reçoit la durée (liste blanche, bornée)")
ok('avoir_expire_le: typeof r.avoir_expire_le === "string"' in api, "l'API transmet la date limite")
ok("avoir_expire_le: d.avoir_expire_le || null" in cen, "le client central relaie la date limite")
ok('id="c46-r-p-jours"' in ges and "avoir_jours: Math.min(3650, Math.trunc(num46(\"c46-r-p-jours\")))" in ges, "réglage dans la gestion, enregistré et borné")
ok('["0", "Sans limite de durée"]' in ges, "« Sans limite » proposé (comportement d'avant)")
ok("function expirationAvoir(m)" in app and "expirationAvoir(ETAT.monCode)" in app, "la vitrine affiche la date limite au client")
print(f"\nTOTAL {n} contrôles OK")
