from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
api = (ROOT / "supabase/functions/tenant-business-api/index.ts").read_text()
ui = (ROOT / "docs/tenant-central-gestion.js").read_text()
loader = (ROOT / "docs/tenant-loader.js").read_text()
sql = (ROOT / "supabase/migrations/20261208_corner69_v48_business_modules.sql").read_text()
resources = ["drivers", "payments", "reviews", "referrals", "notifications"]
checks = {
    "migration creates tenant-scoped composite key": "primary key (boutique_id, ressource, id)" in sql,
    "RLS enabled and forced": "enable row level security" in sql and "force row level security" in sql,
    "client roles have no SQL privileges": "revoke all on public.tenant_business_records from anon, authenticated" in sql,
    "service role granted access": "grant all on public.tenant_business_records to service_role" in sql,
    "resource/action allowlist includes five modules": all(f'{r}: ["list", "save", "delete"]' in api for r in resources if r != "referrals") and 'referrals: ["list"]' in api,  # V124 : parrainage en lecture seule
    "resource storage is tenant scoped": '.eq("boutique_id", boutique.id).eq("ressource", resource)' in api,
    "writes derive tenant id on server": "boutique_id: boutique.id, ressource: resource" in api,
    "client cannot set tenant/resource columns": 'delete payload.boutique_id' in api and 'delete payload.ressource' in api,
    "record id validated": "validRecordId(recordId)" in api,
    "payload bounded": "jsonBytes(body.data) > 12000" in api,
    "tenant loader routes to the current central console bundle": bool(__import__("re").search(r'"tenant-central-gestion\.js\?v=\d+"', loader)),  # V276 : version libre, synchro testée à part
    "console exposes business modules": 'data-tab="business"' in ui and 'function businessView()' in ui,
    "console offers the resources (drivers now have a dedicated V50 tab)": all(f'"{r}"' in ui for r in ("reviews", "referrals")) and 'data-tab="couriers"' in ui,
    "console supports save and delete": 'call("reviews", "save"' in ui and 'call(state.businessResource, "delete"' in ui,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V48")
raise SystemExit(1 if failed else 0)
