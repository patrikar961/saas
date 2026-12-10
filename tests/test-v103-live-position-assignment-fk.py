#!/usr/bin/env python3
"""V103: intégrité relationnelle entre position GPS live et affectation courante."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
MIG = ROOT / 'supabase/migrations/20261210_corner69_v103_live_position_assignment_fk.sql'
BASE = ROOT / 'supabase/migrations/20261209_corner69_v50_courier_tours.sql'
GPS = ROOT / 'supabase/migrations/20261209_corner69_v63_live_courier_gps.sql'
TOUR = ROOT / 'supabase/migrations/20261209_corner69_v80_atomic_gps_assignment_purge.sql'
mig = MIG.read_text(encoding='utf-8').lower()
base = BASE.read_text(encoding='utf-8').lower()
gps = GPS.read_text(encoding='utf-8').lower()
tour = TOUR.read_text(encoding='utf-8').lower()
checks = []
def check(label, condition): checks.append((label, bool(condition)))
check('Migration transactionnelle', mig.startswith('-- corner69 v103') and re.search(r'^begin;\s', mig, re.M) and re.search(r'commit;\s*$', mig))
check('Précontrôle détecte les positions sans affectation correspondante', 'from public.tenant_courier_live_positions p' in mig and 'a.courier_id = p.courier_id' in mig and 'a.order_id = p.order_id' in mig and 'a.boutique_id = p.boutique_id' in mig)
check('Précontrôle bloque sans réparer silencieusement les données', 'raise exception' in mig and not re.search(r'^\s*(update|delete\s+from|truncate)\b', mig, re.M))
check('Index unique expose boutique, commande et livreur', re.search(r'create unique index if not exists tenant_order_assignments_store_order_courier_uidx\s+on public\.tenant_order_assignments\s*\(boutique_id, order_id, courier_id\)', mig))
check('FK GPS vers affectation reprend les trois clés', re.search(r'foreign key\s*\(boutique_id, order_id, courier_id\)\s*references public\.tenant_order_assignments\s*\(boutique_id, order_id, courier_id\)', mig))
check('Suppression affectation purge la position GPS', re.search(r'tenant_courier_live_positions_assignment_v103_fk[\s\S]*?on delete cascade', mig))
check('FK ajoutée NOT VALID puis validée', mig.find('not valid') < mig.find('validate constraint'))
check('Schéma de base confirme les colonnes d’affectation', all(x in base for x in ['boutique_id uuid not null','order_id uuid not null','courier_id uuid not null']))
check('Schéma GPS confirme les mêmes colonnes', all(x in gps for x in ['boutique_id uuid not null','order_id uuid not null','courier_id uuid not null']))
check('La PK garantit une position unique par commande et boutique', re.search(r'primary key\s*\(boutique_id, order_id\)', gps))
check('RPC tournée purge avant réaffectation du livreur', 'delete from public.tenant_courier_live_positions p' in tour and 'not exists (' in tour and 'a.courier_id = x.courier_id' in tour)
check('La migration n’élargit aucun accès navigateur', not re.search(r'\b(grant|revoke)\b', mig))
for label, ok in checks: print(('PASS' if ok else 'FAIL') + ' ' + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
