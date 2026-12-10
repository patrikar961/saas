from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261209_corner69_v86_atomic_courier_session_create.sql').read_text(encoding='utf-8').lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
checks = {
    'login appelle le successeur atomique V87': 'db.rpc("tenant_courier_session_create_v87"' in api,
    'login ne fait plus insertion directe de session': '.from("tenant_courier_sessions")\n          .insert(' not in api,
    'hash SHA-256 transmis': 'p_token_hash: await sha256(sessiontoken)' in api.lower(),
    'hash SHA-256 validé': "p_token_hash !~ '^[0-9a-f]{64}$'" in sql,
    'verrou boutique utilisé': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'livreur relu sous verrou': 'from public.tenant_couriers' in sql and 'for update' in sql,
    'compte inactif refusé': 'v_courier_active is distinct from true' in sql,
    'session créée seulement après contrôle actif': sql.index('if v_courier_active is distinct from true') < sql.index('insert into public.tenant_courier_sessions'),
    'expiration bornée à 12 heures': "interval '12 hours 1 minute'" in sql,
    'fonction réservée au service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'Edge refuse un résultat false': 'if (created !== true) return fail("accès refusé."' in api.lower(),
}
failed=[k for k,v in checks.items() if not v]
for k,v in checks.items(): print(('PASS' if v else 'FAIL')+' - '+k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
