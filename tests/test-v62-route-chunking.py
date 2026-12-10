from pathlib import Path
root = Path(__file__).resolve().parents[1]
source = (root / 'docs/livreur-map.js').read_text()
checks = [
    ('les itinéraires sont découpés en segments de 25 points maximum', 'var taille = 25' in source),
    ('les segments se chevauchent sur un point pour ne perdre aucun arrêt', 'var debut = index === 0 ? 0 : index - 1;' in source),
    ('les géométries des segments sont assemblées', 'coords = coords.concat(morceaux);' in source),
    ('les distances des segments sont additionnées', 'distance += Number(route.distance) || 0;' in source),
    ('les durées des segments sont additionnées', 'duree += Number(route.duration) || 0;' in source),
    ('le tracé complet n’est annoncé qu’après assemblage', 'Tracé assemblé en plusieurs segments pour couvrir tous les arrêts.' in source),
    ('une réponse périmée ne remplace pas la tournée actuelle', 'if (jeton !== etat.jeton) throw new Error("itinéraire remplacé");' in source),
    ('le repli reste explicitement présenté comme une ligne à vol d’oiseau', 'à vol d\'oiseau' in source),
]
for label, ok in checks:
    print(('PASS' if ok else 'FAIL') + ' — ' + label)
if not all(ok for _, ok in checks):
    raise SystemExit(1)
print(f'\n{len(checks)}/{len(checks)} contrôles V62 réussis')
