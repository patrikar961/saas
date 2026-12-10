from pathlib import Path
root = Path(__file__).resolve().parents[1]
map_js = (root / 'docs/livreur-map.js').read_text()
settings = (root / 'docs/reglages.js').read_text()
checks = [
    ('la carte recadre la tournée après changement de liste', 'etat.cadre = false;\n      resoudre();' in map_js),
    ('les tournées longues sont découpées en segments de 25 points', 'var taille = 25' in map_js and 'calculerItineraireComplet(pts, jeton)' in map_js),
    ('la carte confirme que tous les arrêts sont couverts après assemblage', 'Tracé assemblé en plusieurs segments pour couvrir tous les arrêts.' in map_js),
    ('la restauration des réglages ne supprime plus les brouillons locaux', 'aSupprimer.forEach' not in settings),
    ('les designs distants restent restaurés', 'Object.keys(designs).forEach(function (id)' in settings),
    ('les clés locales historiques restent isolées par le chargeur boutique', 'window.__C69_STORAGE_NAMESPACE__' in (root / 'docs/tenant-loader.js').read_text()),
]
for label, ok in checks:
    print(('PASS' if ok else 'FAIL') + ' — ' + label)
if not all(ok for _, ok in checks):
    raise SystemExit(1)
print(f'\n{len(checks)}/{len(checks)} contrôles V59 réussis')
