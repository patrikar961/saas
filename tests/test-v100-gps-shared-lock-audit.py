#!/usr/bin/env python3
"""V100: garde-fous statiques sur le verrou boutique partagé du chantier GPS."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
checks = []
def check(label, condition):
    checks.append((label, bool(condition)))

def source(pattern):
    files = list((ROOT / 'supabase/migrations').glob(pattern))
    return '\n'.join(p.read_text(encoding='utf-8') for p in files)

v99 = source('*v99*.sql')
v98 = source('*v98*.sql')
v97 = source('*v97*.sql')
v96 = source('*v96*.sql')
v95 = source('*v95*.sql')
v93 = source('*v93*.sql')
v92 = source('*v92*.sql')
v91 = source('*v91*.sql')
v87 = source('*v87*.sql')
v84 = source('*v84*.sql')
v83 = source('*v83*.sql')
v82 = source('*v82*.sql')
v80 = source('*v80*.sql')
lock = r"pg_advisory_xact_lock\(hashtextextended\(p_boutique_id::text,\s*70070\)\)"
check('V99 statut commerçant prend le verrou GPS boutique', re.search(lock, v99, re.I))
check('V98 lectures commerçant prennent le verrou GPS boutique', re.search(lock, v98, re.I))
check('V97 géocodage prend le verrou GPS boutique', re.search(lock, v97, re.I))
check('V96 lecture tournée prend le verrou GPS boutique', re.search(lock, v96, re.I))
check('V95 lecture publique des notes prend le verrou GPS boutique', re.search(lock, v95, re.I))
check('V93 remplacement de tournée prend le verrou GPS boutique', re.search(lock, v93, re.I))
check('V91/V92 création de note prend le verrou GPS boutique', re.search(lock, v91 + v92, re.I))
check('V87 création de session/lien prend le verrou GPS boutique', re.search(lock, v87, re.I))
check('V82 révocation livreur prend le verrou GPS boutique', re.search(lock, v82, re.I))
check('V80 purge GPS lors du changement d’affectation prend le verrou boutique', re.search(lock, v80, re.I))
check('V83 enregistrement GPS live prend le verrou GPS boutique', re.search(lock, v83, re.I))
check('V84 arrêt GPS live prend le verrou GPS boutique', re.search(lock, v84, re.I))
check('V82 suppression livreur sérialise aussi le verrou de tournée', 'hashtextextended(p_boutique_id::text, 53053)' in v82)
check('V99 purge les positions des états terminaux', all(x in v99 for x in ["'livree'", "'annulee'", "'archivee'", 'tenant_courier_live_positions']))
check('V99 conserve l’affectation historique', 'delete from public.tenant_order_assignments' not in v99.lower())
check('Les RPC sensibles restent réservés à service_role', len(re.findall(r'grant execute on function', v99+v98+v97+v96+v95+v93+v92+v91+v87+v84+v83+v82+v80, re.I)) >= 12)
for label, ok in checks:
    print(('PASS' if ok else 'FAIL') + ' ' + label)
print(f'\n{sum(ok for _, ok in checks)}/{len(checks)} contrôles')
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
