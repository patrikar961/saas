#!/usr/bin/env python3
"""V114 : contrat statique des corrections de l'audit Réglages (le comportement est vérifié par tests/e2e/e2e-settings-v114.js)."""
import re, sys
from pathlib import Path
D = Path(__file__).resolve().parents[1] / "docs"
rg = (D / "reglages.js").read_text(encoding="utf-8"); app = (D / "app.js").read_text(encoding="utf-8")
ok = {
 "filtre Commandes : « Modes de service » (pluriel) reconnu": 'indexOf("mode") >= 0 && t.indexOf("service") >= 0' in rg and '"mode de service"' not in rg,
 "aucune aide parasite (6e argument de champ) pour WhatsApp / Telegram": not re.search(r'"tel", "whatsapp"\)|"text", "telegram"\)', rg),
 "identifiant Telegram : plus de nettoyage silencieux avant enregistrement": 'chatTelegramValide()' in rg and rg.count('if (!chatTelegramValide())') >= 2,
 "Array.prototype n'est plus modifié": 'Array.prototype.concatAvis' not in app and '.concatAvis(' not in app,
 "fenêtre d'accueil : clé « vu » limitée à la fréquence once": 'frequence === "once" && lire(CLE_ACCUEIL_VU, false)) || document.getElementById("accueilInvite")' in app,
 "Infos : la liste de contacts n'est plus concaténée en texte": 'typeof r.contact === "string"' in app and 'esc(r.contact || "—")' not in app,
 "Infos : horaires = ligne d'horaires enregistrée": 'r.baseline || i.horaires' in app,
 "vitrine : seuil de livraison offerte lu dans les réglages": '.heros .preuves li:nth-child(3)' in app,
 "navigation : écouteur hashchange": 'addEventListener("hashchange"' in app,
}
bad = [k for k, v in ok.items() if not v]
for k, v in ok.items(): print(("OK   " if v else "FAIL ") + k)
print(f"\n{len(ok)-len(bad)}/{len(ok)}"); sys.exit(1 if bad else 0)
