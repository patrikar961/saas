"""V133 : logo ShopTavitrine, écran de chargement et plus aucun « CORNER69 » affiché."""
import os, re, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
try:
    from PIL import Image
    for f, t in (("logo/favicon-32.png", (32, 32)), ("logo/apple-touch-icon.png", (180, 180)), ("logo/icon-192.png", (192, 192))):
        ok(Image.open(os.path.join(R, "docs", f)).size == t, f + " : taille " + str(t))
    ok(Image.open(os.path.join(R, "docs/logo/shoptavitrine-logo.jpg")).size == (1024, 1024), "logo complet présent")
except ImportError:
    for f in ("favicon-32.png", "apple-touch-icon.png", "icon-192.png", "shoptavitrine-logo.jpg"):
        ok(os.path.getsize(os.path.join(R, "docs/logo", f)) > 500, f + " présent")
idx = L("docs/index.html")
ok('class="charge-ecran__logo" src="logo/icon-192.png"' in idx and "Shop<b>Tavitrine</b>" in idx.split('id="chargeEcran"')[1], "l'écran de chargement montre le logo et ShopTavitrine")
ok("CORNER<b>69</b>" not in idx, "l'en-tête de la boutique n'affiche plus l'ancien nom")
for p in ("index", "gestion", "reglages", "livreur", "lancer", "admin"):
    h = L("docs/%s.html" % p)
    ok('href="logo/favicon-32.png"' in h and 'rel="apple-touch-icon"' in h, p + ".html : icône d'onglet et d'écran d'accueil")
ok(all("CORNER<b>69</b>" not in L("docs/" + f) for f in ("gestion.js", "livreur.js", "reglages.js", "app.js")), "les écrans de connexion n'affichent plus l'ancien nom")
ok('<img src="logo/icon-192.png"' in L("docs/lancer.html") and '<img src="logo/icon-192.png"' in L("docs/admin.html"), "page de lancement et console : logo à la place de « C69 »")
print("TOTAL", n, "contrôles OK")
