from pathlib import Path
root = Path(__file__).resolve().parents[1]
s = (root / "docs/reglages.js").read_text(encoding="utf-8")
checks = {
    "le champ de réglage GPS existe": 'id="rSuiviGpsClient"' in s,
    "la valeur enregistrée lit réellement la case cochée": '$("#rSuiviGpsClient").checked' in s,
    "le choix est inclus dans les données infos envoyées au serveur": 'suivi_gps_client:' in s and 'p_infos:' in s,
    "le mode local enregistre le même choix": 'r0.infos.suivi_gps_client = charge.p_infos.suivi_gps_client' in s,
    "le mode connecté met à jour l’état après sauvegarde": 'ETAT.r.infos.suivi_gps_client = charge.p_infos.suivi_gps_client' in s,
    "la valeur par défaut reste désactivée sauf activation explicite": 'ETAT.r.infos.suivi_gps_client === true' in s,
}
for label, ok in checks.items(): print(("OK" if ok else "ECHEC") + " - " + label)
if not all(checks.values()): raise SystemExit(1)
print(f"\n{sum(checks.values())}/{len(checks)} contrôles réussis")
