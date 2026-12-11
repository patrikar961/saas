from pathlib import Path
root = Path(__file__).resolve().parents[1]
ui = (root / "docs/tenant-central-gestion.js").read_text()
app = (root / "docs/app.js").read_text()
idx = (root / "docs/index.html").read_text()
loader = (root / "docs/tenant-loader.js").read_text()
pl = (root / "docs/prechargeur.js").read_text()
checks = {
    "la fiche commande propose toujours « Prévenir »": "bandeauPrevenir(o, true)" in ui,
    "la proposition qui suit un changement d'étape garde sa croix": "(proposition ? '<button type=\"button\" class=\"c46-prevenir-x\"" in ui,
    "la proposition flottante n'est pas masquée par la fiche d'une autre commande": ":not(.c46-prevenir--fiche)" in ui and "data-prev-id" in ui,
    "Telegram reste prévenu automatiquement (pas de bouton)": 'client.contact_canal === "telegram") return ""' in ui,
    "vérification : un bouton par canal choisi, numéro français converti": 'verif-canal--wa' in app and 'num = "33" + num.slice(1)' in app,
    "vérification : numéro et identifiant saisis dans le réglage, liés aux coordonnées": 'data-vc-miroir="c46-r-c-whatsapp"' in ui and 'data-vc-miroir="c46-r-c-telegram"' in ui,
    "préchargeur : module Telegram chargé seulement dans Telegram": "tgWebApp" in idx and '<script src="https://telegram.org/js/telegram-web-app.js"></script>' not in idx,
    "préchargeur : fichiers téléchargés en parallèle, exécutés dans l'ordre": "script.async = false" in loader,
    "préchargeur : logo visible 0,35 s au lieu de 0,7 s": "350 - (Date.now() - DEBUT)" in pl,
}
bad = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(("PASS" if v else "FAIL") + " — " + k)
if bad: raise SystemExit(1)
