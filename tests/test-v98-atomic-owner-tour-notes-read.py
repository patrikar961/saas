from pathlib import Path
root = Path(__file__).parents[1]
edge = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text()
sql = (root / 'supabase/migrations/20261210_corner69_v98_atomic_owner_tour_notes_read.sql').read_text()
tour = edge.split('if (action === "tour-list")', 1)[1].split('if (action === "tour-set")', 1)[0]
notes = edge.split('if (action === "notes-list")', 1)[1].split('return fail("Action non autorisée."', 1)[0]
checks = {
    'tour-list uses one V98 RPC': 'tenant_courier_owner_tour_list_read_v98' in tour and 'db.from(' not in tour,
    'tour-list passes the authenticated tenant id': 'p_boutique_id: bid' in tour,
    'tour-list preserves the response contract': 'affectations: Array.isArray(data) ? data : []' in tour,
    'notes-list validates the reference': 'if (!ref)' in notes,
    'notes-list uses one V98 RPC': 'tenant_courier_owner_notes_read_v98' in notes and 'db.from(' not in notes,
    'notes-list passes tenant and normalized reference': 'p_boutique_id: bid' in notes and 'p_order_ref: ref' in notes,
    'notes-list distinguishes missing orders': 'data === null' in notes and '404' in notes,
    'tour SQL validates tenant id': 'if p_boutique_id is null' in sql,
    'tour SQL joins assignments to orders within same tenant': 'o.boutique_id = a.boutique_id and o.id = a.order_id' in sql,
    'tour SQL preserves 500-row cap and stable ordered JSON': 'limit 500' in sql and "'[]'::jsonb" in sql and 'order by a.courier_id, a.position, o.cree_le' in sql,
    'both SQL reads take shared boutique advisory lock': sql.count('pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))') == 2,
    'notes SQL validates reference bounds': 'length(btrim(p_order_ref)) < 1' in sql and 'length(p_order_ref) > 40' in sql,
    'notes SQL locks the resolved order': 'and o.ref = upper(btrim(p_order_ref))' in sql and 'for update;' in sql.lower(),
    'notes SQL caps and orders results': 'limit 100' in sql and 'order by nn.cree_le asc' in sql,
    'both RPCs are restricted to service_role': sql.count('from public, anon, authenticated') == 2 and sql.count('to service_role') == 2,
    'SQL transaction is explicitly committed': sql.strip().lower().endswith('commit;'),
}
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' ' + name)
print(f'{sum(checks.values())}/{len(checks)}')
raise SystemExit(0 if all(checks.values()) else 1)
