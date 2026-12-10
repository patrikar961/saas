#!/usr/bin/env python3
"""V107: vérifie le durcissement du chemin de résolution de la purge GPS."""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
M = ROOT / 'supabase/migrations'
source = (M / '20261209_corner69_v69_gps_retention_cleanup.sql').read_text(encoding='utf-8').lower()
patch = (M / '20261210_corner69_v107_harden_gps_cleanup_search_path.sql').read_text(encoding='utf-8').lower()
checks = []
def check(label, ok): checks.append((label, bool(ok)))
check('Migration V107 transactionnelle', patch.strip().startswith('-- corner69 v107') and 'begin;' in patch and patch.rstrip().endswith('commit;'))
check('Fonction de purge conservée en SECURITY DEFINER', 'create or replace function public.corner69_purge_stale_courier_positions()' in patch and 'security definer' in patch)
check('search_path commence par pg_catalog puis public', 'set search_path = pg_catalog, public' in patch)
check('pg_temp retiré du search_path durci', 'set search_path = public, pg_temp' not in patch and 'set search_path = pg_catalog, public, pg_temp' not in patch)
check('Purge limitée à la table des positions GPS live', 'delete from public.tenant_courier_live_positions' in patch and 'delete from public.tenant_order_assignments' not in patch)
check('Seuil de rétention de deux minutes inchangé', "now() - interval '2 minutes'" in patch and "now() - interval '2 minutes'" in source)
check('Droits PUBLIC, anon et authenticated révoqués', 'from public;' in patch and 'from anon, authenticated;' in patch)
check('Exécution réservée à service_role', 'to service_role' in patch)
check('La fonction retourne toujours le nombre de lignes supprimées', 'get diagnostics v_deleted = row_count' in patch and 'return v_deleted' in patch)
check('La cadence cron V69 reste inchangée à cinq minutes', "'*/5 * * * *'" in source and 'cron.schedule' in source)
for label, ok in checks:
    print(('PASS ' if ok else 'FAIL ') + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
