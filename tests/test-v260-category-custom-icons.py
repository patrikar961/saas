from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ui = (ROOT / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
media = (ROOT / "supabase/functions/tenant-media-api/index.ts").read_text(encoding="utf-8")
business = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text(encoding="utf-8")
storefront = (ROOT / "docs/tenant-central-storefront.js").read_text(encoding="utf-8")
app = (ROOT / "docs/app.js").read_text(encoding="utf-8")
migration = ROOT / "supabase/migrations/20261220_corner69_v260_category_custom_icons.sql"

checks = {
    "sélecteur de fichier d’icône présent": 'id="c46-category-icon"' in ui,
    "aperçu et retrait d’icône présents": 'id="c46-category-icon-preview"' in ui and 'category-icon-remove' in ui,
    "upload dans un dossier isolé par boutique et catégorie": 'scope: "category", category_id: categoryIdForIcon' in ui and 'categories/${categoryId}' in media,
    "API média valide le propriétaire et le runtime avant upload": 'membership.statut !== "active"' in media and 'boutique.central_runtime_status !== "ready"' in media,
    "API métier vérifie le chemin de l’icône par boutique": 'iconPath.startsWith(`${boutique.id}/categories/${categoryId}/`)' in business,
    "colonnes d’icône sélectionnées et enregistrées": 'icon_url,icon_path' in business and 'icon_path: iconPath || null' in business,
    "suppression de catégorie nettoie son icône": 'categoryIconPath' in business and 'storage.from("corner69-tenant-media").remove([categoryIconPath])' in business,
    "vitrine reçoit et affiche l’icône personnalisée": 'icon_url: c.icon_url || ""' in storefront and 'c.icon_url' in app,
    "migration de schéma présente": migration.is_file(),
}
bad = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("OK   " if ok else "FAIL ") + name)
if bad:
    raise SystemExit(1)
