from pathlib import Path

root = Path(__file__).parents[1]
sql = (root / "supabase/migrations/20261220_corner69_v190_atomic_courier_tour_shared_lock.sql").read_text()
edge = (root / "supabase/functions/tenant-courier-api/index.ts").read_text()
checks = {
    "tour replacement uses the shared boutique lock": "pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))" in sql,
    "old isolated tour lock is absent": "53053" not in sql,
    "tour writes remain atomic in one function": "create or replace function public.tenant_courier_tour_replace" in sql and "on conflict (boutique_id, order_id) do update" in sql,
    "active courier is checked before assignment": "where c.boutique_id = p_boutique_id and c.id = v_item.courier_id and c.actif" in sql,
    "order must belong to this boutique and remain deliverable": "o.boutique_id = p_boutique_id and o.id = v_item.order_id" in sql and "not in ('annulee', 'archivee', 'livree')" in sql,
    "duplicate tour positions are rejected": "having count(*) > 1" in sql,
    "removals and upserts stay tenant-scoped": "where boutique_id = p_boutique_id and order_id = any(p_remove_order_ids)" in sql and "insert into public.tenant_order_assignments" in sql,
    "only service_role can execute the RPC": "from public, anon, authenticated" in sql and "to service_role" in sql,
    "courier API still uses the atomic tour RPC": 'db.rpc("tenant_courier_tour_replace"' in edge,
    "migration commits transaction": sql.strip().lower().endswith("commit;"),
}
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " " + name)
print(f"{sum(checks.values())}/{len(checks)}")
raise SystemExit(0 if all(checks.values()) else 1)
