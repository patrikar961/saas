import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("plus de zone JSON dans les fonctions métier","c46-business-json" not in s and "objet JSON" not in s),
("onglet renommé en français clair","Avis et parrainage" in s and "Fonctions métier" not in s),
("avis lisibles avec note, texte et état","Aucun avis pour le moment" in s and "En attente" in s),
("publier / masquer / supprimer conservés",'toggle-review' in s and 'delete-business' in s),
("parrainage en lecture seule","Suivi du parrainage" in s),
("ouverture par défaut sur les avis",'businessResource: "reviews"' in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
