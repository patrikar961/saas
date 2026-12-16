#!/usr/bin/env python3
"""V187 — offres Essentielle / Complète : contrôles statiques (prix, limites appliquées par le serveur, pages)."""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (R / p).read_text(encoding="utf-8")
n = 0
def v(c, m):
    global n
    if not c: print("ÉCHEC :", m); sys.exit(1)
    n += 1
bill = lire("supabase/functions/platform-billing/index.ts")
mig = lire("supabase/migrations/20261214_corner69_v187_offres.sql")
v("essentielle: 35000, complete_installation: 45000, complete_mois: 5000, passage: 10000, maintenance: 5000" in bill, "prix côté serveur")
v('if (!retour.startsWith(allowedOrigin + "/"))' in bill, "retour limité au site")
v('.eq("user_id", user.id)' in bill, "boutique retrouvée par le compte")
for f in ["tenant-storefront-api", "tenant-business-api", "tenant-courier-api"]:
    v('if (offre !== "complete") return null;' in lire(f"supabase/functions/{f}/notify.ts"), f"bot coupé hors Complète ({f})")
v('Le bot Telegram et les notifications de suivi sont inclus dans la formule Complète.' in lire("supabase/functions/tenant-business-api/index.ts"), "réglage du bot refusé hors Complète")
v('offreB !== "complete"' in lire("supabase/functions/push-api/index.ts"), "notifications refusées hors Complète")
v('platform_offre_v187' in lire("supabase/functions/telegram-link/index.ts"), "gestion par le bot réservée à la Complète")
v('obj.payment_status !== "paid"' in lire("supabase/functions/stripe-webhook/index.ts"), "paiement unique enregistré seulement s'il est payé")
v(re.search(r"alter table public\.platform_paiements enable row level security", mig), "RLS paiements")
v(re.search(r"revoke all on public\.platform_paiements from anon, authenticated", mig), "aucun accès visiteur")
v("on conflict (stripe_session_id) do nothing" in mig, "pas de doublon de paiement")
v("), 'complete');" in mig, "boutique historique : Complète")
lan = lire("docs/lancer.html")
# V223 : offre de lancement (149 € au lieu de 450 €) jusqu'au 31/01/2027, Essentielle retirée de la page.
v(all(t in lan for t in ("149&nbsp;€", "450&nbsp;€", "+ 50&nbsp;€/mois", "31&nbsp;janvier&nbsp;2027")) and "Essentielle" not in lan, "prix sur la page de présentation (offre de lancement)")
v('const LANCEMENT_FIN = Date.parse("2027-02-01T00:00:00+01:00");' in bill and 'const PRIX_LANCEMENT = 14900;' in bill, "offre de lancement appliquée par le serveur, même date")
v('Date.parse("2027-02-01T00:00:00+01:00")' in lan, "la page repasse seule au prix normal après la date")
v("14 jours" not in lan and "29,90" not in lan, "ancienne offre retirée de la présentation")
ins = lire("docs/inscription.html") + lire("docs/inscription.js")
v("29,90" not in ins and "essai gratuit" not in ins.lower(), "ancienne offre retirée de l'inscription")
ges = lire("docs/tenant-central-gestion.js")
v("Mon offre ShopTavitrine" in ges and "verrouComplete" in ges, "carte de l'offre et verrous")
v("supabase" not in re.sub(r"<[^>]+>", "", ges[ges.index("function abonnementView"):ges.index("function homeView")]).lower(), "aucun jargon")
print(f"OK — V187 offres : {n} contrôles")
