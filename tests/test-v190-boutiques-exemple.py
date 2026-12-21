"""V190 : boutiques d'exemple — migration, garde en base, visuels et blocage dans la vitrine."""
import json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (R / p).read_text(encoding="utf-8")
ok = 0
def verifier(cond, msg):
    global ok
    if not cond: print("ECHEC —", msg); sys.exit(1)
    ok += 1; print("OK —", msg)
mig = lire("supabase/migrations/20261214_corner69_v190_boutiques_exemple.sql")
verifier("add column if not exists exemple boolean not null default false" in mig, "colonne additive, faux par défaut")
for t in ("tenant_orders", "tenant_bookings", "tenant_business_records"):
    verifier(f"before insert on public.{t}" in mig, f"garde en base sur {t}")
verifier("on conflict (slug) do nothing" in mig and "continue when bid is null" in mig, "une vraie boutique du même identifiant n'est jamais touchée")
verifier(not re.search(r"\b(delete from|drop table|update public)\b", mig, re.I), "migration sans suppression ni modification de données existantes")
data = json.loads(mig[mig.index("$d$") + 3:mig.index("$d$::jsonb")])
verifier(len(data) == 6 and all(d["slug"].startswith("exemple-") for d in data), "six boutiques d'exemple")
produits = [p for d in data for p in d["produits"]]
verifier(len(produits) == 48, "48 produits")
verifier(all(not p["contenu"].get("emoji") for p in produits), "aucun emoji dans les produits")
verifier(all((R / "docs" / p["contenu"]["media_gallery"][0]["url"]).exists() for p in produits), "chaque produit a son visuel dans le site")
verifier(all(c["emoji"] == " " for d in data for c in d["categories"]), "catégories sans emoji")
sf = lire("docs/tenant-central-storefront.js")
verifier('T.exemple === true' in sf and '"create-order", "create-booking", "declare-payment", "leave-review"' in sf, "vitrine : écritures bloquées pour une boutique d'exemple")
res = lire("supabase/functions/boutique-resolve/index.ts")
verifier("exemple: true" in res and re.search(r",exemple[,\"]", res) is not None, "résolution : indicateur d'exemple renvoyé")
l = lire("docs/lancer.html")
# V287 : sélecteur (au lieu de la grille) ; les onze boutiques d'exemple y figurent toujours.
onze = ["streetwear", "cafe", "restaurant", "mode", "fleuriste", "beaute", "epicerie", "artisan", "tech", "maison", "sport"]
verifier('id="exemples"' in l and 'id="ex-apercu"' in l and 'id="ex-select"' in l and all('"exemple-' + x + '"' in l for x in onze),
         "présentation : bouton Exemples, aperçu, sélecteur avec les onze boutiques d'exemple")
print(f"\n{ok} contrôles V190 réussis.")
