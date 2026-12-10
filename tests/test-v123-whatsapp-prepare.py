"""V123 : WhatsApp Cloud API préparé mais NON branché ; le site garde le lien wa.me."""
import os, sys, glob
R = os.path.join(os.path.dirname(__file__), "..")
def lire(p): return open(os.path.join(R, p), encoding="utf-8").read()
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
code = lire("supabase/prepared/whatsapp-cloud-api.ts")
ok("PRÉPARÉ, NON BRANCHÉ" in code and "graph.facebook.com" in code and "numeroInternational" in code, "module WhatsApp préparé, marqué non branché")
ok("NON APPLIQUÉE" in lire("supabase/prepared/20261210_corner69_v123_whatsapp_modes_PREPAREE.sql"), "migration préparée, marquée non appliquée")
mig = [os.path.basename(f) for f in glob.glob(os.path.join(R, "supabase/migrations/*.sql"))]
ok(not any("whatsapp" in m.lower() for m in mig), "aucune migration WhatsApp dans le dossier des migrations appliquées")
fns = ""
for f in glob.glob(os.path.join(R, "supabase/functions/*/*.ts")): fns += open(f, encoding="utf-8").read()
ok("graph.facebook.com" not in fns and "whatsapp-cloud-api" not in fns, "aucune fonction déployée n'appelle l'API WhatsApp")
ok("wa.me" in lire("docs/app.js"), "le site garde le lien WhatsApp pré-rempli (wa.me)")
ok(os.path.exists(os.path.join(R, "docs/PREPARATION-WHATSAPP-V123.md")), "guide d'activation présent")
print("TOTAL", n, "contrôles OK")
