#!/usr/bin/env python3
"""V108: vérifie que la purge SECURITY DEFINER ne résout rien via public/pg_temp."""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
M = ROOT / 'supabase/migrations'
patch = (M / '20261210_corner69_v108_harden_gps_cleanup_search_path.sql').read_text(encoding='utf-8').lower()
checks = []
def check(label, ok): checks.append((label, bool(ok)))
check('Migration V108 transactionnelle', patch.strip().startswith('-- corner69 v108') and 'begin;' in patch and patch.rstrip().endswith('commit;'))
check('Fonction SECURITY DEFINER conservée', 'create or replace function public.corner69_purge_stale_courier_positions()' in patch and 'security definer' in patch)
check('search_path limité au seul pg_catalog', 'set search_path = pg_catalog' in patch and 'set search_path = pg_catalog, public' not in patch)
check('Aucun schéma inscriptible dans le search_path', 'set search_path = public' not in patch and 'pg_temp' not in patch)
check('Table cible qualifiée explicitement', 'delete from public.tenant_courier_live_positions' in patch)
check('Aucune autre table supprimée', 'delete from public.tenant_order_assignments' not in patch and 'delete from tenant_' not in patch)
check('Rétention de deux minutes inchangée', "now() - interval '2 minutes'" in patch)
check('Droits PUBLIC, anon et authenticated révoqués', 'from public;' in patch and 'from anon, authenticated;' in patch)
check('Exécution réservée à service_role', 'to service_role' in patch)
check('Retour du nombre de lignes supprimées conservé', 'get diagnostics v_deleted = row_count' in patch and 'return v_deleted' in patch)
for label, ok in checks:
    print(('PASS ' if ok else 'FAIL ') + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
