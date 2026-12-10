from pathlib import Path

root = Path(__file__).resolve().parents[1]
biz = (root / "supabase/functions/tenant-business-api/index.ts").read_text(encoding="utf-8")
sql = (root / "supabase/migrations/20261209_corner69_v70_atomic_settings_gps.sql").read_text(encoding="utf-8")
courier = (root / "supabase/functions/tenant-courier-api/index.ts").read_text(encoding="utf-8")
settings = (root / "docs/reglages.js").read_text(encoding="utf-8")
central = (root / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
checks = {
    "la RPC SQL lit le réglage à la racine": "p_data->'suivi_gps_client'" in sql,
    "la RPC SQL lit aussi l'ancien format infos": "p_data->'infos'->'suivi_gps_client'" in sql,
    "la RPC SQL lit aussi le format p_infos": "p_data->'p_infos'->'suivi_gps_client'" in sql,
    "l'API confie la comparaison et la sauvegarde à la RPC atomique": 'db.rpc("tenant_settings_save_atomic"' in biz,
    "le GPS reste désactivé si aucune forme ne vaut true": "else false" in sql,
    "la lecture SQL de tournée reconnaît les trois formes de réglage": "v_settings->'suivi_gps_client'" in (root / "supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql").read_text(encoding="utf-8") and "{p_infos,suivi_gps_client}" in (root / "supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql").read_text(encoding="utf-8") and "{infos,suivi_gps_client}" in (root / "supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql").read_text(encoding="utf-8"),
    "l'écran Réglages enregistre encore le format p_infos": "p_infos: {" in settings and "suivi_gps_client:" in settings,
    "la console centrale enregistre le format racine": "parsed.suivi_gps_client = !!(gps && gps.checked)" in central,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles V65 réussis")
