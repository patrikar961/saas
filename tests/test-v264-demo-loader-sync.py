from pathlib import Path
import re

# V276 : la règle « la démo locale et le mode en ligne chargent la MÊME version du tableau de bord » est gardée,
# sans figer le numéro (synchro générale : test-v276-versions-synchro.py).
root = Path(__file__).resolve().parents[1]
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")
demo = re.search(r'"gestion\.html": \[[^\]]*"tenant-central-gestion\.js\?v=(\d+)"', loader)
central = re.search(r'\? \[[^\]]*"tenant-central-gestion\.js\?v=(\d+)"\]', loader)
assert demo, "La démo locale ne charge pas le tableau de bord"
assert central, "Le mode en ligne ne charge pas le tableau de bord"
assert demo.group(1) == central.group(1), "La démo locale ne charge pas la version actuelle du dashboard (%s / %s)" % (demo.group(1), central.group(1))
assert re.search(r'"tenant-central-storefront\.js\?v=\d+"', loader), "Le storefront de la démo doit être chargé"
print("OK — démo locale et mode en ligne : même version du tableau de bord (v%s)" % demo.group(1))
print("OK — le storefront central est chargé")
