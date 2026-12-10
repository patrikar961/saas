from pathlib import Path
root = Path(__file__).resolve().parents[1]
sql = (root / 'supabase/migrations/20261209_corner69_v69_gps_retention_cleanup.sql').read_text(encoding='utf-8')
checks = {
    'la purge cible uniquement la table des positions GPS live': 'delete from public.tenant_courier_live_positions' in sql,
    'la durée de conservation est limitée à deux minutes': "interval '2 minutes'" in sql,
    'la fonction de purge est SECURITY DEFINER avec search_path verrouillé': 'security definer' in sql.lower() and 'set search_path = public, pg_temp' in sql,
    'la fonction est interdite à anon et authenticated': 'revoke all on function public.corner69_purge_stale_courier_positions() from anon, authenticated' in sql,
    'seul service_role reçoit le droit explicite': 'grant execute on function public.corner69_purge_stale_courier_positions() to service_role' in sql,
    'le job cron est installé seulement si pg_cron existe': "to_regclass('cron.job') is not null" in sql and "to_regprocedure('cron.schedule(text,text,text)') is not null" in sql,
    'le nettoyage est planifié toutes les cinq minutes': "'*/5 * * * *'" in sql,
    'le nom du job permet une installation idempotente': 'corner69-gps-live-position-cleanup' in sql and 'cron.unschedule(jobid)' in sql,
}
for label, ok in checks.items():
    print(('OK' if ok else 'ECHEC') + ' - ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f'{len(checks)}/{len(checks)} contrôles réussis')
