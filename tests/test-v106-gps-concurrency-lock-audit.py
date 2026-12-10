#!/usr/bin/env python3
"""V106: audit statique des verrous et chemins d'écriture affectation/GPS."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
M = ROOT / 'supabase/migrations'
F = ROOT / 'supabase/functions/tenant-courier-api/index.ts'
B = ROOT / 'supabase/functions/tenant-business-api/index.ts'
read = lambda p: p.read_text(encoding='utf-8').lower()
v93 = read(M / '20261210_corner69_v93_tour_payload_integrity.sql')
v82 = read(M / '20261209_corner69_v82_atomic_courier_gps_revoke.sql')
v99 = read(M / '20261210_corner69_v99_atomic_owner_order_status.sql')
v77 = read(M / '20261209_corner69_v77_atomic_gps_live_save.sql')
v90 = read(M / '20261210_corner69_v90_atomic_courier_session_revalidation.sql')
courier = read(F)
business = read(B)
checks = []
def check(label, condition): checks.append((label, bool(condition)))
def ordered(text, first, second):
    a, b = text.find(first), text.find(second)
    return a >= 0 and b > a

check('RPC de remplacement de tournée sérialise d’abord le verrou boutique GPS', ordered(v93, 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))', 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 53053))'))
check('RPC de tournée conserve les deux verrous avant toute suppression ou insertion', ordered(v93, 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 53053))', 'delete from public.tenant_order_assignments'))
check('Désactivation livreur partage le verrou GPS avant de passer actif à false', ordered(v82, 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))', 'set actif = false'))
check('Suppression livreur partage les verrous GPS puis tournée', ordered(v82[v82.find('tenant_courier_delete_if_unused_v82'):], 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))', 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 53053))'))
check('Transition de statut commande partage le verrou boutique', 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in v99)
check('Enregistrement GPS live partage le verrou boutique', 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in v77)
check('Validation de session/notes partage le verrou boutique', 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in v90)
check('Edge livreur ne modifie pas directement les affectations via REST', not re.search(r'\.from\(["\']tenant_order_assignments["\']\)\s*\.(?:insert|upsert|update|delete)', courier))
check('Edge commerçant ne modifie pas directement les affectations via REST', not re.search(r'\.from\(["\']tenant_order_assignments["\']\)\s*\.(?:insert|upsert|update|delete)', business))
check('Edge livreur délègue le remplacement de tournée au RPC atomique', 'tenant_courier_tour_replace' in courier and '.rpc(' in courier)
check('RPC de tournée limite les mutations à un payload contrôlé', 'duplicate tour order' in v93 and 'duplicate tour position' in v93 and 'tour payload too large' in v93)
check('V105 garantit l’unicité finale au commit pour les permutations', 'deferrable initially deferred' in read(M / '20261210_corner69_v105_tour_position_unique_deferred.sql'))

for label, ok in checks:
    print(('PASS ' if ok else 'FAIL ') + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
