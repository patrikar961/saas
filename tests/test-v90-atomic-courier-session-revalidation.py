from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261210_corner69_v90_atomic_courier_session_revalidation.sql').read_text().lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
block = api[api.index('if (action === "mark")'):api.index('if (action === "note")')]
checks = {
    'la route mark appelle le RPC V90': 'db.rpc("tenant_courier_order_mark_v90"' in block,
    'le hash de session courant est transmis': 'p_session_token_hash: await sha256(token)' in block,
    'le RPC vérifie le hash au format SHA-256': "p_session_token_hash !~ '^[0-9a-f]{64}$'" in sql,
    'le verrou boutique précède la revalidation': sql.index('pg_advisory_xact_lock') < sql.index('from public.tenant_courier_sessions'),
    'la session est recherchée par boutique, livreur et hash': all(x in sql for x in ['boutique_id = p_boutique_id','courier_id = p_courier_id','token_hash = p_session_token_hash']),
    'la session est verrouillée': 'for update' in sql[sql.index('from public.tenant_courier_sessions'):sql.index('select actif')],
    'expiration vérifiée avec horloge PostgreSQL après verrou': 'v_session_expiry <= clock_timestamp()' in sql,
    'le statut actif du livreur est revérifié': 'v_courier_active is distinct from true' in sql,
    'la transition et purge restent atomiques': "if p_new_status = 'livree' then" in sql and 'delete from public.tenant_courier_live_positions' in sql,
    'RPC réservé au service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'les conflits renvoient 409': 'if (changed !== true) return fail(' in block,
}
failed=[]
for k,v in checks.items():
    print(('PASS' if v else 'FAIL') + ' - ' + k)
    if not v: failed.append(k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
