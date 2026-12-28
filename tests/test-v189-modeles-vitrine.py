"""V189 : modèles de vitrine réglés dans l'administration — contrôles du code serveur, de la migration et des pages."""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (R / p).read_text(encoding="utf-8")
ok = 0
def verifier(cond, msg):
    global ok
    if not cond: print("ECHEC —", msg); sys.exit(1)
    ok += 1; print("OK —", msg)

mig = lire("supabase/migrations/20261214_corner69_v189_modeles_vitrine.sql")
verifier("create table if not exists public.platform_modeles" in mig and "enable row level security" in mig, "table de la galerie créée, RLS activée")
verifier("add column if not exists modeles_autorises text not null default 'tous'" in mig, "colonne additive, valeur par défaut « tous » (rien ne change pour les boutiques existantes)")
verifier(re.search(r"revoke all on function public\.platform_modele_ok_v189\(uuid, text\) from public, anon, authenticated", mig) is not None, "la vérification n'est pas appelable depuis le navigateur")
verifier("if t = coalesce(actuel, '') then return true" in mig, "le modèle déjà en place reste toujours accepté")
verifier("if t = '' then return true" in mig, "« Automatique » toujours accepté")
verifier("drop table" not in mig.lower() and "delete from" not in mig.lower(), "migration sans suppression")

api = lire("supabase/functions/tenant-business-api/index.ts")
verifier('db.rpc("platform_modele_ok_v189"' in api and "n'est pas proposé pour votre boutique" in api, "le serveur vérifie le modèle à l'enregistrement des réglages")
verifier(api.index("platform_modele_ok_v189") < api.index("tenant_settings_save_atomic"), "la vérification a lieu avant la sauvegarde")
verifier("Supabase" not in re.findall(r"fail\(\"Ce modèle[^)]*\)", api)[0], "message sans jargon")

res = lire("supabase/functions/boutique-resolve/index.ts")
verifier('"platform_modeles_boutique_v189"' in res and re.search(r"modeles\s*[,}]", res) is not None, "la boutique publique renvoie les modèles proposés")

adm = lire("supabase/functions/admin-boutiques/index.ts")
verifier('body.action === "modele"' in adm and "^c69-(0[1-9]|[1-9][0-9]|1[0-4][0-9]|150)$" in adm, "action « modele » réservée aux modèles connus (V310 : jusqu'à c69-150)")
verifier(adm.index('body.action === "modele"') > adm.index("adminIds.includes(user.id)"), "réglage de la galerie seulement après la vérification administrateur")
verifier('row.modeles_autorises' in adm, "modèles proposés enregistrés par boutique")

g = lire("docs/tenant-central-gestion.js")
verifier("function modelePropose" in g and "infos.template_precedent = avant" in g and "data-c46-tpl-retour" in g, "gestion : filtre, mémoire du modèle précédent et bouton de retour")
verifier(not re.search(r"supabase", g[g.index("function reglesModeles"):g.index("function retourModele") + 800], re.I), "gestion : aucun jargon technique dans la galerie")
a = lire("docs/app.js")
verifier("function modeleAttribue" in a and "/^c69-\\d{2,3}$/" in a, "vitrine : modèle attribué appliqué seulement s'il est connu (V307 : 2 ou 3 chiffres)")
h = lire("docs/admin.html")
verifier('id="modelesAutorises"' in h and 'id="galerie"' in h and "storefront-templates.js" in h, "console admin : choix des modèles proposés et galerie")
print(f"\n{ok} contrôles V189 réussis.")
