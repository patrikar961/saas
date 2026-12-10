from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
api = (ROOT / "supabase/functions/tenant-courier-api/index.ts").read_text()
sql = (ROOT / "supabase/migrations/20261209_corner69_v53_atomic_courier_tours.sql").read_text()
checks = {
    "Edge Function calls the single atomic RPC": 'db.rpc("tenant_courier_tour_replace"' in api,
    "separate delete/upsert writes removed from tour-set": 'from("tenant_order_assignments").upsert(toUpsert)' not in api,
    "SQL function is transaction-safe PL/pgSQL": "language plpgsql" in sql.lower() and "security definer" in sql.lower(),
    "concurrent tour updates are serialized per shop": "pg_advisory_xact_lock" in sql,
    "duplicate positions inside payload are rejected": "Duplicate tour position" in sql,
    "existing occupied positions are rejected": "Tour position already occupied" in sql,
    "inactive couriers are rejected in SQL": "Courier unavailable" in sql,
    "non-delivery and terminal orders are rejected in SQL": "Order unavailable for tour" in sql,
    "RPC execution is restricted to service_role": "to service_role" in sql and "from public, anon, authenticated" in sql,
    "transaction commits only after all writes": sql.strip().lower().endswith("commit;"),
}
for label, passed in checks.items():
    print(("PASS" if passed else "FAIL") + " — " + label)
print(f"\n{sum(checks.values())}/{len(checks)} V53 static controls passed")
if not all(checks.values()):
    raise SystemExit(1)
