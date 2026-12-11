"""V113 — réglages qui ne s'appliquaient pas : contrôles de non-régression sur les sources."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
d = root / "docs"
reg = (d / "reglages.js").read_text(encoding="utf-8")
app = (d / "app.js").read_text(encoding="utf-8")
sup = (d / "supabase.js").read_text(encoding="utf-8")
ldr = (d / "tenant-loader.js").read_text(encoding="utf-8")
cen = (d / "tenant-central-gestion.js").read_text(encoding="utf-8")
checks = {
    # cause racine : <html> porte data-dashboard-layout / data-catalog-layout / data-theme,
    # donc closest("[data-…]") captait TOUS les clics.
    "réglages : disposition du tableau de bord exclut <html>": 'closest("[data-dashboard-layout]:not(html)")' in reg and '$$("[data-dashboard-layout]:not(html)")' in reg,
    "réglages : disposition du catalogue exclut <html>": 'closest("[data-catalog-layout]:not(html)")' in reg and '$$("[data-catalog-layout]:not(html)")' in reg,
    "aucun sélecteur nu [data-dashboard-layout]/[data-catalog-layout] restant dans reglages.js": not re.search(r'(closest|\$\$)\("\[data-(dashboard|catalog)-layout\]"\)', reg),
    "boutique : clic thème exclut <html>": 't.closest("[data-theme]:not(html)")' in app and 't.closest("[data-theme]")' not in app,
    # client historique : C.db.rpc / C.db.tables exigent C = CORNER69
    "supabase.js : C pointe sur CORNER69 (pas CORNER69.db)": "var C = CORNER69;" in sup and "var C = CORNER69.db;" not in sup,
    "supabase.js : tous les accès utilisent C.db.*": len(re.findall(r"\bC\.db\.(rpc|tables)\b", sup)) >= 40,
    # mode central : plus de page Réglages cassée
    "loader central : Réglages redirigé vers la gestion centrale": 'page === "reglages.html"' in ldr and 'gestion.html" + location.search + "#reglages"' in ldr,
    "gestion centrale : #reglages ouvre l'onglet Réglages": 'location.hash === "#reglages" ? "settings"' in cen,
    "gestion centrale : réglages d'apparence structurés": all(x in cen for x in ('carrousel("c46-theme"', 'carrousel("c46-dash"', 'carrousel("c46-cat"')),
    "gestion centrale : apparence appliquée au chargement ET au rafraîchissement": cen.count("appliquerApparence(state.settings)") >= 2,
    "gestion centrale : enregistrement fusionne theme/dashboard_layout/catalogue_layout": '["theme", "dashboard_layout", "dashboard_palette", "catalogue_layout"].forEach' in cen and 'parsed[cle] = sel.value' in cen,
    "gestion centrale : valeurs inconnues ignorées (liste blanche)": "DISPOSITIONS.some" in cen and "T.palettes[st.theme]" in cen,
    "gestion centrale : les 5 dispositions ont une règle CSS": all(('data-dashboard-layout="%s"' % k) in cen for k in ("neon", "compact", "minimal", "orders", "business")),
    "gestion centrale : couleurs pilotées par le thème": "var(--c-fond,#171411)" in cen and "var(--c-accent,#d7a86e)" in cen,
    # cache navigateur : plus de ?v=39/63 figés pour les scripts modifiés
    "loader : scripts versionnés ?v=157": ldr.count("?v=157") >= 15 and "?v=39" not in ldr and "?v=63" not in ldr,
}
for label, ok in checks.items():
    print(("OK" if ok else "FAIL") + " - " + label)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles réussis")
raise SystemExit(0 if all(checks.values()) else 1)
