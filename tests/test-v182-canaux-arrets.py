from pathlib import Path
root = Path(__file__).resolve().parents[1]
ico = (root / "docs/icones-canaux.js").read_text()
liv = (root / "docs/livreur.js").read_text()
nav = (root / "docs/nav.js").read_text()
ges = (root / "docs/tenant-central-gestion.js").read_text()
css = (root / "docs/gestion.css").read_text()
loader = (root / "docs/tenant-loader.js").read_text()
checks = {
    "module d'icônes chargé sur toutes les pages": "icones-canaux.js?v=" in loader and "window.STVIcones" in ico,
    "icônes pour WhatsApp, Telegram, SMS, téléphone, Google Maps, Waze": all(k + ": svg(" in ico for k in ["whatsapp", "telegram", "sms", "phone", "maps", "waze"]),
    "boutons de partage de l'accès livreur avec icône": ges.count('icoCanal("') >= 3,
    "boutons d'itinéraire avec icône et repli emoji": "window.STVIcones.pastille(p.ico)" in nav and "p.emoji" in nav,
    "arrêts : piste horizontale avec aimantation": 'id="lvStops"' in liv and "scroll-snap-type:x mandatory" in css,
    "arrêts : compteur, points, précédent / suivant": 'data-arret-pas="-1"' in liv and "data-arret-point" in liv and 'id="lvArretNum"' in liv,
    "arrêts : position gardée entre deux actualisations": "ETAT.arretRef" in liv and "brancherArrets()" in liv,
    "arrêts : dans l'ordre de la tournée (numéro de rang)": "liste.map(function (c, i) { return carte(c, i); })" in liv,
    "onglet Livrées : liste verticale inchangée": 'ETAT.onglet === "tournee" && liste.length > 1' in liv,
}
bad = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(("PASS" if v else "FAIL") + " — " + k)
if bad: raise SystemExit(1)
