from pathlib import Path
import json
root = Path(__file__).resolve().parents[1] / "docs"
pwa = (root / "pwa.js").read_text(); sw = (root / "sw.js").read_text(); lan = (root / "lancer.html").read_text()
loader = (root / "tenant-loader.js").read_text(); app = (root / "app.js").read_text()
man = json.loads((root / "manifest.webmanifest").read_text())
checks = {
    "manifeste plateforme : nom, départ espace commerçant, icônes 192/512/maskable": man["start_url"] == "./gestion.html" and man["display"] == "standalone"
        and {i["sizes"] for i in man["icons"]} == {"192x192", "512x512"} and any(i.get("purpose") == "maskable" for i in man["icons"]),
    "icônes présentes": all((root / "logo" / f).exists() for f in ("icon-192.png", "icon-512.png", "icon-maskable-512.png")),
    "vitrine : manifeste propre à la boutique (adresse avec ?boutique=)": '(estGestion ? "gestion.html" : "index.html") + "?boutique=" + encodeURIComponent(slug)' in pwa and "data:application/manifest+json" in pwa,
    "V187.1 : iPhone sans manifeste (Safari installe la page ouverte)": "if (ios) {\n    retirerManifeste();" in pwa and "function manifesteBoutique(nom, icone) {\n    if (ios) return;" in pwa,  # V220 : + icône de la boutique
    "service worker : jamais d'interception d'un autre site ni d'un envoi": 'url.origin !== self.location.origin) return' in sw and 'req.method !== "GET") return' in sw,
    "service worker : pages toujours relues sur le réseau d'abord": 'req.mode === "navigate"' in sw and "fetch(req).then" in sw,
    "service worker absent pendant les tests automatisés": "!navigator.webdriver" in pwa,
    "application installée sans adresse → dernière boutique": "stv.derniere-boutique" in loader and "display-mode: standalone" in loader,
    "bouton d'installation de la vitrine branché sur le navigateur": "window.STVPwa.installer()" in app,
    "présentation : 6 écrans, adresse par écran, clavier": lan.count('class="slide') + lan.count('class="offer-intro slide') >= 6 and 'history.replaceState' in lan and '"ArrowRight"' in lan,
    "présentation : thème clair/sombre mémorisé": 'stv.theme' in lan and 'data-theme="clair"' in lan or ':root[data-theme="clair"]' in lan,
    "présentation : contenu ShopTavitrine conservé": all(t in lan for t in ("149&nbsp;€", "450&nbsp;€", "50&nbsp;€", "contact@shoptavitrine.fr", "8 rue Cade, 13014 Marseille")),
    "présentation : marque ShopTavitrine, aucune autre marque": "Shop<b>Tavitrine</b>" in lan and "Plug" not in lan,
}
bad = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(("PASS" if v else "FAIL") + " — " + k)
if bad: raise SystemExit(1)

