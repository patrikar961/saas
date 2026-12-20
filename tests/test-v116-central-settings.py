#!/usr/bin/env python3
"""V116 : contrat statique des réglages de boutique en mode central (comportement : tests/e2e/e2e-central-settings-v116.js)."""
import sys
from pathlib import Path
D = Path(__file__).resolve().parents[1] / "docs"
g = (D / "tenant-central-gestion.js").read_text(encoding="utf-8")
fn = (D.parent / "supabase" / "functions" / "tenant-business-api" / "index.ts")
srv = fn.read_text(encoding="utf-8") if fn.exists() else ""
ok = {
 "formulaire de réglages de boutique branché dans la vue Réglages": "boutiqueView() +" in g and "function boutiqueView()" in g,
 "même forme de données que la page historique (livraison, modes, contact, accueil, infos.canaux_client)": all(k in g for k in ["d.livraison =", "d.modes = modes", "d.contact = CANAUX_PUBLICS", "d.accueil =", "canaux_client:"]),
 "validation : au moins un mode ouvert": "Laissez au moins un mode de service ouvert." in g,
 "validation : e-mail, site web, WhatsApp": all(k in g for k in ["adresse e-mail n’est pas valide", "doit commencer par http", "8 à 15 chiffres"]),
 "taille contrôlée avant envoi (limite serveur 12000 octets)": "LIMITE_REGLAGES = 11500" in g and (not srv or "12000" in srv),
 "enregistrement : le formulaire passe avant l'envoi": g.index("collecterBoutique(parsed)") < g.index('call("settings", "save", { data: parsed })', g.index("collecterBoutique(parsed)")),
 "message d'échec fidèle : ne prétend pas que les réglages sont enregistrés si la première sauvegarde échoue": "var reglagesGenerauxEnregistres = false" in g and "Échec de l’enregistrement des réglages :" in g and "Réglages généraux enregistrés, mais l’enregistrement Telegram" in g,
 "montants saisis avec virgule acceptés (champ texte décimal)": 'inputmode="decimal"' in g,
 "aperçu des coordonnées respecte l’interrupteur « Afficher ce lien »": 'valChamp("c46-r-c-actif-" + c[0])' in g,
 "horaires des jours fermés conservés séparément": "horaires_inactifs" in g and "delete horairesInactifs[j[0]]" in g,
 "médias supprimés uniquement après suppression confirmée du produit": g.indexOf("if (ressource === \"products\")") < g.indexOf("galerie.forEach(function (m) { if (m && m.path) chemins.push(m.path); })") and "produits.forEach(function (p)" not in g,
 "suppression unitaire : médias nettoyés uniquement après suppression du produit": g.includes('var deleteGallery = deleteProduct && deleteProduct.contenu && Array.isArray(deleteProduct.contenu.media_gallery)') and g.indexOf('call("products", "delete", { id: deleteProductId })') < g.indexOf('mediaCall("delete", { path: m.path })', g.indexOf('call("products", "delete", { id: deleteProductId })')) and "n’ont pas pu être nettoyés du stockage" in g,
 "horaires archivés validés même quand le jour est fermé": 'erreur = erreur || (j[1] + " : l’heure de fin doit suivre l’heure de début.")' in g and 'erreur = erreur || (j[1] + " : la seconde plage doit commencer après la première.")' in g,
}
bad = [k for k, v in ok.items() if not v]
for k, v in ok.items(): print(("OK   " if v else "FAIL ") + k)
print(f"\n{len(ok)-len(bad)}/{len(ok)}"); sys.exit(1 if bad else 0)
