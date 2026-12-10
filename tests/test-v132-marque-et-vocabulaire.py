"""V132 : le produit s'appelle Shoptavitrine ; aucun terme technique (Supabase, SQL, runtime...) visible côté commerçant ou client."""
import os, re, sys, glob
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
pages = ["index.html", "gestion.html", "reglages.html", "livreur.html"]
ok(all("CORNER69" not in L("docs/" + p) for p in pages), "les pages boutique, gestion, réglages et livreur n'affichent plus l'ancien nom")
ok("Shoptavitrine" in L("docs/tenant-loader.js").lower().replace("shoptavitrine", "Shoptavitrine") or "SHOPTAVITRINE" in L("docs/tenant-loader.js"), "le titre de l'onglet porte le nom du produit")
ok("var C = CORNER69;" in L("docs/supabase.js") and "var CORNER69 = {" in L("docs/config.js"), "l'identifiant interne CORNER69 (code) n'a pas été renommé : rien ne casse")
ok("window.CORNER69" in L("docs/app.js"), "les références internes window.CORNER69 sont intactes")
visibles = {
  "docs/app.js": ["Commande enregistrée dans Supabase", "Supabase connectée"],
  "docs/reglages.js": ["secrets Supabase", "branchement Supabase"],
  "docs/tenant-central-gestion.js": ["statut du runtime", "moteur central", "Console centrale", "service métier", "Stockage central"],
  "docs/gestion.js": ["SQL Editor", "schema.sql", "se fait par SQL"],
  "docs/tenant-loader.js": ["moteur central de cette boutique"],
}
def sans_commentaires(t): return re.sub(r"/\*.*?\*/", "", t, flags=re.S)
for f, mots in visibles.items():
    ok(all(m not in sans_commentaires(L(f)) for m in mots), f + " : aucun texte technique visible (" + ", ".join(mots) + ")")
ok(all("Supabase" not in L("docs/" + p) for p in pages), "aucune page publique ne cite Supabase")
print("TOTAL", n, "contrôles OK")
