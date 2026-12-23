"""Test V305 : une boutique créée depuis l'administration naît « ready » (runtime central), comme une inscription
autonome ; la règle d'activation (refus si le runtime n'est pas prêt) reste en place pour les boutiques existantes ;
l'adresse refusée par l'inscription est tracée pour le diagnostic."""
import os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
adm = open(os.path.join(R, "supabase/functions/admin-boutiques/index.ts"), encoding="utf-8").read()
sig = open(os.path.join(R, "supabase/functions/platform-signup/index.ts"), encoding="utf-8").read()
n = 0
def ok(c, t):
    global n
    if not c: print("ECHEC — " + t); sys.exit(1)
    n += 1; print("OK — " + t)
ok('if (!existing) row.central_runtime_status = "ready";' in adm, "nouvelle boutique créée par l'admin : runtime central « ready »")
i_row, i_up = adm.index('if (!existing) row.central_runtime_status = "ready";'), adm.index('.upsert(row, { onConflict: "slug" })')
ok(i_row < i_up, "réglé avant l'enregistrement")
ok(re.search(r'statut === "active" && existing\?\.statut !== "active"\)\s*\{\s*if \(existing\?\.central_runtime_status !== "ready"\)', adm) is not None and "recette RLS" in adm,
   "règle d'activation inchangée pour une boutique existante non prête")
ok(adm.count("central_runtime_status = ") == 1, "aucune autre écriture de l'état du runtime (une boutique existante garde le sien)")
ok('console.warn("platform-signup origine refusée"' in sig and '"Origine non autorisée."' in sig and "origin !== allowedOrigin" in sig, "inscription : adresse refusée tracée, refus maintenu")
print(f"\nTOTAL {n} contrôles OK")
