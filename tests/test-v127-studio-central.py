"""V127 : studio de modèles dans le tableau de bord central."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
g = L("docs/tenant-central-gestion.js"); ld = L("docs/tenant-loader.js"); n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("function studioView" in g and "function collecterStudio" in g, "studio défini dans le tableau de bord central")
ok("infos.template_id = tid" in g and "infos.template_designs = designs" in g, "écrit infos.template_id / infos.template_designs, lus par la vitrine")
ok("TD.normalize(v)" in g, "design normalisé avec les bornes du module de design")
ok("designsInactifs[tid] = designs[tid]" in g and "delete designsInactifs[tid]" in g, "désactiver masque le design sans le supprimer et le réactiver le restaure")
ok("infos.template_designs_inactifs = designsInactifs" in g and "enregInactif" in g, "les designs désactivés sont conservés et rechargés dans le studio")
ok("!t.custom" in g, "seuls les modèles intégrés sont proposés (les modèles locaux n'existent pas côté serveur)")
import re as _re
_m = _re.search(r'\? \[("storefront-templates\.js\?v=\d+".*?"tenant-central-gestion\.js\?v=\d+")\]', ld)
ok(bool(_m), "le chargeur fournit la liste des modèles à la gestion centrale (modèles chargés avant la gestion)")
ok(L("docs/app.js").count("template_designs") >= 1 and "infos.template_id" in L("docs/store-config.js"), "la vitrine lit déjà ces clés (aucun changement serveur nécessaire)")
print("TOTAL", n, "contrôles OK")
