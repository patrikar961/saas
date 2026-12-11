import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("commandes en cartes colorées","c46-order" in s and "border-left-color:" in s),
("filtres avec compteurs","data-c46-ofiltre" in s and "c46-count" in s),
("recherche par référence, nom, téléphone","c46-osearch" in s and "filtrerCommandes" in s),
("étape suivante en un geste dans la liste","actionRapide(o) + '<button data-c46=\"toggle-order-detail\"" in s),
("frise des étapes","function frise" in s),
("appel et itinéraire","\"tel:\" + brut" in s and "google.com/maps/search" in s),
("téléphone nettoyé pour le lien d'appel",'replace(/[^+0-9]/g, "")' in s),
("créneau et note du client affichés","client.creneau" in s and "client.note" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
