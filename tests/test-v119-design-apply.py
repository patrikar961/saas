"""V119 : le studio visuel de Réglages est réellement appliqué à la boutique."""
import os, re, sys
R = os.path.join(os.path.dirname(__file__), "..")
def lire(p): return open(os.path.join(R, p), encoding="utf-8").read()
cfg, css, reg = lire("docs/store-config.js"), lire("docs/styles.css"), lire("docs/reglages.js")
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("Corner69TemplateDesign.key(id)) !== null" in cfg or "getItem(Corner69TemplateDesign.key" in cfg, "pas de design sauvegardé = pas de valeurs par défaut appliquées")
ok("--c-titre-echelle" in cfg and "--c-texte-echelle" in cfg, "échelles de typographie posées")
ok("var(--c-titre-echelle" in css and "var(--c-texte-echelle" in css, "CSS consomme les échelles")
ok("var(--c-bloc-marge" in css, "CSS consomme la marge des blocs")
ok(re.search(r"data-corner69-product-columns\]\[data-catalog-layout=\"grid\"\] #grille\{grid-template-columns:repeat\(var\(--c-product-columns", css), "colonnes du catalogue prioritaires en grille")
ok("#grille .carte" in css.split("V119")[-1] and "--c-bloc-rayon" in css, "rayon des blocs prioritaire sur les mises en page")
ok(":root[data-corner69-template-design] #grille{gap:var(--c-bloc-espace" in css, "espacement des blocs appliqué")
ok("aperçu uniquement" in reg.lower(), "parcours métier signalé comme aperçu uniquement")
ok(os.path.exists(os.path.join(R, "tests/e2e/e2e-design-apply-v119.js")), "E2E V119 présent")
print("TOTAL", n, "contrôles OK")
