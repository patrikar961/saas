from pathlib import Path
root = Path(__file__).parents[1]
edge = (root / 'supabase/functions/tenant-business-api/index.ts').read_text()
sql = (root / 'supabase/migrations/20261210_corner69_v99_atomic_owner_order_status.sql').read_text()
block = edge.split('if (resource === "orders" && action === "set-status")', 1)[1].split('return fail("Action non prise en charge."', 1)[0]
checks = {
    'owner status uses the V99 atomic RPC': 'tenant_business_order_set_status_atomic_v99' in block and 'db.from(table).update' not in block,
    'RPC receives the authenticated tenant id': 'p_boutique_id: boutique.id' in block,
    'RPC receives the requested order id and status': 'p_order_id: id' in block and 'p_new_status: status' in block,
    'missing order maps to 404': 'result.reason === "not_found"' in block and '404' in block,
    'invalid transition maps to 409': 'result.reason === "invalid_transition"' in block and '409' in block,
    'Edge rejects unexpected RPC payload': 'isObject(result.item)' in block,
    'SQL validates required identifiers and non-null status': 'p_boutique_id is null' in sql and 'p_new_status is null' in sql and 'p_new_status not in' in sql,
    'SQL takes shared boutique lock': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'SQL locks order row before transition': 'for update;' in sql.lower(),
    'SQL preserves all allowed workflow transitions': all(x in sql for x in ["v_order.statut = 'en_cours'", "v_order.statut = 'expediee'", "v_order.statut in ('livree','annulee')"]),
    'SQL refuses invalid transitions without writing': "'invalid_transition'" in sql and 'if not v_allowed then' in sql,
    'SQL updates status and timestamp atomically': 'set statut = p_new_status, maj_le = clock_timestamp()' in sql,
    'terminal states purge live GPS position': "p_new_status in ('livree','annulee','archivee')" in sql and 'delete from public.tenant_courier_live_positions' in sql,
    'historical assignment is not deleted': 'delete from public.tenant_order_assignments' not in sql,
    'RPC execution restricted to service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'SQL migration commits transaction': sql.strip().lower().endswith('commit;'),
}
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' ' + name)
print(f'{sum(checks.values())}/{len(checks)}')
raise SystemExit(0 if all(checks.values()) else 1)
