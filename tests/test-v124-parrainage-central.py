"""V124 : parrainage en mode central (SQL, Edge Functions, front, rien de cassé)."""
import os, sys, re
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
sql = L("supabase/migrations/20261210_corner69_v124_central_parrainage.sql")
sf = L("supabase/functions/tenant-storefront-api/index.ts")
bz = L("supabase/functions/tenant-business-api/index.ts")
ad = L("docs/tenant-central-storefront.js")
ge = L("docs/tenant-central-gestion.js")
ok("force row level security" in sql and sql.count("revoke all on public.tenant_referral_codes") == 1, "tables parrainage cloisonnées (RLS forcée, service_role seul)")
ok("create or replace function public.tenant_storefront_order_create_v118" not in sql, "la fonction de commande V118/V120 n'est pas modifiée")
ok("tenant_storefront_order_create_v118(p_boutique_id" in sql and "raise exception using errcode = 'P0001', message = v_a.reason" in sql, "enveloppe V124 : appelle V118 et annule tout si la remise est refusée")
ok("self_referral" in sql and "referral_not_first" in sql and "referral_minimum" in sql, "refus : propre code, filleul déjà client, minimum")
ok("tenant_referral_uses_one_per_filleul" in sql and "unique_violation" in sql, "un filleul ne peut parrainer qu'une fois (index unique)")
ok("statut = 'acquise'" in sql and "new.statut = 'livree'" in sql and "new.statut = 'annulee'" in sql, "gain acquis à la livraison, annulé à l'annulation")
ok("to service_role" in sql and "to anon" not in sql.split("grant execute")[-1], "fonctions réservées au service_role")
ok('"tenant_storefront_order_create_v124"' in sf and "p_code: codeParrain" in sf and "(STV|C69)-[A-Z0-9]{5}" in sf, "create-order passe le code, format validé")
ok('"verify-referral"' in sf and '"my-referral"' in sf and "tenant_storefront_referral_mine_v124" in sf, "actions verify-referral et my-referral")
ok("parrainage" in sf.split("function publicSettings")[1].split("function stockEtat")[0], "réglages parrainage exposés (liste blanche)")
ok('referrals: ["list"]' in bz and "tenant_business_referrals_v124" in bz, "commerçant : parrainages en lecture seule")
ok("verify-referral" in ad and "my-referral" in ad and "codeParrain" in ad and "remise_parrainage: Number(tot.remise_parrainage" in ad, "vitrine centrale : vérification, mon code, remise affichée")
ok("c46-r-p-actif" in ge and "d.parrainage = " in ge, "tableau de bord : réglages parrainage enregistrés")
ok(len(re.findall(r"v=167", L("docs/index.html"))) >= 1, "cache ?v=167")
print("TOTAL", n, "contrôles OK")
