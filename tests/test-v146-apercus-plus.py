import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("aperçu des coordonnées",'data-live="contact"' in s and "Nous contacter" in s),
("aperçu des canaux du client",'data-live="canaux"' in s and "Comment voulez-vous être prévenu" in s),
("aperçu du parrainage",'data-live="parrainage"' in s and "Parrainez vos proches" in s),
("plus de mention Modules métier","Modules métier" not in s),
("valeurs saisies échappées",'escapeHtml(valChamp("c46-r-c-" + c[0]))' in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
