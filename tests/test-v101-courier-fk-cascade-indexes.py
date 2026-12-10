#!/usr/bin/env python3
"""V101: vérifie les index enfants des FK qui ciblent un livreur."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
MIG = ROOT / 'supabase/migrations/20261210_corner69_v101_courier_fk_cascade_indexes.sql'
BASE = ROOT / 'supabase/migrations/20261209_corner69_v50_courier_tours.sql'
GPS = ROOT / 'supabase/migrations/20261209_corner69_v63_live_courier_gps.sql'
v101 = MIG.read_text(encoding='utf-8').lower()
base = BASE.read_text(encoding='utf-8').lower()
gps = GPS.read_text(encoding='utf-8').lower()
checks = []
def check(label, condition): checks.append((label, bool(condition)))
for table, index in [
    ('tenant_courier_sessions', 'tenant_courier_sessions_store_courier_idx'),
    ('tenant_order_notes', 'tenant_order_notes_store_courier_idx'),
    ('tenant_courier_live_positions', 'tenant_courier_live_positions_store_courier_idx'),
]:
    pattern = rf'create index if not exists {index}\s+on public\.{table}\s*\(boutique_id,\s*courier_id\)'
    check(f'{table}: index boutique_id/courier_id', re.search(pattern, v101))
check('Migration idempotente via IF NOT EXISTS', v101.count('create index if not exists') == 3)
check('Migration transactionnelle', re.search(r'^begin;\s', v101, re.M) is not None and re.search(r'commit;\s*$', v101) is not None)
check('Sessions possèdent bien une FK composite vers livreur', re.search(r'foreign key\s*\(boutique_id,\s*courier_id\).*?references public\.tenant_couriers', base, re.S))
check('Notes possèdent bien une FK composite vers livreur', re.search(r'create table if not exists public\.tenant_order_notes.*?foreign key\s*\(boutique_id,\s*courier_id\).*?references public\.tenant_couriers', base, re.S))
check('Positions GPS possèdent bien une FK composite vers livreur', re.search(r'foreign key\s*\(boutique_id,\s*courier_id\).*?references public\.tenant_couriers', gps, re.S))
check('Aucune opération destructive dans la migration', not re.search(r'\b(drop|delete|truncate|update|insert)\b', v101))
for label, ok in checks: print(('PASS' if ok else 'FAIL') + ' ' + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
