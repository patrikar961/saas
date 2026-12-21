from pathlib import Path

root = Path(__file__).resolve().parents[1]
admin = (root / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
store = (root / "docs/tenant-central-storefront.js").read_text(encoding="utf-8")
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")

checks = {
    "fond personnalisable": 'id="c46-cbg" type="color"' in admin,
    "aperçu catégorie en direct": 'id="c46-category-live"' in admin and "actualiserApercuCategorie" in admin,
    "couleur enregistrée": "bg_color:" in admin,
    "édition catégorie existante": 'data-c46="edit-category"' in admin,
    "couleur transmise à la vitrine": 'bg_color: c.bg_color' in store,
    "cache admin actualisé (V276 : version libre, synchro testée à part)": bool(__import__("re").search(r"tenant-central-gestion\.js\?v=\d+", loader)),
    "cache vitrine actualisé": bool(__import__("re").search(r"tenant-central-storefront\.js\?v=\d+", loader)),
}
for name, ok in checks.items():
    print(("OK" if ok else "ÉCHEC") + " — " + name)
assert all(checks.values())
