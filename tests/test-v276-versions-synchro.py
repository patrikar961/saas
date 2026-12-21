# V276 — synchro des numéros de version de cache.
# Depuis V241, chaque fichier porte son propre numéro (?v=N) au lieu d'un numéro commun. Ce contrôle remplace les
# anciens tests qui figeaient « ?v=226 » : un même fichier doit être appelé avec le MÊME numéro partout
# (chargeur de boutique, démo locale, pages HTML). Sinon un téléphone peut garder une ancienne copie d'un côté
# (ex. la gestion en ligne en v268 pendant que la démo charge v269).
import re, sys
from pathlib import Path
DOCS = Path(__file__).resolve().parents[1] / "docs"
sources = [DOCS / "tenant-loader.js"] + sorted(DOCS.glob("*.html"))
vus = {}
for f in sources:
    for nom, v in re.findall(r'["\'/ ]([A-Za-z0-9_.-]+\.(?:js|css))\?v=(\d+)', f.read_text(encoding="utf-8")):
        vus.setdefault(nom, {}).setdefault(v, set()).add(f.name)
derive = {nom: d for nom, d in vus.items() if len(d) > 1}
for nom, d in sorted(derive.items()):
    print("ÉCHEC —", nom, "appelé avec plusieurs versions :", {v: sorted(f) for v, f in d.items()})
if derive: sys.exit(1)
assert len(vus) >= 30, "trop peu de fichiers versionnés trouvés : " + str(len(vus))
print(f"OK — {len(vus)} fichiers versionnés, chacun avec un seul numéro partout")
