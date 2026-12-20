from pathlib import Path

root = Path(__file__).resolve().parents[1]
app = (root / "docs/app.js").read_text(encoding="utf-8")
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")

assert "var navigateurIntegreIOS = ios && /Telegram|Instagram|Snapchat|TikTok|FBAN|FBAV|Messenger/i" in app
assert "boussole en bas à droite" in app
assert "Dans Safari, touchez <b>Partager</b>" in app
assert "D’abord, ouvrez Safari :" in app
assert '"app.js?v=264"' in loader
print("OK — webviews iOS détectées")
print("OK — ouverture de Safari expliquée avant les étapes d'installation")
print("OK — le chargeur force app.js v264")
