from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / "docs/tenant-loader.js").read_text()
api = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text()
checks = {
    "le storefront central est bloqué avant chargement des scripts historiques": 'if (page === "index.html")' in src and 'return;' in src,
    "le message explique l'absence de commande enregistrable": "Aucune commande ne peut être enregistrée" in src,
    "le garde-fou intervient après résolution du tenant central": src.index("window.CORNER69_TENANT = data.boutique") < src.index('if (page === "index.html")'),
    "le mode local conserve son chemin historique": "charger(common.concat(pages[page]))" in src,
    "la gestion centrale conserve sa console dédiée": '["tenant-central-gestion.js?v=63"]' in src,
    "l'API centrale propriétaire n'expose pas de création de commande": 'orders: ["list", "set-status"]' in api,
    "aucune action create n'est autorisée sur orders": 'orders: ["list", "set-status", "create"]' not in api,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V58")
raise SystemExit(1 if failed else 0)
