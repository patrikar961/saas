import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("sous-rubriques repliables (h4)","c46-sub" in s and 'split("<h4>")' in s),
("pastilles et textes d'accueil en sous-rubriques","<h4>Pastilles de la page" in s and "<h4>Textes de la page d’accueil</h4>" in s),
("studio découpé en sous-rubriques","<h4>Couleurs</h4>" in s and "<h4>Disposition</h4>" in s),
("couleurs sobres du tableau de bord","COULEURS_TDB" in s and "dashboard_palette" in s and "papier" in s and "ardoise" in s),
("couleurs du tableau de bord enregistrées",'"theme", "dashboard_layout", "dashboard_palette", "catalogue_layout"' in s),
("palettes sobres avant les néons",'k.indexOf("neon-") !== 0' in s),
("quatre styles en plus",all(('data-dashboard-layout="%s"]'%k) in s for k in ("glass","rail","tiles","elegant"))),
("boutons accessibles au doigt (44 px) et focus visible","min-height:44px" in s and "focus-visible" in s),
("plus de message JSON visible","JSON invalide" not in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
