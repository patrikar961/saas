import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("aperçu téléphone de l'accueil",'data-live=\\"identite\\"' in s and "c46-phone" in s),
("aperçus panier, modes et fenêtre",all(('data-live=\\"%s\\"'%k) in s for k in ("livraison","modes","accueil"))),
("mise à jour pendant la saisie","majApercusLive" in s and 'root.addEventListener("input", function (e)' in s),
("surbrillance de l'endroit modifié","CHAMP_VERS_APERCU" in s and "c46-hl" in s),
("couleurs de la vitrine utilisées","paletteVitrine" in s),
("textes échappés dans l'aperçu","function vide(v, defaut) { return v ? escapeHtml(v)" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
