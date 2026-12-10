"""V130 : crédit automatique du gain de parrainage (avoir)."""
import os, sys, re
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
sql = L("supabase/migrations/20261210_corner69_v130_credit_parrainage.sql"); sf = L("supabase/functions/tenant-storefront-api/index.ts")
ad = L("docs/tenant-central-storefront.js"); app = L("docs/app.js"); n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("force row level security" in sql and "grant select, insert, update, delete on public.tenant_referral_credit_ledger to service_role" in sql, "grand livre réservé au service_role")
ok("unique (boutique_id, order_id, type)" in sql and "tenant_referral_credit_sign" in sql, "une ligne par commande et par type, signes contrôlés (idempotence)")
ok("pg_advisory_xact_lock" in sql, "verrou par client : pas de double dépense simultanée")
ok("if not v_has_code and v_bal <= 0 then\n    return public.tenant_storefront_order_create_v118" in sql, "sans code ni avoir : même chemin V118 qu'avant")
ok("least(v_bal, greatest(v_sous - v_rem, 0))" in sql, "avoir plafonné au sous-total après remise, jamais sur les frais")
ok("'gain'" in sql and "'remboursement'" in sql and "on conflict (boutique_id, order_id, type) do nothing" in sql, "gain à la livraison, restitution à l'annulation, sans doublon")
ok("tenant_storefront_order_create_v118" in sql and "create or replace function public.tenant_storefront_order_create_v118" not in sql, "la fonction V118 n'est pas modifiée")
ok("remise_avoir" in sf and "avoir: Number(r.avoir)" in sf, "l'Edge renvoie remise_avoir et le solde")
ok("remise_avoir" in ad and "avoir: Number(d.avoir" in ad, "l'adaptateur transmet l'avoir")
ok("Avoir parrainage" in app and "Avoir disponible" in app, "le client voit l'avoir (message de commande, écran Parrainage)")
print("TOTAL", n, "contrôles OK")
