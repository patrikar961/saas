from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
src = (root / "docs/livreur.js").read_text(encoding="utf-8")
m = re.search(r'\$\("#lQuitter"\)\.addEventListener\("click", function \(\) \{(.*?)\n    \}\);', src, re.S)
h = m.group(1) if m else ""

def pos(s):
    return h.find(s)

checks = {
    "gestionnaire de déconnexion trouvé": bool(m),
    "envois en file annulés avant tout": pos("ETAT.suiviGpsClient = false;") != -1,
    "watch local arrêté de façon synchrone": pos("desactiverSuiviGps()") > pos("ETAT.suiviGpsClient = false;"),
    "purge serveur ordonnée après les envois engagés": "arreterGpsApresEnvois()" in h,
    "plafond de 3 s pour ne jamais bloquer la sortie": "Promise.race" in h and "3000" in h,
    "fermeture de session uniquement dans sortir(), après la purge": pos("garderMdp(\"\")") > pos("function sortir") and h.count("garderMdp(\"\")") == 1,
    "sortir() est idempotent (course purge/timeout)": "if (fini) return;" in h,
    "sortie aussi en cas d'échec de la purge": "then(sortir, sortir)" in h,
}
for label, ok in checks.items():
    print(("OK" if ok else "ÉCHEC") + " — " + label)
print(f"\n{sum(checks.values())}/{len(checks)} vérifications réussies")
raise SystemExit(0 if all(checks.values()) else 1)
