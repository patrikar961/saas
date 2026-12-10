from pathlib import Path
root = Path(__file__).parents[1]
edge = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text()
sql = (root / 'supabase/migrations/20261210_corner69_v95_atomic_tracking_notes_read.sql').read_text()
block = edge.split('if (scope === "public" && action === "tracking-notes")', 1)[1].split('/* ====================== LIVREUR', 1)[0]
checks = {
    'Edge calls the atomic V95 RPC': 'tenant_courier_tracking_notes_read_v95' in block,
    'Edge sends boutique scope': 'p_boutique_id: bid' in block,
    'Edge sends normalized order reference': 'p_order_ref: ref' in block,
    'Edge sends SHA-256 token hash': 'p_tracking_hash: await sha256(suivi)' in block,
    'Edge returns generic 404 for invalid token or missing order': 'if (!trackingNotes) return fail("Suivi introuvable.", 404, origin)' in block,
    'Edge no longer performs split order and notes reads': 'from("tenant_orders")' not in block and 'from("tenant_order_notes")' not in block,
    'SQL uses the shared boutique advisory lock': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'SQL locks the order row during token validation': 'for update;' in sql.lower() and 'v_saved_hash is distinct from p_tracking_hash' in sql,
    'SQL builds notes in one ordered aggregate': "jsonb_agg(" in sql and 'order by q.cree_le asc' in sql,
    'SQL bounds the public note history to 100 rows': 'limit 100' in sql,
    'SQL joins courier names within tenant boundary': 'c.boutique_id = n.boutique_id and c.id = n.courier_id' in sql,
    'SQL returns an empty array when there are no notes': "'[]'::jsonb" in sql,
    'RPC execution is restricted to service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' ' + name)
print(f'{sum(checks.values())}/{len(checks)}')
raise SystemExit(0 if all(checks.values()) else 1)
