from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
api = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text()
owner = (ROOT / "supabase/functions/tenant-owner-accept/index.ts").read_text()
ui = (ROOT / "docs/tenant-central-gestion.js").read_text()
checks = {
    "resource/action allowlist precedes tenant operations": 'allowedActions[resource].includes(action)' in api,
    "server derives boutique_id from resolved boutique": "boutique_id: boutique.id" in api,
    "product id format checked": "validRecordId(productId)" in api,
    "price range and precision checked": "Math.round(price * 100)" in api and "price > 10000000" in api,
    "JSON payload bounded": "jsonBytes(body.data) > 16000" in api,
    "orders update scoped by boutique and id": '.eq("boutique_id", boutique.id).eq("id", id)' in api,
    "owner accept verifies authenticated JWT": "db.auth.getUser(authorization.slice(7))" in owner,
    "owner accept requires confirmed email": "user.email_confirmed_at" in owner,
    "owner accept scopes pending invitations to user id": '.eq("user_id", user.id)' in owner,
    "owner accept activates only invited owner memberships": '.eq("role", "owner")' in owner and '.eq("statut", "invited")' in owner,
    "console calls invitation acceptance": '"/functions/v1/tenant-owner-accept"' in ui,
    "category management added": 'data-tab="categories"' in ui and 'call("categories", "save"' in ui,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V47")
raise SystemExit(1 if failed else 0)
