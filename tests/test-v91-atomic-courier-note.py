from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / 'supabase/migrations/20261210_corner69_v91_atomic_courier_note.sql').read_text().lower()
api = (ROOT / 'supabase/functions/tenant-courier-api/index.ts').read_text()
block = api[api.index('if (action === "note")'):api.index('if (action === "geo-stop")')]
checks = {
    'la route note appelle le RPC V91': 'db.rpc("tenant_courier_order_note_create_v91"' in block,
    'le hash de session courant est transmis': 'p_session_token_hash: await sha256(token)' in block,
    'le texte est borné côté SQL': 'char_length(btrim(p_texte)) not between 1 and 400' in sql,
    'le hash est validé au format SHA-256': "p_session_token_hash !~ '^[0-9a-f]{64}$'" in sql,
    'le verrou boutique précède les contrôles': sql.index('pg_advisory_xact_lock') < sql.index('from public.tenant_courier_sessions'),
    'la session est recherchée par boutique, livreur et hash': all(x in sql for x in ['boutique_id = p_boutique_id','courier_id = p_courier_id','token_hash = p_session_token_hash']),
    'la session est verrouillée et son expiration vérifiée': 'for update' in sql and 'v_session_expiry <= clock_timestamp()' in sql,
    'le livreur actif est revérifié': 'v_courier_active is distinct from true' in sql,
    'la commande est verrouillée avant insertion': sql.index('from public.tenant_orders') < sql.index('insert into public.tenant_order_notes'),
    'l affectation courante est verrouillée et vérifiée': 'from public.tenant_order_assignments' in sql and 'v_assigned_courier is distinct from p_courier_id' in sql,
    'la note est créée dans le RPC': 'insert into public.tenant_order_notes' in sql and 'returning cree_le' in sql,
    'RPC réservé au service_role et refus 409 en cas de course': 'to service_role' in sql and 'if (!createdat) return fail(' in block.lower(),
}
failed=[]
for k,v in checks.items():
    print(('PASS' if v else 'FAIL') + ' - ' + k)
    if not v: failed.append(k)
print(f'\n{len(checks)-len(failed)}/{len(checks)} checks passed')
if failed: raise SystemExit(1)
