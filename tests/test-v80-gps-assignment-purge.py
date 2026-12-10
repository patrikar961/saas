from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261209_corner69_v80_atomic_gps_assignment_purge.sql').read_text(encoding='utf-8')
checks = {
    'la tournée prend le verrou GPS boutique': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'le verrou GPS est pris avant le verrou historique de tournée': sql.index('::text, 70070') < sql.index('::text, 53053'),
    'le retrait purge la position live': 'delete from public.tenant_courier_live_positions' in sql and 'any(p_remove_order_ids)' in sql,
    'la réaffectation est détectée contre le livreur existant': 'a.courier_id = x.courier_id' in sql,
    'une affectation nouvelle ou différente purge la position': 'not exists (' in sql and 'a.courier_id = x.courier_id' in sql and 'where p.boutique_id = p_boutique_id' in sql,
    'la purge intervient avant le nouvel upsert': sql.index('delete from public.tenant_courier_live_positions p') < sql.index('insert into public.tenant_order_assignments'),
    'le même livreur peut conserver sa position lors du réordonnancement': 'and a.courier_id = x.courier_id' in sql,
    'le RPC garde la validation des coursiers actifs': 'c.actif' in sql,
    'le RPC garde la validation des commandes livrables': "coalesce(o.statut, '') not in ('annulee', 'archivee', 'livree')" in sql,
    'le RPC reste réservé à service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
}
for label, ok in checks.items(): print(('OK' if ok else 'FAIL') + ' - ' + label)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles de révocation GPS à la réaffectation réussis")
if not all(checks.values()): raise SystemExit(1)
