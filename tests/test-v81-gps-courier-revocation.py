from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
edge = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
sql = (ROOT / 'supabase/migrations/20261209_corner69_v82_atomic_courier_gps_revoke.sql').read_text(encoding='utf-8')
checks = {
    'la désactivation appelle le RPC atomique avant la mise à jour': edge.index('tenant_courier_disable_atomic_v82') < edge.index('from("tenant_couriers").update(fields)'),
    'le RPC marque le livreur inactif sous verrou': 'set actif = false' in sql and 'pg_advisory_xact_lock' in sql,
    'le RPC supprime les sessions dans la même transaction': 'delete from public.tenant_courier_sessions' in sql,
    'le RPC purge les positions GPS du bon livreur et de la bonne boutique': 'where boutique_id = p_boutique_id and courier_id = p_courier_id' in sql,
    'geo-live refuse un livreur déjà désactivé': 'v_courier_active is distinct from true' in sql and "return 'inactive';" in sql,
    'la révocation et geo-live partagent le même verrou': sql.count('pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))') >= 2,
    'la suppression livreur passe par le RPC atomique de vérification historique': 'db.rpc("tenant_courier_delete_if_unused_v82"' in edge and 'deleted === "has_history"' in edge,
    'les fonctions SQL restent réservées à service_role': sql.count('to service_role') >= 2 and sql.count('from public, anon, authenticated') >= 2,
}
for label, ok in checks.items(): print(('OK' if ok else 'FAIL') + ' - ' + label)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles de révocation atomique réussis")
if not all(checks.values()): raise SystemExit(1)
