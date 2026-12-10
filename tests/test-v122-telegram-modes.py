"""V122 : notifications Telegram par boutique, deux modes (contrôles statiques)."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def lire(p): return open(os.path.join(R, p), encoding="utf-8").read()
sql = lire("supabase/migrations/20261210_corner69_v122_telegram_modes.sql")
nt = lire("supabase/functions/tenant-business-api/notify.ts")
nt2 = lire("supabase/functions/tenant-storefront-api/notify.ts")
bz = lire("supabase/functions/tenant-business-api/index.ts")
sf = lire("supabase/functions/tenant-storefront-api/index.ts")
tl = lire("supabase/functions/telegram-link/index.ts")
gs = lire("docs/tenant-central-gestion.js")
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok("check (telegram_mode in ('off','own','shared'))" in sql and "telegram_shared_allowed" in sql, "SQL : trois modes et autorisation du bot partagé par boutique")
ok("platform_telegram_links" in sql and "force row level security" in sql and "grant all on public.platform_telegram_links to service_role" in sql, "SQL : codes de liaison fermés (service_role uniquement)")
ok(nt == nt2, "les deux copies de notify.ts sont identiques")
ok('.eq("id", boutiqueId)' in nt and "TELEGRAM_SHARED_TOKEN" in nt and "telegram_mode" in nt, "résolution du bot : par boutique, propre ou partagé, jamais global")
ok("catch { return false; }" in nt, "une notification ne fait jamais échouer la commande")
ok("notifyOwner(db, bid" in sf and "declare-payment" in sf and "codes_pcs" not in sf.split("notifyOwner(db, bid")[1][:400], "storefront : alertes boutique, sans secret de paiement")
ok('telegram: ["get", "save", "link-code", "test"]' in bz and "encryptToken" in bz and "token_enregistre" in bz, "business : réglages Telegram propriétaire, token chiffré et jamais renvoyé")
ok("prevenirClient" in bz and bz.count("prevenirClient(") >= 3, "business : le client est prévenu aux changements d'étape et à la confirmation du paiement")
ok("x-telegram-bot-api-secret-token" in tl and ".is(\"used_at\", null)" in tl and "gt(\"expires_at\"" in tl, "telegram-link : secret du webhook, code à usage unique et expirable")
ok("tg-save" in gs and "tg-link" in gs and "tg-test" in gs, "gestion centrale : section Notifications Telegram")
print("TOTAL", n, "contrôles OK")
