"""V129 : interrupteur admin « bot partagé autorisé » par boutique."""
import os, sys
R = os.path.join(os.path.dirname(__file__), "..")
def L(p): return open(os.path.join(R, p), encoding="utf-8").read()
fn = L("supabase/functions/admin-boutiques/index.ts"); js = L("docs/admin.js"); html = L("docs/admin.html"); n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok('typeof body.telegram_shared_allowed === "boolean"' in fn and "row.telegram_shared_allowed" in fn, "la fonction admin n'écrit le champ que s'il est booléen")
ok(fn.count("telegram_mode,telegram_shared_allowed") == 2, "lecture et réponse d'enregistrement exposent mode et autorisation")
ok("ADMIN_USER_IDS" in fn and fn.index("adminIds.includes") < fn.index("telegram_shared_allowed"), "contrôle administrateur avant toute écriture")
ok('id="telegramSharedAllowed"' in html and "checked" in html.split('id="telegramSharedAllowed"')[1][:40], "case présente et cochée par défaut")
ok("telegram_shared_allowed:$(\"telegramSharedAllowed\").checked" in js and "b.telegram_shared_allowed!==false" in js, "case envoyée à l'enregistrement et relue à l'édition")
ok('$("telegramSharedAllowed").checked=true' in js, "réinitialisation du formulaire = autorisé (valeur par défaut en base)")
biz = L("supabase/functions/tenant-business-api/index.ts")
ok("telegram_shared_allowed:" not in biz and "telegram_shared_allowed =" not in biz and "shared_allowed=" not in biz, "le commerçant ne peut jamais écrire cette autorisation (lecture seule côté business)")
print("TOTAL", n, "contrôles OK")
