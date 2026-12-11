from pathlib import Path

# V169 : la tournée passe par tenant_courier_tour_read_v169, qui DOIT déléguer à la lecture atomique v96
# (mêmes contrôles de session, d'affectation et d'option GPS) et rester réservée au service serveur.
def _v169_delegue_v96():
    from pathlib import Path as _P
    m = _P(__file__).resolve().parent.parent / "supabase/migrations/20261211_corner69_v169_parcours_metier_livreur.sql"
    if not m.exists():
        return False
    s = m.read_text(encoding="utf-8")
    return ("public.tenant_courier_tour_read_v96(p_boutique_id, p_courier_id, p_session_token_hash)" in s
            and "from public, anon, authenticated" in s and "to service_role;" in s and "grant execute" in s
            and s.count("grant execute") == 1)

root = Path(__file__).parents[1]
edge = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text()
sql = (root / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql').read_text()
block = edge.split('if (action === "tour")', 1)[1].split('if (action === "mark")', 1)[0]
checks = {
    'Edge uses the V96 atomic tour RPC': (('tenant_courier_tour_read_v96' in block) or ('tenant_courier_tour_read_v169' in block and _v169_delegue_v96())),
    'Edge passes the tenant id': 'p_boutique_id: bid' in block,
    'Edge passes the authenticated courier id': 'p_courier_id: me.id' in block,
    'Edge passes only the SHA-256 session hash': 'p_session_token_hash: await sha256(token)' in block,
    'Edge no longer performs split REST tour reads': all(x not in block for x in ['tenant_order_assignments', 'tenant_orders', 'tenant_order_geo', 'tenant_order_notes', 'suiviGpsClientActif']),
    'Edge returns the atomic snapshot directly': 'return json(tour, 200, origin)' in block,
    'SQL validates the tenant, courier and hash': all(x in sql for x in ['p_boutique_id is null', 'p_courier_id is null', "p_session_token_hash !~ '^[0-9a-f]{64}$'"]),
    'SQL takes the shared tenant advisory lock': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'SQL revalidates session under lock and checks expiry after row lock': 'and s.token_hash = p_session_token_hash' in sql and 'v_expiry <= v_now' in sql and 'for update;' in sql.lower() and sql.lower().index('for update;') < sql.index('v_now := clock_timestamp()'),
    'SQL locks and validates active courier': 'v_courier.actif is distinct from true' in sql,
    'SQL joins assignments and orders within tenant': 'o.boutique_id = a.boutique_id and o.id = a.order_id' in sql,
    'SQL scopes assignments to this courier': 'a.courier_id = p_courier_id' in sql,
    'SQL excludes non-delivery and terminal orders': "coalesce(o.client->>'mode', 'livraison') = 'livraison'" in sql and "o.statut not in ('annulee', 'archivee')" in sql,
    'SQL retains delivered orders for only 24 hours': "o.statut <> 'livree' or o.maj_le > v_now - interval '24 hours'" in sql,
    'SQL includes notes and geo in the same query': 'public.tenant_order_notes' in sql and 'public.tenant_order_geo' in sql,
    'SQL preserves visibility flags for amounts and items': 'v_courier.voir_montants' in sql and 'v_courier.voir_articles' in sql,
    'SQL bounds the tour to 200 stops and articles to 60': 'limit 200' in sql and 'limit 60' in sql,
    'SQL returns an empty array for an empty tour': "'[]'::jsonb" in sql,
    'RPC execution is restricted to service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' ' + name)
print(f'{sum(checks.values())}/{len(checks)}')
raise SystemExit(0 if all(checks.values()) else 1)
