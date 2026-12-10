from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / 'docs/livreur-map.js').read_text(encoding='utf-8')
start = source.index('    }, function (err) {', source.index('function basculerPosition'))
end = source.index('    }, { enableHighAccuracy:', start)
handler = source[start:end]
checks = {
    'le callback ignore les erreurs d un ancien watch': 'if (generation !== etat.generationGps) return;' in handler,
    'le callback invalide la génération GPS': 'etat.generationGps++;' in handler,
    'le watch navigateur est réellement libéré': 'navigator.geolocation.clearWatch(etat.watch);' in handler,
    'le watch est marqué arrêté après erreur': 'etat.watch = null;' in handler,
    'le compteur anti-throttle est réinitialisé': 'etat.dernierEnvoiGps = 0;' in handler,
    'une erreur déclenche la purge serveur si le suivi est activé': 'if (etat.suiviGpsAutorise && etat.arreterPartage)' in handler,
    'la purge passe par le callback partagé': 'etat.arreterPartage();' in handler,
    'le message indique que le partage est arrêté': 'Le partage GPS a été arrêté' in handler and 'Le partage GPS a été arrêté ;' in handler,
}
for label, ok in checks.items(): print(('OK' if ok else 'FAIL') + ' - ' + label)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles de coupure GPS réussis")
if not all(checks.values()): raise SystemExit(1)
