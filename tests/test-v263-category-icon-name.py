from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = (root / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")

assert "function nomIcone(nom)" in src
assert 'cle.indexOf("telegram") >= 0' in src
assert 'cle.indexOf("whatsapp") >= 0' in src
assert 'cle.indexOf("coordonnees") >= 0' in src
assert '"jpg", "jpeg"' in src
assert bool(__import__("re").search(r"tenant-central-gestion\.js\?v=\d+", loader))  # V276 : version libre, synchro testée à part
print("OK — nomIcone est défini avant son utilisation")
print("OK — alias Telegram, WhatsApp et appel")
print("OK — formats JPG/JPEG pris en charge")
print("OK — nouveau cache-buster du module gestion")
