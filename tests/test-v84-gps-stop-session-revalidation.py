from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261209_corner69_v84_gps_stop_session_revalidation.sql').read_text(encoding='utf-8').lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
checks = {
    'geo-stop appelle le RPC V84': 'db.rpc("tenant_courier_gps_live_stop_v84"' in api,
    'Edge transmet le hash SHA-256': 'p_session_hash: await sha256(token)' in api,
    'RPC exige un hash hexadécimal SHA-256': "p_session_hash !~ '^[0-9a-f]{64}$'" in sql,
    'RPC vérifie la session en base': 'from public.tenant_courier_sessions' in sql and 'token_hash = p_session_hash' in sql,
    'RPC isole la boutique': 'boutique_id = p_boutique_id' in sql,
    'RPC lie la session au livreur attendu': 'courier_id = p_courier_id' in sql,
    'RPC refuse une session expirée': 'expire_le > now()' in sql,
    'RPC verrouille la session': 'for update' in sql.split('select courier_id into v_session_courier', 1)[1].split(';', 1)[0],
    'verrou boutique avant revalidation': sql.index('pg_advisory_xact_lock') < sql.index('select courier_id into v_session_courier'),
    'RPC refuse un compte inactif': 'v_courier_active is distinct from true' in sql,
    'RPC ne purge pas si session invalide': 'if v_session_courier is distinct from p_courier_id then' in sql and 'return false;' in sql.split('if v_session_courier is distinct',1)[1].split('end if;',1)[0],
    'RPC réservé au service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
failed=[name for name,ok in checks.items() if not ok]
for name,ok in checks.items(): print(('PASS' if ok else 'FAIL')+' - '+name)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
