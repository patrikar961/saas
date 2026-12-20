from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
canaux = (ROOT / "docs/icones-canaux.js").read_text(encoding="utf-8")
reglages = (ROOT / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
assert 'new URL("/icones/"' in canaux
assert 'new URL("/icones/"' in reglages
assert 'whatsapp.svg' in canaux
assert 'telegram.png' in canaux
assert 'appel.jpg' in canaux
assert (ROOT / "docs/icones/whatsapp.svg").is_file()
assert (ROOT / "docs/icones/telegram.png").is_file()
assert (ROOT / "docs/icones/appel.jpg").is_file()
print("OK — chemin des icônes résolu depuis la racine du site")
print("OK — Telegram, WhatsApp et appel téléphonique reconnus")
print("OK — les trois fichiers d'icônes attendus sont présents")
