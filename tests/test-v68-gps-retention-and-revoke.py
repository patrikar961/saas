from pathlib import Path
root = Path(__file__).resolve().parents[1]
api = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
mapjs = (root / 'docs/livreur-map.js').read_text(encoding='utf-8')
checks = {
    'commande livrée, annulée ou archivée identifiée comme terminale': "v_status in ('livree', 'annulee', 'archivee')" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'position GPS purgée pour une commande terminale': 'delete from public.tenant_courier_live_positions' in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'consultation client arrêtée pour une commande terminale': "'poll', not coalesce(v_status in ('livree', 'annulee', 'archivee'), false)" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'position de plus de deux minutes considérée périmée': "v_position.maj_le >= v_now - interval '120 seconds'" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'position périmée supprimée au lieu d’être conservée': 'if found and not v_recent then' in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8') and 'delete from public.tenant_courier_live_positions' in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'passage du réglage GPS ON vers OFF détecté': 'var partageEtaitAutorise = etat.suiviGpsAutorise;' in mapjs and 'if (!etat.suiviGpsAutorise)' in mapjs,
    'arrêt du watch GPS local lors de la désactivation': 'navigator.geolocation.clearWatch(etat.watch); etat.watch = null;' in mapjs,
    'purge serveur demandée même si le watch local est déjà arrêté': 'if (partageEtaitAutorise && etat.arreterPartage)' in mapjs,
}
for label, ok in checks.items():
    print(('OK' if ok else 'ECHEC') + ' - ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f'{len(checks)}/{len(checks)} contrôles réussis')
