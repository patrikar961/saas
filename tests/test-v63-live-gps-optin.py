from pathlib import Path
root = Path(__file__).resolve().parents[1]
api = (root / 'supabase/functions/tenant-courier-api/index.ts').read_text(encoding='utf-8')
biz = (root / 'supabase/functions/tenant-business-api/index.ts').read_text(encoding='utf-8')
settings = (root / 'docs/tenant-central-gestion.js').read_text(encoding='utf-8')
courier = (root / 'docs/livreur.js').read_text(encoding='utf-8')
mapjs = (root / 'docs/livreur-map.js').read_text(encoding='utf-8')
client = (root / 'docs/courier-api.js').read_text(encoding='utf-8')
app = (root / 'docs/app.js').read_text(encoding='utf-8')
sql = (root / 'supabase/migrations/20261209_corner69_v63_live_courier_gps.sql').read_text(encoding='utf-8')
checks = {
    'le suivi est OFF si aucun réglage explicite true': "v_gps_enabled boolean := false" in (root / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql').read_text(encoding='utf-8') and "v_gps_enabled := (v_settings->>'suivi_gps_client')::boolean" in (root / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql').read_text(encoding='utf-8'),
    'le GPS live a une table distincte du cache des adresses': 'tenant_courier_live_positions' in sql and 'tenant_order_geo' not in sql,
    'la table live est fermée aux navigateurs': 'enable row level security' in sql and 'revoke all' in sql and 'grant all' in sql,
    'le serveur refuse les positions si le commerçant a désactivé le suivi': 'tenant_setting_gps_enabled(coalesce(v_settings' in (root / 'supabase/migrations/20261209_corner69_v83_gps_session_revalidation.sql').read_text(encoding='utf-8') and 'tenant_courier_tracking_gps_read_v88' in api and "'reason', 'merchant_disabled'" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'le serveur limite le partage aux commandes en cours de livraison': 'found.o.statut !== "expediee"' in api,
    'le client doit fournir le jeton de suivi de sa commande': 'p_tracking_hash' in api and 'v_saved_hash is distinct from p_tracking_hash' in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'les positions client périmées ne sont pas retournées': "v_position.maj_le >= v_now - interval '120 seconds'" in (root / 'supabase/migrations/20261210_corner69_v88_atomic_public_gps_read.sql').read_text(encoding='utf-8'),
    'le serveur limite aussi la fréquence des envois GPS sous verrou SQL': 'tenant_courier_gps_live_save_v83' in api and "interval '8 seconds'" in (root / 'supabase/migrations/20261209_corner69_v79_atomic_gps_throttle.sql').read_text(encoding='utf-8'),
    'la déconnexion du livreur coupe et purge son partage GPS': 'action === \"geo-stop\"' in api and 'request(\"geo-stop\", {})' in client,
    'le bouton arrêter le partage purge les positions côté serveur': 'arreterPartage: API.livreurStopGeo' in courier and 'etat.arreterPartage()' in mapjs,
    'le partage se coupe lorsque la page passe en arrière-plan': 'document.hidden && etat.watch !== null' in mapjs,
    "la livraison terminée purge sa dernière position": "if p_new_status = 'livree' then" in (root / 'supabase/migrations/20261210_corner69_v90_atomic_courier_session_revalidation.sql').read_text(encoding='utf-8') and 'delete from public.tenant_courier_live_positions' in (root / 'supabase/migrations/20261210_corner69_v90_atomic_courier_session_revalidation.sql').read_text(encoding='utf-8'),
    'le commerçant dispose d’un interrupteur dédié dans sa console': 'id="c46-gps-optin"' in settings,
    'l’option commerçant est persistée dans les réglages tenant': 'parsed.suivi_gps_client = !!(gps && gps.checked)' in settings,
    'la désactivation purge les dernières positions': 'delete().eq("boutique_id", boutique.id)' in biz,
    'le livreur doit déclencher explicitement le partage depuis son appareil': 'Partager ma position avec les clients' in mapjs and 'watchPosition' in mapjs,
    'le partage s’arrête côté navigateur quand le commerçant coupe l’option': 'if (!etat.suiviGpsAutorise)' in mapjs and 'partageEtaitAutorise && etat.arreterPartage' in mapjs,
    'le client dispose d’une lecture GPS avec son jeton': 'positionSuivi: function' in client and 'positionLivreurClient' in app,
    'les appels live sont distincts du géocodage d’adresse': 'geoLive: function' in client and 'action === "geo-live"' in api,
}
for label, ok in checks.items():
    print(('PASS' if ok else 'FAIL') + ' — ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f'\n{sum(checks.values())}/{len(checks)} contrôles V63 réussis')
