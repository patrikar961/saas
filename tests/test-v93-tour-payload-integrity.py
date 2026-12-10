from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261210_corner69_v93_tour_payload_integrity.sql').read_text().lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
block = api[api.index('if (action === "tour-set")'):api.index('if (action === "notes-list")')]
checks = {
    'V93 remplace le RPC historique de tournée': 'create or replace function public.tenant_courier_tour_replace' in sql,
    'le verrou GPS boutique est conservé': 'pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))' in sql,
    'le verrou de tournée historique est conservé après le verrou GPS': sql.index('70070') < sql.index('53053'),
    'les identifiants de commande manquants sont refusés': 'tour order id missing' in sql,
    'les commandes dupliquées dans upserts sont refusées': 'group by order_id' in sql and 'duplicate tour order' in sql,
    'une commande ne peut pas être retirée et réaffectée dans le même lot': 'order cannot be removed and assigned in the same tour update' in sql,
    'les suppressions dupliquées sont refusées': 'count(distinct order_id)' in sql and 'duplicate removed order' in sql,
    'la purge GPS sur retrait/réaffectation est conservée': 'delete from public.tenant_courier_live_positions' in sql,
    'les contrôles actifs du livreur et livrable restent présents': 'c.actif' in sql and "not in ('annulee', 'archivee', 'livree')" in sql,
    'les permissions restent service_role uniquement': 'from public, anon, authenticated' in sql and 'to service_role' in sql,
    'l Edge conserve le contrôle de doublons des références': 'new Set(refs).size !== refs.length' in block,
    'l Edge appelle toujours le RPC transactionnel': 'db.rpc("tenant_courier_tour_replace"' in block,
}
failed=[]
for k,v in checks.items():
    print(('PASS' if v else 'FAIL') + ' - ' + k)
    if not v: failed.append(k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
