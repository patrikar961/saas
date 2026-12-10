"""V55 réécrit en V111 : les transitions vivent désormais dans la RPC atomique V99
(et non plus dans une table JS de l'Edge Function). Mêmes règles métier, vérifiées à la source."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
api = (root / 'supabase/functions/tenant-business-api/index.ts').read_text(encoding='utf-8')
ui = (root / 'docs/tenant-central-gestion.js').read_text(encoding='utf-8')
sql = (root / 'supabase/migrations/20261210_corner69_v99_atomic_owner_order_status.sql').read_text(encoding='utf-8')
checks = {
    'API passe par la RPC atomique V99': 'tenant_business_order_set_status_atomic_v99' in api,
    'RPC cloisonnée par boutique et commande': bool(re.search(r'boutique_id\s*=\s*p_boutique_id', sql)) and 'p_order_id' in sql,
    'verrou de ligne avant transition': 'for update' in sql,
    'en_cours vers confirmee/annulee': "statut = 'en_cours' and p_new_status in ('confirmee','annulee')" in sql,
    'confirmee vers preparee/annulee': "statut = 'confirmee' and p_new_status in ('preparee','annulee')" in sql,
    'preparee vers expediee/annulee uniquement': "statut = 'preparee' and p_new_status in ('expediee','annulee')" in sql,
    'livraison uniquement après expédition': "statut = 'expediee' and p_new_status in ('livree','annulee')" in sql,
    'archivage seulement depuis livree/annulee': "statut in ('livree','annulee') and p_new_status = 'archivee'" in sql,
    'transition invalide rejetée en 409': 'invalid_transition' in api and '409, origin' in api,
    'interface limite les choix aux transitions permises': 'var next = {' in ui and 'next[o.statut]' in ui,
    'identifiant de commande conservé dans le contrôle UI': 'data-order-status="' in ui,
}
for label, ok in checks.items():
    print(('OK' if ok else 'FAIL') + ' - ' + label)
print(f'\n{sum(checks.values())}/{len(checks)} contrôles réussis')
raise SystemExit(0 if all(checks.values()) else 1)
