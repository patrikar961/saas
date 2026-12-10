from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261209_corner69_v83_gps_session_revalidation.sql').read_text(encoding='utf-8')
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
checks = {
    'geo-live appelle le RPC V83': 'db.rpc("tenant_courier_gps_live_save_v83"' in api,
    'Edge transmet uniquement le hash SHA-256 de la session': 'p_session_hash: await sha256(token)' in api,
    'le RPC exige un hash hexadécimal SHA-256': "p_session_hash !~ '^[0-9a-f]{64}$'" in sql,
    'le RPC recherche la session dans la même boutique': 'token_hash = p_session_hash' in sql and 'boutique_id = p_boutique_id' in sql,
    'le RPC vérifie le livreur lié à la session': 'courier_id = p_courier_id' in sql and 'v_session_courier is distinct from p_courier_id' in sql,
    'le RPC refuse les sessions expirées': 'expire_le > now()' in sql,
    'la session est verrouillée pendant la validation': 'for update' in sql.split('select courier_id into v_session_courier',1)[1].split(';',1)[0].lower(),
    'la validation de session intervient après le verrou boutique': sql.index('pg_advisory_xact_lock') < sql.index('select courier_id into v_session_courier'),
    'une session révoquée est refusée sans purger la position potentiellement récente': "if v_session_courier is distinct from p_courier_id then" in sql and 'return \'inactive\';' in sql.split('if v_session_courier is distinct',1)[1].split('end if;',1)[0],
    'les privilèges restent réservés à service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'le hash n’est jamais renvoyé au navigateur': 'p_session_hash' not in (ROOT / 'docs/courier-api.js').read_text(encoding='utf-8'),
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' - ' + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} checks passed")
if failed: raise SystemExit(1)
