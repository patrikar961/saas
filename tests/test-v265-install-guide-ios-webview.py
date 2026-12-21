from pathlib import Path

root = Path(__file__).resolve().parents[1]
app = (root / "docs/app.js").read_text(encoding="utf-8")
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")

import re
# V276 : la détection a été élargie (Telegram par son objet, ChatGPT, Google, LinkedIn, tout navigateur iOS qui n'est pas Safari) ;
# on vérifie qu'elle couvre toujours chacun des navigateurs intégrés d'origine.
m = re.search(r"var navigateurIntegreIOS = ios && \((.*?)\);\n", app)
assert m and all(n in m.group(1) for n in ["Telegram", "Instagram", "Snapchat", "TikTok", "FBAN", "FBAV", "Messenger"]) and "!/Safari/i.test(uaInstallation)" in m.group(1)
assert "boussole en bas à droite" in app
assert "Dans Safari, touchez <b>Partager</b>" in app
assert "D’abord, ouvrez Safari :" in app
assert re.search(r'"app\.js\?v=\d+"', loader)  # V276 : version libre, synchro testée à part
print("OK — webviews iOS détectées")
print("OK — ouverture de Safari expliquée avant les étapes d'installation")
print("OK — le chargeur charge app.js (version synchronisée)")
