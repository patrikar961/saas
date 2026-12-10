from pathlib import Path

root = Path(__file__).resolve().parents[1]
livreur = (root / "docs/livreur.js").read_text(encoding="utf-8")
carte = (root / "docs/livreur-map.js").read_text(encoding="utf-8")

checks = {
    "la tournée vide est détectée avant le montage de la carte": "if (!enCours || !enCours.length)" in livreur,
    "la tournée vide déclenche la désactivation du GPS": "window.Corner69LivreurMap.desactiverSuiviGps();" in livreur,
    "le partage actif est détecté avant révocation": "var partageActif = etat.watch !== null || etat.suiviGpsAutorise;" in carte,
    "la purge serveur n'est appelée que si le partage était actif": "if (partageActif && etat.arreterPartage)" in carte,
    "le watch local est invalidé et arrêté": "etat.generationGps++; navigator.geolocation.clearWatch(etat.watch); etat.watch = null;" in carte,
    "le message d’arrêt ne prétend pas que le commerçant a désactivé l’option": "Le partage GPS est arrêté. Votre position n'est plus partagée avec les clients." in carte,
}

for label, ok in checks.items():
    print(("OK" if ok else "ÉCHEC") + " — " + label)

print(f"\n{sum(checks.values())}/{len(checks)} vérifications réussies")
raise SystemExit(0 if all(checks.values()) else 1)
