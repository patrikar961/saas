from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
mapjs = (ROOT / "docs/livreur-map.js").read_text(encoding="utf-8")
courier = (ROOT / "docs/livreur.js").read_text(encoding="utf-8")
checks = {
    "un compteur invalide les callbacks GPS déjà en file": "generationGps: 0" in mapjs and "generation !== etat.generationGps" in mapjs,
    "l'arrêt manuel invalide la génération avant clearWatch": mapjs.index("etat.generationGps++;", mapjs.index("function basculerPosition")) < mapjs.index("navigator.geolocation.clearWatch(etat.watch)", mapjs.index("function basculerPosition")),
    "le callback de succès ignore les retours après arrêt": "if (generation !== etat.generationGps || etat.watch === null) return;" in mapjs,
    "le callback d'erreur ignore les anciennes générations": "if (generation !== etat.generationGps) return;" in mapjs,
    "les envois GPS sont mis en file": "var fileEnvoisGps = Promise.resolve();" in courier and "fileEnvoisGps = fileEnvoisGps.catch" in courier,
    "les commandes actives sont les seules ciblées": "Number(c.etape) === 3 || c.statut === \"expediee\"" in courier,
    "la purge serveur attend la fin des envois engagés": "return fileEnvoisGps.catch(function () {}).then(function () {\n      return API.livreurStopGeo" in courier,
    "la carte utilise l'arrêt ordonné": "arreterPartage: API.livreurStopGeo ? arreterGpsApresEnvois : null" in courier,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("OK" if ok else "FAIL") + " - " + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles anti-course GPS réussis")
if failed:
    raise SystemExit(1)
