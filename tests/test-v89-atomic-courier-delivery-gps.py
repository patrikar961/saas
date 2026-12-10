from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261210_corner69_v89_atomic_courier_delivery_gps_purge.sql').read_text().lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
block = api[api.index('if (action === "mark")'):api.index('if (action === "note")')]
checks = {
    'la route mark appelle le RPC V90 successeur de V89': 'db.rpc("tenant_courier_order_mark_v90"' in block,
    'aucune mise à jour REST séparée du statut': '.from("tenant_orders").update' not in block,
    'aucune purge REST séparée': '.from("tenant_courier_live_positions").delete' not in block,
    'verrou GPS boutique pris avant les verrous métier': sql.index('pg_advisory_xact_lock') < sql.index('from public.tenant_orders'),
    'statut attendu contrôlé sous verrou': 'v_status is distinct from p_expected_status' in sql,
    'affectation du livreur revérifiée sous verrou': 'v_assigned_courier is distinct from p_courier_id' in sql,
    'transitions autorisées strictement bornées': "p_new_status not in ('expediee','livree')" in sql,
    'livraison et purge dans la même fonction': "if p_new_status = 'livree' then" in sql and 'delete from public.tenant_courier_live_positions' in sql,
    'RPC réservé au service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'conflit de statut renvoie 409 côté API': 'if (changed !== true) return fail(' in block,
}
failed=[]
for k,v in checks.items():
    print(('PASS' if v else 'FAIL') + ' - ' + k)
    if not v: failed.append(k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
