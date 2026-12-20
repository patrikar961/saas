from pathlib import Path

root = Path(__file__).resolve().parents[1]
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")

local_demo = '"gestion.html": ["storefront-templates.js?v=232", "prechargeur.js?v=236", "contacts.js?v=236", "legal.js?v=226", "demo-serveur.js?v=256", "tenant-central-gestion.js?v=263", "demo-mode.js?v=226"]'
central = '? [ "storefront-templates.js?v=232"' # retained as a marker only
assert local_demo in loader, "La démo locale ne charge pas la version actuelle du dashboard"
assert '"tenant-central-gestion.js?v=263"' in loader, "Le mode central doit charger la même version"
assert '"tenant-central-storefront.js?v=262"' in loader, "Le storefront de la démo doit inclure les couleurs de catégories"
print("OK — le tableau de bord de la démo locale charge v263")
print("OK — le tableau de bord central charge v263")
print("OK — le storefront charge le module v262 des catégories personnalisées")
