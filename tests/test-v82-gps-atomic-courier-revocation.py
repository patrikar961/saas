from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261209_corner69_v82_atomic_courier_gps_revoke.sql').read_text()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
checks = {
    'geo-live RPC checks courier active state': 'select actif into v_courier_active' in sql,
    'geo-live RPC locks courier row': 'where boutique_id = p_boutique_id and id = p_courier_id\n  for update;' in sql,
    'inactive courier is rejected before GPS write': "if v_courier_active is distinct from true" in sql and "return 'inactive';" in sql,
    'revocation takes shared boutique advisory lock': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'revocation disables only the requested tenant courier': 'where boutique_id = p_boutique_id and id = p_courier_id;' in sql,
    'revocation deletes courier sessions': 'delete from public.tenant_courier_sessions' in sql,
    'revocation purges courier GPS positions': 'delete from public.tenant_courier_live_positions\n  where boutique_id = p_boutique_id and courier_id = p_courier_id;' in sql,
    'RPCs are service-role only': sql.count('to service_role') >= 2 and sql.count('from public, anon, authenticated') >= 2,
    'Edge uses V83 GPS save RPC': 'tenant_courier_gps_live_save_v83' in api,
    'Edge calls atomic revoke before updating an existing inactive courier': api.index('tenant_courier_disable_atomic_v82') < api.index('from("tenant_couriers").update(fields)'),
    'Edge uses atomic revoke for courier deletion': 'db.rpc("tenant_courier_disable_atomic_v82"' in api,
    'old non-atomic session deletion path removed': 'from("tenant_courier_sessions").delete().eq("boutique_id", bid).eq("courier_id", row.id)' not in api,
    'deletion checks assignment and notes under both locks': 'tenant_courier_delete_if_unused_v82' in sql and 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 53053))' in sql and 'tenant_order_assignments' in sql and 'tenant_order_notes' in sql,
    'Edge uses atomic history-check-and-delete RPC': 'db.rpc("tenant_courier_delete_if_unused_v82"' in api and 'deleted === "has_history"' in api,
}
for name, ok in checks.items():
    print(('PASS' if ok else 'FAIL') + ' - ' + name)
print(f'\n{sum(checks.values())}/{len(checks)} checks passed')
raise SystemExit(0 if all(checks.values()) else 1)
