#!/usr/bin/env python3
"""V162 : préchargeur personnalisé — règles serveur (résolveur) et branchements."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent
res = (R / "supabase/functions/boutique-resolve/index.ts").read_text()
pl = (R / "docs/prechargeur.js").read_text()
idx = (R / "docs/index.html").read_text()
ld = (R / "docs/tenant-loader.js").read_text()
app = (R / "docs/app.js").read_text()
ges = (R / "docs/tenant-central-gestion.js").read_text()
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok('"^" + id + "/catalog/[0-9a-f-]{36}' in res, "image acceptée seulement si déposée dans l'espace de CETTE boutique")
ok('getPublicUrl(chemin)' in res, "adresse publique de l'image recalculée côté serveur (jamais celle du navigateur)")
# V276 : depuis la V24x le résolveur renvoie aussi le logo (logo en filigrane) ; le préchargeur désactivé reste non publié.
ok("p.actif !== true) return { pl: null, logo };" in res, "préchargeur désactivé : rien n'est publié (seul le logo de la boutique l'est)")
ok("bornePl(p.taille_logo, 40, 240" in res and "bornePl(p.taille, 50, 200" in res, "tailles bornées côté serveur")
ok("STYLES_PL.includes(p.style)" in res and "HEX_PL.test" in res, "style et couleurs en liste blanche")
ok("catch { return { pl: null, logo: null }; }" in res, "une erreur de lecture ne bloque jamais l’ouverture de la boutique")
ok(pl.count('["') >= 18 and "zoom" in pl, "18 styles disponibles")
ok('prechargeur.js?v=' in idx and idx.index('id="chargeEcran"') < idx.index("prechargeur.js"), "vitrine : module chargé juste après l'écran de chargement")
ok("STVPrechargeur.depuisBoutique(data.boutique)" in ld, "le résolveur applique le préchargeur dès que la boutique est connue")
ok("STVPrechargeur.masquer(ce)" in app, "l'écran se masque via le module (durée minimale pour voir le logo)")
ok('id="c46-r-pl-actif"' in ges or 'cochePl("c46-r-pl-actif"' in ges, "gestion : interrupteur")
ok('curseurPl("c46-r-pl-tl"' in ges and 'curseurPl("c46-r-pl-ta"' in ges and 'data-d="-1"' in ges, "gestion : curseurs taille du logo / de l'animation avec − et +")
ok(('mediaCall("upload", { scope: "catalog" }, f)' in ges) or ('envoyerMedia({ scope: "catalog" }, f)' in ges and 'return mediaCall("upload", fields, pret)' in ges), "gestion : dépôt du logo dans l'espace médias de la boutique")
print(f"\nTOTAL {n} contrôles OK")
