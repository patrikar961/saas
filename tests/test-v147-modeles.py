import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("plus de liste déroulante des modèles",'<select id="c46-r-tpl">' not in s),
("champ caché conservé pour l'enregistrement",'type="hidden" id="c46-r-tpl"' in s),
("aperçus des modèles à faire défiler","rangeeModeles" in s and "mockModele" in s and 'data-pick-key="template"' in s),
("choix de l'activité par pastilles","data-c46-arch" in s and "choixModeles" in s),
("aperçu du modèle même sans personnalisation","c46-tpl-big" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
