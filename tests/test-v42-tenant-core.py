from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / "supabase/migrations/20261208_corner69_v42_tenant_business_core.sql").read_text()
v36 = (ROOT / "supabase/migrations/20261208_corner69_central_tenants_v36.sql").read_text()

checks = {
    "V36 registry is prerequisite": "platform_boutiques" in v36 and "central_runtime_status" in v36,
    "catalogue is tenant scoped": "create table if not exists public.tenant_products" in sql and "primary key (boutique_id, id)" in sql,
    "categories are tenant scoped": "create table if not exists public.tenant_categories" in sql and "primary key (boutique_id, id)" in sql,
    "orders are tenant scoped": "create table if not exists public.tenant_orders" in sql and "unique (boutique_id, ref)" in sql,
    "settings are one row per tenant": "create table if not exists public.tenant_settings" in sql and "boutique_id uuid primary key" in sql,
    "all business tables reference platform boutique": sql.count("references public.platform_boutiques(id) on delete cascade") == 4,
    "RLS enabled and forced": "enable row level security" in sql and "force row level security" in sql,
    "browser roles have no grants": "revoke all on public.%I from anon, authenticated" in sql,
    "service role is the only granted role": "grant all on public.%I to service_role" in sql,
    "legacy tables are not altered": all(x not in sql.lower() for x in ["alter table public.produits", "alter table public.commandes", "alter table public.reglages"]),
    "migration is transaction wrapped": "begin;" in sql and "commit;" in sql,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
failed = [label for label, ok in checks.items() if not ok]
print(f"\\n{len(checks)-len(failed)}/{len(checks)} contrôles V42 réussis")
raise SystemExit(1 if failed else 0)
