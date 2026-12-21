from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / "docs/tenant-loader.js").read_text()
checks = {
    # V276 : numéro de version libre (synchro vérifiée par test-v276-versions-synchro.py), la route reste exigée.
    "central gestion routes to new console": bool(__import__("re").search(r'"tenant-central-gestion\.js\?v=\d+"\]', src)),
    "local demo path still uses historical page scripts": "charger(common.concat(pages[page]))" in src,
    "force-local flag remains supported": 'params.get("mode") === "local"' in src,
    "tenant central must pass resolver runtime gate": "data.runtime_ready !== true" in src,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles routage V47")
raise SystemExit(1 if failed else 0)
