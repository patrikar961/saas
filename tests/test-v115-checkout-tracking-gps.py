#!/usr/bin/env python3
"""V115 : contrat statique (parcours de commande, cohérence du suivi, GPS livreur).
Le comportement est vérifié par tests/e2e/e2e-checkout-channel-v115.js, e2e-tracking-coherence-v115.js, e2e-livreur-gps-v115.js."""
import sys
from pathlib import Path
D = Path(__file__).resolve().parents[1] / "docs"
rd = lambda n: (D / n).read_text(encoding="utf-8")
app, rg, pay, liv, ges = rd("app.js"), rd("reglages.js"), rd("paiement.js"), rd("livreur.js"), rd("gestion.js")
ok = {
 "commande : le canal client ne dépend plus des coordonnées du commerçant": "canauxVendeur()" in app and "infos.canaux_client" in app,
 "commande : le bouton WhatsApp vendeur garde les coordonnées du commerçant": app.count("canauxVendeur()") >= 3,
 "réglages : cases « canaux proposés au client » enregistrées dans infos": "canaux_client: canauxClientCoches()" in rg and "rCanalClient_" in rg,
 "réglages : la rubrique est rangée dans le filtre Commandes": '"canaux") >= 0 && t.indexOf("client") >= 0) return "commandes"' in rg.replace("t.indexOf(", "t.indexOf(") or 'indexOf("canaux") >= 0' in rg,
 "suivi : libellé de paiement contextuel (espèces à la remise)": "À régler en espèces à la remise" in pay and "libelleEtat" in pay and "P.libelleEtat(c)" in app,
 "suivi : première étape cohérente avec le moyen de paiement": "texteReception" in pay and "paiement.texteReception(c)" in app and "en attente de vérification ou de règlement" not in app,
 "suivi : étapes dédiées au retrait / meet-up": "Prête pour le retrait" in app and "Remise effectuée" in app,
 "gestion : paiement en espèces « à encaisser » / « encaissé »": "à encaisser à la remise" in ges and "Prête pour le retrait" in ges,
 "accueil : preuves hydratées selon les modes ouverts": "Retrait en main propre" in app and "« 48 h Expédition »" in app,
 "livreur : suivi_gps_client conservé à la connexion": 'suivi_gps_client: r.suivi_gps_client === true };' in liv and liv.count("suivi_gps_client: r.suivi_gps_client === true") >= 2,
 "livreur : espèces « à encaisser à la remise » visible": "À encaisser à la remise" in liv,
 "livreur : pastille étape 1 = « En préparation » (comme côté client)": "📦 En préparation" in liv and "📦 Prête" not in liv,
}
bad = [k for k, v in ok.items() if not v]
for k, v in ok.items(): print(("OK   " if v else "FAIL ") + k)
print(f"\n{len(ok)-len(bad)}/{len(ok)}"); sys.exit(1 if bad else 0)
