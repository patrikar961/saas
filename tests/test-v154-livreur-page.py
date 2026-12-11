import sys
l=open("docs/livreur.js",encoding="utf-8").read()
g=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("page livreur aux couleurs de la boutique","function themeBoutique" in l and 'action: "catalogue"' in l and "Corner69Theme.appliquer(th)" in l),
("dernière palette appliquée tout de suite","corner69.livreur.theme." in l),
("Actualiser donne un retour visible","À jour : aucune livraison" in l and 'classList.add("tourne")' in l),
("nom de la boutique à la place de la marque plateforme","function logoHtml" in l and "Shop<b>Tavitrine</b>" in l.split("function logoHtml")[1][:600]),
("liens de démonstration masqués chez un vrai livreur","function masquerLiensDemo" in l),
("homonymes de livreurs distingués","function nomLivreur" in g and g.count("nomLivreur(c)")>=4),
("création d'un homonyme signalée","existe déjà. Pour éviter de confondre" in g)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
