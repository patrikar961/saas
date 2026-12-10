from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = (root / 'docs' / 'reglages.js').read_text(encoding='utf-8')
checks = {
    'option visible dans les réglages commerçant': 'id="rSuiviGpsClient"' in source and 'Autoriser le suivi GPS pour mes clients' in source,
    'désactivée par défaut si aucune valeur enregistrée': "i.suivi_gps_client === true ? 'checked' : ''" in source,
    'valeur incluse dans les données enregistrées': 'suivi_gps_client: $("#rSuiviGpsClient") ? $("#rSuiviGpsClient").checked' in source,
    'valeur persistée en mode démonstration': 'r0.infos.suivi_gps_client = charge.p_infos.suivi_gps_client;' in source,
    'valeur conservée après enregistrement connecté': 'ETAT.r.infos.suivi_gps_client = charge.p_infos.suivi_gps_client;' in source,
    'isolation et information du livreur expliquées': 'Ce choix concerne uniquement votre boutique' in source and 'Le livreur doit être informé lorsque le suivi est actif' in source,
    'pas de promesse mensongère de suivi déjà opérationnel': 'la transmission sécurisée et l’affichage côté client restent à finaliser' in source,
}
for label, ok in checks.items():
    print(('OK' if ok else 'ECHEC') + ' - ' + label)
if not all(checks.values()):
    raise SystemExit(1)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles réussis")
