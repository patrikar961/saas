from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
edge = (ROOT / "supabase/functions/tenant-courier-api/index.ts").read_text(encoding="utf-8")
sql = (ROOT / "supabase/migrations/20261209_corner69_v77_atomic_gps_live_save.sql").read_text(encoding="utf-8")
sql82 = (ROOT / "supabase/migrations/20261209_corner69_v82_atomic_courier_gps_revoke.sql").read_text(encoding="utf-8")
settings = (ROOT / "supabase/migrations/20261209_corner69_v70_atomic_settings_gps.sql").read_text(encoding="utf-8")
checks = {
    "geo-live passe par le RPC atomique V83": 'db.rpc("tenant_courier_gps_live_save_v83"' in edge and "tenant_courier_gps_live_save_v83" in (ROOT / "supabase/migrations/20261209_corner69_v83_gps_session_revalidation.sql").read_text(encoding="utf-8"),
    "geo-stop passe par le RPC atomique V84 avec revalidation de session": 'db.rpc("tenant_courier_gps_live_stop_v84"' in edge and "tenant_courier_gps_live_stop_v84" in (ROOT / "supabase/migrations/20261209_corner69_v84_gps_stop_session_revalidation.sql").read_text(encoding="utf-8"),
    "le RPC d'arrêt prend le verrou commun": "tenant_courier_gps_live_stop" in sql and sql.count("pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))") == 2,
    "geo-live ne fait plus d'upsert direct des positions": 'from("tenant_courier_live_positions").upsert' not in edge,
    "le RPC V77 prend le verrou advisory de V70": "pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))" in sql and "pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))" in settings,
    "le RPC relit le réglage GPS sous verrou": "from public.tenant_settings" in sql and "tenant_setting_gps_enabled(coalesce(v_settings" in sql,
    "le RPC refuse une commande hors statut expédiée": "v_status is distinct from 'expediee'" in sql,
    "le RPC verrouille la commande avant de vérifier son statut": "where boutique_id = p_boutique_id and id = p_order_id\n  for update" in sql,
    "le RPC verrouille l'affectation du livreur": "from public.tenant_order_assignments\n  where boutique_id = p_boutique_id and order_id = p_order_id\n  for update" in sql,
    "le RPC vérifie l'affectation au bon livreur": "v_assigned_courier is distinct from p_courier_id" in sql82,
    "le RPC vérifie aussi que le compte livreur est actif": "v_courier_active is distinct from true" in sql82,
    "le RPC supprime une position si OFF": "if not public.tenant_setting_gps_enabled" in sql and "delete from public.tenant_courier_live_positions" in sql,
    "geo-live ne contourne pas le verrou par une purge directe": 'from("tenant_courier_live_positions").delete()' not in edge.split('if (action === "geo-live")', 1)[1].split('if (action === "geo")', 1)[0],
    "exécution des RPC réservée à service_role": sql.count("from public, anon, authenticated") >= 2 and sql.count("to service_role") >= 2,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("OK" if ok else "FAIL") + " - " + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles de révocation atomique réussis")
if failed:
    raise SystemExit(1)
