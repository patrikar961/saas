from pathlib import Path
root = Path(__file__).resolve().parents[1]
app = (root / 'docs/app.js').read_text(encoding='utf-8')
api = (root / 'docs/courier-api.js').read_text(encoding='utf-8')
fn = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
checks = {
    'carte Leaflet chargée à la demande': 'chargerCartePositionClient' in app and 'leaflet.min.js' in app,
    'fond OpenStreetMap avec attribution': 'tile.openstreetmap.org/{z}/{x}/{y}.png' in app and 'openstreetmap.org/copyright' in app,
    'marqueur déplacé à chaque position': 'marqueurPositionClient.setLatLng([lat, lng])' in app,
    'carte recentrée sur la dernière position': 'cartePositionClient.panTo([lat, lng]' in app,
    'instance Leaflet détruite en cas de perte réseau': 'function retirerCartePosition() {\n        if (cartePositionClient) { try { cartePositionClient.remove(); } catch (e) {} }\n        cartePositionClient = null;' in app and '}).catch(function () {\n          retirerCartePosition();' in app,
    'coordonnées bornées avant affichage': 'lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180' in app,
    'mise à jour automatique conservée': '}, 15000);' in app,
    'lecture publique par jeton de commande': 'positionSuivi: function (ref, token)' in api,
    'API appelle la lecture SQL qui vérifie toujours opt-in commerçant': 'tenant_courier_tracking_gps_read_v88' in fn and 'tenant_setting_gps_enabled' in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'position expirée au-delà de 120 secondes': "v_position.maj_le >= v_now - interval '120 seconds'" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
}
for label, ok in checks.items():
    print(('OK' if ok else 'ECHEC') + ' - ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f'{len(checks)}/{len(checks)} contrôles réussis')
