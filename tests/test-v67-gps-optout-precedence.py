from pathlib import Path
root = Path(__file__).resolve().parents[1]
business = (root / 'supabase/functions/tenant-business-api/index.ts').read_text(encoding='utf-8')
sql = (root / 'supabase/migrations/20261209_corner69_v70_atomic_settings_gps.sql').read_text(encoding='utf-8')
courier = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
app = (root / 'docs/app.js').read_text(encoding='utf-8')
checks = {
    'OFF explicite à la racine prévaut sur les anciennes copies imbriquées': "when jsonb_typeof(p_data->'suivi_gps_client') = 'boolean'" in sql,
    'OFF explicite p_infos prévaut sur infos historique': sql.index("p_data->'p_infos'->'suivi_gps_client'") < sql.index("p_data->'infos'->'suivi_gps_client'"),
    'API livreur applique la même priorité de réglage': "{p_infos,suivi_gps_client}" in (root / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql').read_text(encoding='utf-8') and "{infos,suivi_gps_client}" in (root / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql').read_text(encoding='utf-8'),
    'consultation publique purge la position résiduelle si GPS désactivé': "'reason', 'merchant_disabled'" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8') and 'delete from public.tenant_courier_live_positions' in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'commande en préparation continue à être surveillée, commande terminale non': "'poll', not coalesce(v_status in ('livree', 'annulee', 'archivee'), false)" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'client arrête sa minuterie après désactivation commerçant': 'if (r && r.poll === false)' in app and 'window.clearInterval(minuteriePosition)' in app,
    'client affiche explicitement le choix du commerçant': 'Le commerçant a désactivé le partage GPS pour cette boutique.' in app,
}
for label, ok in checks.items():
    print(('OK' if ok else 'ECHEC') + ' - ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f'{len(checks)}/{len(checks)} contrôles réussis')
