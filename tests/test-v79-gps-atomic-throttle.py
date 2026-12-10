from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
edge = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
sql = (ROOT / 'supabase/migrations/20261209_corner69_v83_gps_session_revalidation.sql').read_text(encoding='utf-8')
checks = {
    'geo-live appelle le RPC atomique V83': 'db.rpc("tenant_courier_gps_live_save_v83"' in edge,
    'le contrôle throttle séparé a disparu de l Edge Function': 'previousPosition' not in edge and 'previousError' not in edge,
    'le RPC prend le verrou boutique commun V70': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'le réglage GPS est contrôlé avant le throttle': sql.index('tenant_setting_gps_enabled') < sql.index("return 'throttled'"),
    'le statut et l affectation sont vérifiés avant le throttle': sql.index('v_assigned_courier is distinct from p_courier_id') < sql.index("return 'throttled'"),
    'le throttle est limité à la même identité livreur': 'v_last_courier = p_courier_id' in sql,
    'le délai de huit secondes est contrôlé dans SQL': "interval '8 seconds'" in sql,
    'le nouveau livreur peut écraser immédiatement une ancienne position': 'on conflict (boutique_id, order_id) do update' in sql and 'courier_id = excluded.courier_id' in sql,
    'les statuts saved/throttled/inactive sont traités': all(x in edge for x in ('saved', 'throttled', 'inactive')),
    'le RPC reste réservé à service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
for label, ok in checks.items(): print(('OK' if ok else 'FAIL') + ' - ' + label)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles anti-throttle atomique réussis")
if not all(checks.values()): raise SystemExit(1)
