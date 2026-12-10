#!/usr/bin/env python3
"""V105: unicité SQL différée des positions de tournée par livreur/boutique."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
MIG = ROOT / 'supabase/migrations/20261210_corner69_v105_tour_position_unique_deferred.sql'
TOUR = ROOT / 'supabase/migrations/20261210_corner69_v93_tour_payload_integrity.sql'
BASE = ROOT / 'supabase/migrations/20261209_corner69_v50_courier_tours.sql'
V102 = ROOT / 'supabase/migrations/20261210_corner69_v102_tour_position_constraint.sql'
mig = MIG.read_text(encoding='utf-8').lower()
tour = TOUR.read_text(encoding='utf-8').lower()
base = BASE.read_text(encoding='utf-8').lower()
v102 = V102.read_text(encoding='utf-8').lower()
checks = []
def check(label, condition): checks.append((label, bool(condition)))
check('Migration transactionnelle et commit', mig.startswith('-- corner69 v105') and re.search(r'^begin;\s', mig, re.M) and re.search(r'commit;\s*$', mig))
check('Précontrôle recherche les doublons par boutique, livreur et position', re.search(r'group by boutique_id, courier_id, position\s+having count\(\*\) > 1', mig))
check('Précontrôle bloque sans corriger silencieusement les tournées', 'raise exception' in mig and not re.search(r'^\s*(update|delete\s+from|truncate)\b', mig, re.M))
check('Contrainte unique porte sur les trois clés métier', re.search(r'unique\s*\(boutique_id, courier_id, position\)', mig))
check('Contrainte différée en fin de transaction', re.search(r'deferrable initially deferred', mig))
check('Création idempotente via pg_constraint', 'if not exists (' in mig and 'pg_constraint' in mig and 'conrelid' in mig)
check('Une contrainte homonyme de définition différente bloque', 'if exists (' in mig and 'pg_get_constraintdef(oid)' in mig and 'different definition' in mig)
check('La contrainte est limitée à la table des affectations', "'public.tenant_order_assignments'::regclass" in mig and 'on public.tenant_order_assignments' in mig)
check('RPC tournée contrôle déjà les doublons du payload', 'group by courier_id, position' in tour and 'having count(*) > 1' in tour)
check('RPC autorise les permutations en traitant les upserts dans la transaction', 'for v_item in' in tour and 'on conflict (boutique_id, order_id) do update' in tour)
check('La plage des positions reste bornée par V102', 'position between 1 and 9999' in v102 or ('position >= 1' in v102 and 'position <= 9999' in v102))
check('Schéma de base confirme les colonnes requises', all(x in base for x in ['boutique_id uuid not null','courier_id uuid not null','position integer not null']))
for label, ok in checks: print(('PASS ' if ok else 'FAIL ') + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
