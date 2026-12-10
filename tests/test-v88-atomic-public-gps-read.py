from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text().lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
block = api[api.index('if (scope === "public" && action === "tracking-gps")'):api.index('if (scope === "public" && action === "tracking-notes")')]
checks = {
    'la route publique appelle le RPC V88': 'db.rpc("tenant_courier_tracking_gps_read_v88"' in block,
    'plus de lecture REST séparée de la commande': 'from("tenant_orders")' not in block,
    'plus de lecture REST séparée des positions': 'from("tenant_courier_live_positions")' not in block,
    'le verrou boutique est pris avant les lectures': sql.index('pg_advisory_xact_lock') < sql.index('from public.tenant_orders'),
    'le hash du jeton est revérifié en SQL': 'v_saved_hash is distinct from p_tracking_hash' in sql,
    'le réglage GPS est relu sous verrou': 'tenant_setting_gps_enabled(coalesce(v_settings' in sql,
    'OFF purge avant de répondre': sql.index('if not public.tenant_setting_gps_enabled') < sql.index("'merchant_disabled'") and 'delete from public.tenant_courier_live_positions' in sql,
    'la commande doit être en cours de livraison': "v_status is distinct from 'expediee'" in sql,
    'les commandes terminales purgent leur position': "v_status in ('livree', 'annulee', 'archivee')" in sql,
    'les positions de plus de 120 secondes sont refusées': "interval '120 seconds'" in sql,
    'les dates futures sont refusées': 'v_position.maj_le <= v_now' in sql,
    'les coordonnées ne sont retournées que si récentes': 'if v_recent then' in sql and "'position', jsonb_build_object" in sql,
    'RPC réservé au service_role': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'réponse introuvable uniforme si jeton faux': 'if (!tracking) return fail("Suivi introuvable.", 404, origin);' in block,
}
failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS' if v else 'FAIL') + ' - ' + k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
