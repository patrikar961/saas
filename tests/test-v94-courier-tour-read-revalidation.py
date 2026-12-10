from pathlib import Path
root = Path(__file__).parents[1]
edge = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text()
sql = (root / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql').read_text()
block = edge.split('if (action === "tour")', 1)[1].split('if (action === "mark")', 1)[0]
checks = {
    'V94 multi-read fallback is superseded by the V96 atomic RPC': 'tenant_courier_tour_read_v96' in block,
    'session hash is passed for database-side revalidation': 'p_session_token_hash: await sha256(token)' in block,
    'database locks and validates the current session': 'for update;' in sql.lower() and 'v_expiry <= v_now' in sql,
    'database validates that the session belongs to this courier': 's.courier_id = p_courier_id' in sql,
    'database validates the courier remains active': 'v_courier.actif is distinct from true' in sql,
    'assignments are selected only for the current courier': 'a.courier_id = p_courier_id' in sql,
    'the complete tour is assembled in a single aggregate query': 'jsonb_agg(q.commande order by q.position, q.cree_le)' in sql,
    'orders and assignments are tenant-scoped': 'o.boutique_id = a.boutique_id and o.id = a.order_id' in sql,
    'final response is returned from the atomic RPC': 'return json(tour, 200, origin)' in block,
    'RPC remains service_role-only': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' ' + name)
print(f'{sum(checks.values())}/{len(checks)}')
raise SystemExit(0 if all(checks.values()) else 1)
