import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("plus de zone JSON pour les variantes",'id="c46-options"' not in s and "Variantes (JSON" not in s),
("lignes nom + prix","c46-option-row" in s and "c46-opt-nom" in s and "c46-opt-prix" in s),
("bouton ajouter / retirer",'add-option' in s and 'remove-option' in s),
("identifiants existants conservés","getAttribute(\"data-id\")" in s),
("identifiant créé depuis le nom","slugVariante" in s),
("prix à 2 décimales contrôlé","Math.round(prix * 100) !== prix * 100" in s),
("liste déroulante de variantes courantes","c46-opt-pick" in s and "VARIANTES_COURANTES" in s),
("variantes propres au commerçant proposées","variantesPropres" in s and "Vos variantes" in s),
("saisie libre possible","Utilisez « Ajouter une variante »" in s),
("limite 100 variantes","100 variantes maximum" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
