from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
loader = (ROOT / 'docs/tenant-loader.js').read_text()
api = (ROOT / 'supabase/functions/tenant-business-api/index.ts').read_text()
schema = (ROOT / 'supabase/migrations/20261208_corner69_v42_tenant_business_core.sql').read_text()
contract = (ROOT / 'docs/CONTRAT-CHECKOUT-CENTRAL-V71.md').read_text()
checks = {
    'le storefront central n\u2019est ouvert que par le module tenant-aware (V118)': bool(__import__('re').search(r'tenant-central-storefront\.js\?v=\d+', loader)) and 'Aucune commande ne peut être enregistrée' not in loader,
    'le mode local historique reste disponible': 'charger(common.concat(pages[page]))' in loader,
    'aucune action orders.create n’est exposée': 'orders: ["list", "set-status", "create"]' not in api,
    'les commandes ne sont accessibles qu’après authentification utilisateur': 'db.auth.getUser(token)' in api,
    'le tenant est résolu depuis le slug côté serveur': '.eq("slug", slug)' in api and 'boutique_id: boutique.id' in api,
    'le stock central est stocké par produit et boutique': 'stock jsonb' in schema and 'primary key (boutique_id, id)' in schema,
    'le hash de suivi n’est pas inclus dans la liste des colonnes de commande': 'id,ref,statut,client,lignes,totaux,cree_le,maj_le' in api and 'id,ref,statut,client,lignes,totaux,suivi_hash' not in api,
    'le contrat exige prix serveur et stock atomique': 'Prix autoritatif' in contract and 'Stock atomique' in contract,
    'le contrat interdit de faire confiance au boutique_id client': 'boutique_id` n\'est jamais accepté depuis le navigateur' in contract,
    'le contrat impose idempotence': 'Idempotence' in contract,
    'les préconditions sont traitées explicitement (V118)': 'Préconditions (traitées en V118' in contract,
}
for label, ok in checks.items():
    print(('PASS' if ok else 'FAIL') + ' — ' + label)
failed = [k for k,v in checks.items() if not v]
print(f'\n{len(checks)-len(failed)}/{len(checks)} contrôles V71')
raise SystemExit(1 if failed else 0)
