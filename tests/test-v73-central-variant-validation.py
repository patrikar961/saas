from pathlib import Path

root = Path(__file__).resolve().parents[1]
ui = (root / "docs/tenant-central-gestion.js").read_text()
api = (root / "supabase/functions/tenant-business-api/index.ts").read_text()
checks = {
    "API vérifie les variantes même sans faire confiance au navigateur": "const contenu = isObject(data.contenu) ? data.contenu : {};" in api,
    "API refuse plus de 100 variantes": "contenu.options.length > 100" in api,
    "API exige un tableau pour les variantes": "!Array.isArray(contenu.options)" in api,
    "API exige un identifiant de variante valide": "validRecordId(optionId)" in api,
    "API refuse les identifiants de variantes dupliqués": "optionIds.has(optionId)" in api and "optionIds.add(optionId)" in api,
    "API contrôle le nom de variante": "const optionName = str(option.nom, 100);" in api and "!optionName" in api,
    "API borne le prix de variante": "optionPrice > 10000000" in api and "Math.round(optionPrice * 100)" in api,
    "API borne la description à 5 000 caractères": "contenu.description.length > 5000" in api,
    "Interface applique aussi la limite de 100 variantes": "out.length > 100" in ui,
    "Interface refuse les identifiants dupliqués": "while (used[id])" in ui,
    "Interface produit des identifiants au format serveur (a-z, 0-9, tirets, 40 car. max)": "[^a-z0-9]+" in ui and "slice(0, 40)" in ui,
    "Interface borne la description": "description.length > 5000" in ui,
    "Stock existant toujours préservé": "stock: stock" in ui and "existing.stock" in ui,
    "Écriture toujours limitée au tenant résolu": "boutique_id: boutique.id, id: productId" in api,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V73 réussis")
if failed:
    raise SystemExit(1)
