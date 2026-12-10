#!/usr/bin/env python3
"""V104: audit statique de la conservation des notes lors d'une réaffectation."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'supabase/migrations/20261209_corner69_v50_courier_tours.sql'
REASSIGN = ROOT / 'supabase/migrations/20261209_corner69_v80_atomic_gps_assignment_purge.sql'
DELETE = ROOT / 'supabase/migrations/20261209_corner69_v82_atomic_courier_gps_revoke.sql'
CREATE = ROOT / 'supabase/migrations/20261210_corner69_v92_courier_note_order_state.sql'
PUBLIC_READ = ROOT / 'supabase/migrations/20261210_corner69_v95_atomic_tracking_notes_read.sql'
COURIER_READ = ROOT / 'supabase/migrations/20261210_corner69_v96_atomic_courier_tour_read.sql'
base = BASE.read_text(encoding='utf-8').lower()
reassign = REASSIGN.read_text(encoding='utf-8').lower()
delete = DELETE.read_text(encoding='utf-8').lower()
create = CREATE.read_text(encoding='utf-8').lower()
public_read = PUBLIC_READ.read_text(encoding='utf-8').lower()
courier_read = COURIER_READ.read_text(encoding='utf-8').lower()
checks=[]
def check(label, condition): checks.append((label,bool(condition)))
# Notes are attached to order and authoring courier, not to the mutable assignment row.
notes_ddl = re.search(r'create table if not exists public\.tenant_order_notes\s*\((.*?)\n\);',base,re.S).group(1)
check('Notes liées à la commande et au livreur auteur', 'foreign key (boutique_id, order_id)' in notes_ddl and 'foreign key (boutique_id, courier_id)' in notes_ddl)
check('Notes non liées par FK à la ligne d’affectation', 'tenant_order_assignments' not in notes_ddl)
check('Réaffectation ne supprime que les positions GPS', 'delete from public.tenant_courier_live_positions p' in reassign and 'delete from public.tenant_order_notes' not in reassign)
check('Insertion d’une note exige le livreur actuellement affecté', 'v_assigned_courier is distinct from p_courier_id' in create)
check('Lecture publique restitue les notes de la commande sans filtre de livreur', 'where n.boutique_id = p_boutique_id and n.order_id = v_order_id' in public_read and 'n.courier_id =' not in public_read)
check('Lecture livreur limite ses notes à son propre historique', 'and nn.courier_id = p_courier_id' in courier_read)
check('Suppression livreur bloquée si des notes historiques existent', re.search(r'if exists\s*\([\s\S]*?from public\.tenant_order_notes[\s\S]*?courier_id = p_courier_id[\s\S]*?\) then\s*return \'has_history\'',delete))
check('La suppression protégée partage les verrous GPS et tournée', 'hashtextextended(p_boutique_id::text, 70070)' in delete and 'hashtextextended(p_boutique_id::text, 53053)' in delete)
for label,ok in checks: print(('PASS ' if ok else 'FAIL ')+label)
print(f'\n{sum(ok for _,ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _,ok in checks) else 1)
