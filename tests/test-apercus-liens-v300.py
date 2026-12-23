"""Test V300 : générateur des pages d'aperçu shoptavitrine.com/b/<slug>/ (balises lues par WhatsApp, Instagram…)."""
import html.parser, importlib.util, json, os, subprocess, sys, tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("gen", os.path.join(ICI, "..", "outils-site", "generer-apercus.py"))
gen = importlib.util.module_from_spec(spec); spec.loader.exec_module(gen)
n = 0
def ok(c, t):
    global n
    if not c: print("ECHEC — " + t); sys.exit(1)
    n += 1; print("OK — " + t)

class Balises(html.parser.HTMLParser):
    def __init__(s): super().__init__(); s.m = {}; s.titre = ""; s._t = False; s.scripts = []; s._s = False
    def handle_starttag(s, tag, a):
        a = dict(a)
        if tag == "meta": s.m[a.get("property") or a.get("name")] = a.get("content")
        s._t = tag == "title"; s._s = tag == "script"
    def handle_data(s, d):
        if s._t: s.titre += d
        if s._s: s.scripts.append(d)
    def handle_endtag(s, tag): s._t = False; s._s = False

IMG = "https://wsvhjliujvgsarjcnuzt.supabase.co/storage/v1/object/public/corner69-tenant-media/3a5eb885-2c08-460d-9a81-92fc55d4a59f/catalog/fb620fcd-bf38-41eb-a488-ea7adac77aed.jpg"
d = tempfile.mkdtemp()
L = {"boutiques": [
    {"slug": "l-accessible-69", "nom": "L’accessible 69 🛍️", "description": "Sneakers & ensembles \"neufs\" <b>livrés</b>", "image": IMG},
    {"slug": "sans-photo", "nom": "Sans photo", "description": "", "image": "https://ailleurs.example/x.jpg"},
    {"slug": "Mauvais slug!", "nom": "x"}, {"slug": "../evasion", "nom": "x"}, {"slug": "l-accessible-69", "nom": "doublon"},
    {"slug": "piege", "nom": "</title><script>alert(1)</script>", "description": "\" onload=\"x"}]}
vues, ch = gen.generer(L, d)
ok(sorted(vues) == ["l-accessible-69", "piege", "sans-photo"] and sorted(os.listdir(os.path.join(d, "b"))) == ["l-accessible-69", "piege", "sans-photo"], "une page par boutique valide ; identifiants invalides et doublons ignorés (rien hors du dossier b/)")
p = Balises(); p.feed(open(os.path.join(d, "b", "l-accessible-69", "index.html"), encoding="utf-8").read())
ok(p.titre == "L’accessible 69 🛍️" and p.m["og:title"] == "L’accessible 69 🛍️" and p.m["og:site_name"] == "L’accessible 69 🛍️", "titre de l'aperçu = nom de la boutique")
ok(p.m["og:description"] == "Sneakers & ensembles \"neufs\" <b>livrés</b>" and p.m["description"] == p.m["og:description"], "texte de la boutique (caractères spéciaux restitués tels quels)")
ok(p.m["og:image"] == IMG and p.m["twitter:card"] == "summary_large_image", "photo de la boutique en grand")
ok(p.m["og:url"] == "https://shoptavitrine.com/b/l-accessible-69/", "adresse de l'aperçu = le lien partagé lui-même")
ok("ShopTavitrine" not in open(os.path.join(d, "b", "l-accessible-69", "index.html"), encoding="utf-8").read(), "ni nom ni texte de ShopTavitrine dans l'aperçu")
ok(any('location.replace("../../index.html?boutique=l-accessible-69"' in s for s in p.scripts), "le visiteur est envoyé aussitôt sur la vitrine")
q = Balises(); q.feed(open(os.path.join(d, "b", "sans-photo", "index.html"), encoding="utf-8").read())
ok("og:image" not in q.m and q.m["twitter:card"] == "summary" and q.m["og:description"].startswith("Découvrez Sans photo"), "image d'un autre site refusée ; texte automatique si vide")
brut = open(os.path.join(d, "b", "piege", "index.html"), encoding="utf-8").read()
r = Balises(); r.feed(brut)
ok("<script>alert" not in brut and r.titre == "</title><script>alert(1)</script>" and len(r.scripts) == 1, "nom piégé affiché comme du texte, jamais exécuté")
t = os.path.getmtime(os.path.join(d, "b", "l-accessible-69", "index.html"))
vues, ch = gen.generer(L, d)
ok(ch == 0, "relance sans changement : aucune page réécrite (pas de commit inutile)")
os.makedirs(os.path.join(d, "b", "autre-chose")); open(os.path.join(d, "b", "autre-chose", "index.html"), "w").write("<p>page faite à la main</p>")
vues, ch = gen.generer({"boutiques": [L["boutiques"][0]]}, d)
ok(sorted(os.listdir(os.path.join(d, "b"))) == ["autre-chose", "l-accessible-69"] and ch == 2, "boutiques fermées : leurs pages d'aperçu retirées ; une page faite à la main est gardée")
src = os.path.join(d, "vide.json"); json.dump({"boutiques": []}, open(src, "w"))
out = subprocess.run([sys.executable, os.path.join(ICI, "..", "outils-site", "generer-apercus.py"), "--source", src, "--docs", d], capture_output=True, text=True)
ok(out.returncode == 0 and "aucune page supprimée" in out.stdout and os.path.exists(os.path.join(d, "b", "l-accessible-69", "index.html")), "liste vide (panne) : par prudence, aucune page supprimée")
json.dump({"erreur": 1}, open(src, "w"))
out = subprocess.run([sys.executable, os.path.join(ICI, "..", "outils-site", "generer-apercus.py"), "--source", src, "--docs", d], capture_output=True, text=True)
ok(out.returncode == 1 and os.path.exists(os.path.join(d, "b", "l-accessible-69", "index.html")), "réponse illisible : rien n'est touché")
wf = open(os.path.join(ICI, "..", ".github", "workflows", "apercus-liens.yml"), encoding="utf-8").read()
ok("schedule:" in wf and "workflow_dispatch:" in wf and "git add docs/b" in wf and "secrets." not in wf, "mise à jour automatique planifiée, limitée au dossier b/, sans secret")
print(f"\nTOTAL {n} contrôles OK")
