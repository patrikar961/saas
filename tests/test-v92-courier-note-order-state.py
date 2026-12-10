from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261210_corner69_v92_courier_note_order_state.sql').read_text().lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
block = api[api.index('if (action === "note")'):api.index('if (action === "geo-stop")')]
checks = {
    'V92 remplace le RPC de note V91 sans changer son contrat': 'create or replace function public.tenant_courier_order_note_create_v91' in sql,
    'le verrou boutique est pris avant les contrôles': sql.index('pg_advisory_xact_lock') < sql.index('from public.tenant_courier_sessions'),
    'la session et son expiration sont revérifiées': 'token_hash = p_session_token_hash' in sql and 'v_session_expiry <= clock_timestamp()' in sql,
    'le livreur doit rester actif': 'v_courier_active is distinct from true' in sql,
    'la commande est verrouillée pour lire son statut et son mode': 'select statut, coalesce(client->>\'mode\', \'livraison\')' in sql and 'for update' in sql,
    'les commandes hors livraison sont refusées': "v_order_mode <> 'livraison'" in sql,
    'les commandes livrées, annulées et archivées sont refusées': "v_order_status in ('livree', 'annulee', 'archivee')" in sql,
    'l affectation actuelle reste vérifiée sous verrou': 'from public.tenant_order_assignments' in sql and 'v_assigned_courier is distinct from p_courier_id' in sql,
    'la note est insérée seulement après tous les contrôles': sql.index('v_assigned_courier is distinct') < sql.index('insert into public.tenant_order_notes'),
    'le RPC reste réservé au service_role': 'to service_role' in sql and 'from public, anon, authenticated' in sql,
    'l API appelle toujours le RPC atomique': 'db.rpc("tenant_courier_order_note_create_v91"' in block,
    'l API renvoie un conflit si le contrôle SQL échoue': 'if (!createdat) return fail(' in block.lower(),
}
failed=[]
for k,v in checks.items():
    print(('PASS' if v else 'FAIL') + ' - ' + k)
    if not v: failed.append(k)
print(f'\\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
