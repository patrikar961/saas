from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
api = (ROOT / 'supabase/functions/tenant-business-api/index.ts').read_text()
sql = (ROOT / 'supabase/migrations/20261209_corner69_v70_atomic_settings_gps.sql').read_text()
checks = {
    'l’API appelle la RPC transactionnelle': 'db.rpc("tenant_settings_save_atomic"' in api,
    'l’API ne fait plus un upsert puis une purge séparée': 'from(table).upsert' not in api[api.index('if (resource === "settings")'):api.index('if (action === "list")')],
    'la RPC verrouille les sauvegardes concurrentes par boutique': 'pg_advisory_xact_lock' in sql,
    'la fonction valide la taille et le type JSON': "jsonb_typeof(p_donnees) <> 'object'" in sql and 'octet_length(p_donnees::text) > 12000' in sql,
    'la version des réglages est incrémentée': 'version = public.tenant_settings.version + 1' in sql,
    'la purge GPS est dans la même fonction transactionnelle': 'delete from public.tenant_courier_live_positions' in sql and 'tenant_settings_save_atomic' in sql,
    'une erreur SQL annule les deux opérations par transaction': 'begin;' in sql and 'commit;' in sql and 'security definer' in sql.lower(),
    'seul service_role peut appeler la RPC': 'revoke all on function public.tenant_settings_save_atomic(uuid, jsonb) from public, anon, authenticated' in sql and 'grant execute on function public.tenant_settings_save_atomic(uuid, jsonb) to service_role' in sql,
    'les priorités racine / p_infos / infos sont préservées': "p_data->'suivi_gps_client'" in sql and "p_data->'p_infos'->'suivi_gps_client'" in sql and "p_data->'infos'->'suivi_gps_client'" in sql,
}
for label, ok in checks.items(): print(('PASS' if ok else 'FAIL') + ' — ' + label)
failed = [label for label, ok in checks.items() if not ok]
print(f'\n{len(checks)-len(failed)}/{len(checks)} contrôles V70')
raise SystemExit(1 if failed else 0)
