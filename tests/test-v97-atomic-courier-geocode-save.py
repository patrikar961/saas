from pathlib import Path
root = Path(__file__).parents[1]
edge = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text()
sql = (root / 'supabase/migrations/20261210_corner69_v97_atomic_courier_geocode_save.sql').read_text()
block = edge.split('if (action === "geo")', 1)[1].split('return fail("Action non autorisée."', 1)[0]
checks = {
    'Edge uses the V97 RPC, not a direct geo upsert': 'tenant_courier_order_geo_save_v97' in block and '.upsert(' not in block,
    'Edge passes the tenant, resolved order and session courier': all(x in block for x in ['p_boutique_id: bid', 'p_order_id: order.id', 'p_courier_id: me.id']),
    'Edge passes only the SHA-256 session hash': 'p_session_token_hash: await sha256(token)' in block,
    'Edge validates coordinates before RPC': 'Number.isFinite(lat)' in block and 'Math.abs(lng) > 180' in block,
    'Edge rejects stale session or assignment': 'saved !== true' in block and '409' in block,
    'SQL validates tenant, order, courier and hash': all(x in sql for x in ['p_boutique_id is null', 'p_order_id is null', 'p_courier_id is null', "p_session_token_hash !~ '^[0-9a-f]{64}$'"]),
    'SQL validates coordinate and address-hash bounds': all(x in sql for x in ['p_lat < -90', 'p_lat > 90', 'p_lng < -180', 'p_lng > 180', 'length(p_adresse_hash) > 64']),
    'SQL takes the shared tenant lock': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'SQL revalidates the session and wall-clock expiry under lock': 'and s.token_hash = p_session_token_hash' in sql and 'for update;' in sql.lower() and 'v_now := clock_timestamp()' in sql and 'v_expiry <= v_now' in sql,
    'SQL locks and validates the active courier': 'from public.tenant_couriers c' in sql and 'v_active is distinct from true' in sql and 'for update;' in sql.lower(),
    'SQL locks the tenant order and validates delivery state': 'from public.tenant_orders o' in sql and 'for update;' in sql.lower() and "coalesce(v_order.client->>'mode', 'livraison') <> 'livraison'" in sql,
    'SQL locks and validates the current courier assignment': 'from public.tenant_order_assignments a' in sql and 'a.courier_id = p_courier_id' in sql and 'if not found then' in sql,
    'SQL upserts geocode only after all checks': sql.index('insert into public.tenant_order_geo') > sql.index('from public.tenant_order_assignments a'),
    'RPC is restricted to service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' ' + name)
print(f'{sum(checks.values())}/{len(checks)}')
raise SystemExit(0 if all(checks.values()) else 1)
