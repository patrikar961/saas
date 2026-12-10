import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("aperçus à faire défiler pour le tableau de bord","c46-pickrow" in s and 'data-pick-key' in s and "mockDispo" in s),
("aperçus pour palette et catalogue","mockPalette" in s and "mockCatalogue" in s),
("champs cachés conservant les identifiants de réglage",'type="hidden" id="' in s and 'data-c46-apparence="' in s),
("icônes de navigation",'class="c46-ico"' in s),
("navigation différente par présentation",all(('data-dashboard-layout="%s"] .c46-tabs'%k) in s for k in ("neon","compact","minimal","orders","business"))),
("barre d'application en bas (orders)","position:fixed;left:0;right:0;bottom:0" in s),
("menu latéral sur grand écran (business)","grid-template-columns:220px 1fr" in s),
("aperçu immédiat de la présentation choisie",'dispatchEvent(new Event("change"' in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
