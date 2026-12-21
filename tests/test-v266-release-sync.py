from pathlib import Path

root = Path(__file__).resolve().parents[1]
app = (root / "docs/app.js").read_text(encoding="utf-8")
gestion = (root / "docs/tenant-central-gestion.js").read_text(encoding="utf-8")
loader = (root / "docs/tenant-loader.js").read_text(encoding="utf-8")
channels = (root / "docs/icones-canaux.js").read_text(encoding="utf-8")
storefront = (root / "docs/tenant-central-storefront.js").read_text(encoding="utf-8")
index = (root / "docs/index.html").read_text(encoding="utf-8")
guide = (root / "docs/installer-guide-v262.js").read_text(encoding="utf-8")
dashboard = (root / "docs/gestion.html").read_text(encoding="utf-8")

# Category icon upload and custom background are saved and passed to storefront.
assert 'scope: "category"' in gestion
assert 'icon_path: categoryIcon && categoryIcon.path' in gestion
assert 'icon_url: categoryIcon && categoryIcon.url' in gestion
assert 'bg_color: (document.getElementById("c46-cbg") || {}).value' in gestion
assert 'icon_url: c.icon_url || ""' in storefront
assert 'bg_color: c.bg_color || "#28221d"' in storefront
assert 'styleFond' in app and 'c.bg_color' in app

# Custom channel icon filenames in docs/icones are recognized.
assert 'whatsapp: ["whatsapp.svg"' in channels
assert 'telegram: ["telegram.svg"' in channels
assert 'appel.jpg' in channels

# Phone/contact icon aliases and responsive action buttons.
assert 'cle === "phone" || cle === "tel" || cle === "call"' in gestion
assert '.c46-alertes-etat__ligne>button' in gestion
assert '@media(max-width:420px)' in gestion

# iOS in-app browsers are told to open Safari first.
assert '!/Safari/i.test(uaInstallation)' in app
assert 'boussole en bas à droite' in app
assert 'D’abord, ouvrez Safari :' in app

# Category editor has quick color swatches and a live contrast-safe preview.
assert 'data-c46-color' in gestion
assert 'c46-cat-swatches' in gestion
assert 'preview.style.color = lum > 0.62' in gestion

# Telegram's embedded browser must not show the PWA promotion modal.
assert 'function navigateurTelegramIntegre()' in app
assert 'contexteTelegramActif() || navigateurTelegramIntegre()' in app
assert 'window.TelegramWebviewProxy' in app
assert 'window.TelegramWebviewProxy' in guide

# Latest scripts are cache-busted on platform entry points.
# V276 : numéros libres ; chaque module doit être chargé, et un même fichier porte le même numéro partout
# (contrôle général : test-v276-versions-synchro.py).
import re
for nom in ["icones-canaux.js", "tenant-central-gestion.js", "app.js", "tenant-central-storefront.js"]:
    assert re.search(r'"' + re.escape(nom) + r'\?v=\d+"', loader), nom
vi = re.search(r'tenant-loader\.js\?v=(\d+)', index); vd = re.search(r'tenant-loader\.js\?v=(\d+)', dashboard)
assert vi and vd and vi.group(1) == vd.group(1), "vitrine et gestion doivent charger le même chargeur"

print("OK — catégories : icône, fond, palettes et aperçu en direct")
print("OK — la fenêtre PWA est masquée dans le navigateur Telegram")
print("OK — fichiers Telegram, WhatsApp et appel reconnus")
print("OK — bouton Activer adapté aux petits écrans")
print("OK — aide d'installation iOS adaptée aux navigateurs intégrés")
print("OK — chargeurs et versions de modules synchronisés")
