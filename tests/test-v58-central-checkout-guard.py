from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / "docs/tenant-loader.js").read_text()
api = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text()
# V118 : le garde-fou V58 est remplacé par le checkout central tenant-aware.
# Ce test garde l'esprit de V58 : la vitrine centrale ne charge JAMAIS l'API historique.
i = src.index('if (page === "index.html")')
bloc = src[i:i + 400]
checks = {
    "la vitrine centrale charge le module tenant-aware AVANT app.js": bool(__import__("re").search(r'tenant-central-storefront\.js\?v=\d+', bloc)) and bloc.index("tenant-central-storefront.js") < src.index("pages[\"index.html\"]", i),
    "l'ancien message de blocage a disparu": "Aucune commande ne peut être enregistrée" not in src,
    "la résolution du tenant précède le chargement de la vitrine": src.index("window.CORNER69_TENANT = data.boutique") < i,
    "le mode local conserve son chemin historique": "charger(common.concat(pages[page]))" in src,
    "la gestion centrale conserve sa console dédiée": bool(__import__("re").search(r'"tenant-central-gestion\.js\?v=\d+"\]', src)),  # V276 : version libre
    # V280 : ajout de « stats » et « export » (lecture seule, ne créent rien).
    # V172 : la liste est lue et comparée exactement (ajout de « verif-client », qui ne crée rien) ; toute action de création reste interdite.
    "l'API centrale propriétaire n'expose pas de création de commande": (lambda m: bool(m) and m.group(1).replace('"', '').replace(' ', '').split(',') == ["list", "set-status", "set-payment", "pcs-codes", "verif-client", "stats", "export"]
        and not any(x for x in m.group(1).split(',') if 'create' in x or 'insert' in x or 'save' in x))(__import__("re").search(r'orders: \[([^\]]*)\]', api)),
    "aucune action create n'est autorisée sur orders": 'orders: ["list", "set-status", "create"]' not in api,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V58")
raise SystemExit(1 if failed else 0)
