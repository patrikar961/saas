import re
from pathlib import Path
root = Path(__file__).resolve().parents[1]
mapjs = (root / "docs/livreur-map.js").read_text(encoding="utf-8")
courier = (root / "docs/livreur.js").read_text(encoding="utf-8")
app = (root / "docs/app.js").read_text(encoding="utf-8")
checks = {
    "l’arrêt à distance coupe le watch GPS local": re.search(r"desactiverSuiviGps: function \(", mapjs) and "navigator.geolocation.clearWatch(etat.watch)" in mapjs,
    "l’arrêt distant demande aussi la purge serveur": "if (partageActif && etat.arreterPartage) { try { etat.arreterPartage(); } catch (e) {} }" in mapjs,
    "le livreur réagit au refus serveur active=false": "resultat.active === false" in courier and "desactiverSuiviGps()" in courier,
    "la destruction de la carte arrête le partage serveur": "detruire: function ()" in mapjs and "etat.suiviGpsAutorise && etat.arreterPartage" in mapjs,
    "le client actualise automatiquement toutes les 15 secondes": "}, 15000);" in app and "actualiserPositionLivreur();" in app,
    "l’actualisation ne tourne pas lorsque l’onglet est masqué": "var zoneVisible = function () { return !document.hidden" in app and "if (zoneVisible()) actualiserPositionLivreur();" in app,
    "les requêtes de position sont sérialisées": "positionSuiviEnCours" in app,
    "la minuterie s’arrête lorsque la fiche est démontée": "if (!zonePosition.isConnected)" in app and "window.clearInterval(minuteriePosition)" in app,
}
for label, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles V64 réussis")
