from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / "docs/tenant-central-gestion.js").read_text()
checks = {
    "uses Supabase Auth password grant": "/auth/v1/token?grant_type=password" in src,
    "uses publishable key from public config": 'cfg.centralPublishableKey' in src,
    "sends user JWT to Edge Function": 'Bearer " + state.token' in src,
    "calls tenant business Edge Function": "/functions/v1/tenant-business-api" in src,
    "does not call tenant tables directly": ".from(" not in src and "/rest/v1/tenant_" not in src,
    "tenant slug comes from resolved tenant": "slug: tenant.slug" in src,
    "supports product list/save/delete": 'call("products", "list")' in src and 'call("products", "save"' in src and 'call("products", "delete"' in src,
    "supports order status": 'call("orders", "set-status"' in src,
    "supports settings read/save": 'call("settings", "get")' in src and 'call("settings", "save"' in src,
    "session is tab-scoped": "sessionStorage" in src and "localStorage" not in src,
    "logout clears token": "sessionStorage.removeItem(SESSION_KEY)" in src,
    "HTML content escaped": "function escapeHtml" in src,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V46")
raise SystemExit(1 if failed else 0)
