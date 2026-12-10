from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sql=(ROOT/"supabase/migrations/20261209_corner69_v87_atomic_one_time_link_login.sql").read_text().lower()
api=(ROOT/"supabase/functions/tenant-courier-api/index.ts").read_text()
checks={
 "login appelle RPC V87":"db.rpc(\"tenant_courier_session_create_v87\"" in api,
 "plus de consommation lien via REST":".update({ lien_utilise_le:" not in api,
 "secret courant revérifié":"v_secret_lookup is distinct from p_expected_secret_lookup" in sql,
 "mode d'accès revérifié":"v_mode is distinct from p_expected_mode" in sql,
 "mode attendu obligatoire":"p_expected_mode is null" in sql,
 "compte actif revérifié":"v_courier_active is distinct from true" in sql,
 "lien expiré refusé côté serveur":"v_link_expiry <= clock_timestamp()" in sql,
 "lien déjà utilisé refusé":"v_link_used is not null" in sql,
 'verrou boutique avant lecture':sql.index('pg_advisory_xact_lock') < sql.index('select actif, mode_acces'),
 'lien consommé avant création de session dans même transaction':sql.index('set lien_utilise_le') < sql.index('insert into public.tenant_courier_sessions'),
 "RPC réservé service_role":"from public, anon, authenticated" in sql and "to service_role" in sql,
 "durée de session bornée":"interval '12 hours 1 minute'" in sql,
}
failed=[k for k,v in checks.items() if not v]
for k,v in checks.items(): print(("PASS" if v else "FAIL")+" - "+k)
print(f"\n{len(checks)-len(failed)}/{len(checks)} checks passed")
if failed: raise SystemExit(1)
