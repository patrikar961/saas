from pathlib import Path

root = Path(__file__).resolve().parents[1]
ui = (root / "docs/tenant-central-gestion.js").read_text()
api = (root / "supabase/functions/tenant-business-api/index.ts").read_text()
checks = {
    "édition d’une fiche produit existante": 'data-c46="edit-product"' in ui and 'state.editingProductId' in ui,
    "annulation de l’édition sans écriture": 'cancel-product-edit' in ui,
    "description enregistrée dans contenu": 'contenu.description = description' in ui,
    "variantes conservées dans contenu": 'contenu.options = options' in ui,
    "JSON des variantes contrôlé comme tableau": 'if (!Array.isArray(options))' in ui,
    "identifiant et libellé de chaque variante obligatoires": 'option.id || ""' in ui and 'option.nom || ""' in ui,
    "prix de variante borné à deux décimales": 'Math.round(Number(option.prix) * 100)' in ui,
    "stock existant conservé lors de l’édition": 'existing.stock' in ui and 'stock: stock' in ui,
    "contenu existant fusionné au lieu d’être écrasé": 'Object.assign({}, existing.contenu)' in ui,
    "API centrale accepte uniquement stock et contenu objets": 'data.stock !== undefined && !isObject(data.stock)' in api and 'data.contenu !== undefined && !isObject(data.contenu)' in api,
    "API impose le tenant résolu côté serveur": 'boutique_id: boutique.id, id: productId' in api,
    "formulaire rappelle que le checkout reste fermé": 'Les commandes centrales restent fermées' in ui,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V72 réussis")
if failed:
    raise SystemExit(1)
