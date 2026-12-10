from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261209_corner69_v85_gps_wallclock_session_expiry.sql').read_text(encoding='utf-8').lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
checks = {
    'geo-live RPC V83 conservé': 'tenant_courier_gps_live_save_v83' in sql and 'tenant_courier_gps_live_save_v83' in api,
    'geo-stop RPC V84 conservé': 'tenant_courier_gps_live_stop_v84' in sql and 'tenant_courier_gps_live_stop_v84' in api,
    'expiration réelle geo-live': 'expire_le > clock_timestamp()' in sql.split('tenant_courier_gps_live_save_v83', 1)[1].split('$$;', 1)[0],
    'expiration réelle geo-stop': 'expire_le > clock_timestamp()' in sql.split('tenant_courier_gps_live_stop_v84', 1)[1].split('$$;', 1)[0],
    'aucun contrôle session avec now() dans V85': 'expire_le > now()' not in sql,
    'hash de session vérifié': "p_session_hash !~ '^[0-9a-f]{64}$'" in sql,
    'sessions liées à la boutique': sql.count('boutique_id = p_boutique_id') >= 2,
    'sessions liées au livreur': sql.count('courier_id = p_courier_id') >= 2,
    'verrou boutique avant vérification de session': sql.count('pg_advisory_xact_lock') == 2,
    'comptes inactifs refusés': sql.count('v_courier_active is distinct from true') == 2,
    'fonctions réservées au service_role': sql.count('to service_role') == 2 and sql.count('from public, anon, authenticated') == 2,
}
failed = [k for k,v in checks.items() if not v]
for k,v in checks.items(): print(('PASS' if v else 'FAIL') + ' - ' + k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
