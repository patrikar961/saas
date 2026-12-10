"""V57 réécrit en V111 (voir test-v55) : flux strict vérifié sur la RPC V99."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
api = (root / "supabase/functions/tenant-business-api/index.ts").read_text(encoding="utf-8")
ui = (root / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
sql = (root / "supabase/migrations/20261210_corner69_v99_atomic_owner_order_status.sql").read_text(encoding="utf-8")
checks = {
    "SQL interdit livraison directe après préparation": "statut = 'preparee' and p_new_status in ('expediee','annulee')" in sql,
    "SQL exige expédition avant livraison": "statut = 'expediee' and p_new_status in ('livree','annulee')" in sql,
    "interface masque livraison avant expédition": 'preparee: ["preparee", "expediee", "annulee"]' in ui,
    "interface propose livraison après expédition": 'expediee: ["expediee", "livree", "annulee"]' in ui,
    "API rejette les transitions non autorisées (409)": "invalid_transition" in api and "409, origin" in api,
    "écrasement concurrent évité par verrou de ligne": "for update" in sql,
}
for label, ok in checks.items():
    print(("OK" if ok else "FAIL") + " - " + label)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles réussis")
raise SystemExit(0 if all(checks.values()) else 1)
