#!/usr/bin/env python3
"""V102: aligne les contraintes de position SQL avec le contrat du RPC V93."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
MIG = ROOT / 'supabase/migrations/20261210_corner69_v102_tour_position_constraint.sql'
BASE = ROOT / 'supabase/migrations/20261209_corner69_v50_courier_tours.sql'
RPC = ROOT / 'supabase/migrations/20261210_corner69_v93_tour_payload_integrity.sql'
mig = MIG.read_text(encoding='utf-8').lower()
base = BASE.read_text(encoding='utf-8').lower()
rpc = RPC.read_text(encoding='utf-8').lower()
checks = []
def check(label, condition): checks.append((label, bool(condition)))
check('Migration transactionnelle', mig.startswith('-- corner69 v102') and re.search(r'^begin;\s', mig, re.M) and re.search(r'commit;\s*$', mig))
check('Précontrôle détecte les positions inférieures à 1', re.search(r'where position < 1 or position > 9999', mig))
check('Précontrôle détecte les positions supérieures à 9999', 'position > 9999' in mig)
check('Précontrôle bloque sans modifier les anciennes données', 'raise exception' in mig and not re.search(r'\b(update|delete|truncate)\b', mig))
check('Valeur par défaut alignée sur 1', re.search(r'alter column position set default 1', mig))
check('Contrainte SQL bornée de 1 à 9999', re.search(r'check\s*\(position between 1 and 9999\)', mig))
check('Contrainte validée après ajout', mig.find('not valid') < mig.find('validate constraint'))
check('Table cible possède bien la colonne position', re.search(r'position integer not null default 0 check \(position >= 0\)', base))
check('RPC V93 refuse les positions hors plage', re.search(r'v_item\.position < 1 or v_item\.position > 9999', rpc))
check('Aucune contrainte d’unicité immédiate ajoutée sur les positions', not re.search(r'\bcreate\s+unique\s+index\b|\badd\s+constraint\b[^;]*\bunique\b', mig, re.S))
for label, ok in checks: print(('PASS' if ok else 'FAIL') + ' ' + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
