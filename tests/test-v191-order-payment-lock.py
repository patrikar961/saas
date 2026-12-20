from pathlib import Path

root = Path(__file__).parents[1]
sql = (root / "supabase/migrations/20261220_corner69_v191_atomic_order_payment_lock.sql").read_text()
checks = {
    "payment RPC is replaced": "create or replace function public.tenant_business_order_set_payment_v120" in sql,
    "uses the same boutique lock as status and GPS": "pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070))" in sql,
    "locks the order row": "for update" in sql,
    "rejects missing payment payload": "p_recu is null" in sql,
    "keeps cancelled and archived orders closed": "o.statut in ('annulee','archivee')" in sql,
    "keeps shipped payment reversal blocked": "p_recu is not true and o.statut in ('expediee','livree')" in sql,
    "updates payment state only after validation": "set client = case when p_recu" in sql,
    "migration commits transaction": sql.strip().lower().endswith("commit;"),
}
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " " + name)
print(f"{sum(checks.values())}/{len(checks)}")
raise SystemExit(0 if all(checks.values()) else 1)
