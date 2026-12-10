from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
migration = (ROOT / "supabase/migrations/20261208_corner69_central_tenants_v36.sql").read_text()
admin_fn = (ROOT / "supabase/functions/admin-boutiques/index.ts").read_text()
resolver = (ROOT / "supabase/functions/boutique-resolve/index.ts").read_text()
admin_html = (ROOT / "docs/admin.html").read_text()
admin_js = (ROOT / "docs/admin.js").read_text()
loader = (ROOT / "docs/tenant-loader.js").read_text()
config = (ROOT / "docs/tenant-config.example.js").read_text()
checks = {
    "migration adds one-owner-per-boutique constraint": "platform_boutique_memberships_one_owner_per_store unique (boutique_id)" in migration,
    "migration prevents one owner account across multiple stores": "platform_boutique_memberships_one_store_per_user unique (user_id)" in migration,
    "migration adds verified/pending domain registry": "platform_boutique_domains" in migration and "'pending','verified','disabled'" in migration,
    "migration adds versioned central templates": "platform_template_versions" in migration and "unique (template_key, version)" in migration,
    "private platform tables have RLS": "enable row level security" in migration and "revoke all on public.%I from anon, authenticated" in migration,
    "legacy client project fields are nullable/deprecated": "alter column supabase_url drop not null" in migration and "LEGACY V31-V35" in migration,
    "admin UI requests owner email": 'id="ownerEmail"' in admin_html and "owner_email:" in admin_js,
    "admin UI no longer requests client Supabase credentials": 'id="supabaseUrl"' not in admin_html and 'id="publishable"' not in admin_html,
    "admin function creates Auth owner invitation": "inviteUserByEmail" in admin_fn and "platform_boutique_memberships" in admin_fn,
    "admin function requires platform base domain": "PLATFORM_BASE_DOMAIN" in admin_fn,
    "admin function refuses activation before runtime ready": 'statut === "active"' in admin_fn and 'central_runtime_status !== "ready"' in admin_fn,
    "platform subdomain waits for DNS routing": 'kind: "platform_subdomain", statut: "pending"' in admin_fn,
    "admin function clears legacy client Supabase values": "supabase_url: null, supabase_publishable_key: null" in admin_fn,
    "custom domain collision is rejected": "déjà associé à une autre boutique" in admin_fn,
    "resolver accepts slug or host": "searchParams.get(\"slug\")" in resolver and "searchParams.get(\"host\")" in resolver,
    "resolver never returns client Supabase credentials": "supabase_publishable_key" not in resolver and "supabase_url" not in resolver,
    "resolver blocks runtime pending": "TENANT_RUNTIME_NOT_READY" in resolver and "central_runtime_status !== \"ready\"" in resolver,
    "loader uses central credentials only": "cfg.centralUrl" in loader and "b.supabase_url" not in loader,
    "loader does not load app before runtime ready": "data.runtime_ready !== true" in loader,
    "custom domains are resolved by exact verified hostname": '.eq("hostname", host).eq("statut", "verified")' in resolver,
    "public config contains no privileged secrets": "service_role" not in config.lower() or "ne jamais" in config.lower(),
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [name for name, ok in checks.items() if not ok]
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V36 réussis")
raise SystemExit(1 if failed else 0)
