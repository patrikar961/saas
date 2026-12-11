import sys
m=open("docs/livreur-map.js",encoding="utf-8").read()
l=open("docs/livreur.js",encoding="utf-8").read()
c=[("bouton bascule Partager / Masquer ma position","🙈 Masquer ma position" in m and "function majBouton" in m),
("état du bouton tenu à jour","setInterval(majBouton, 1000)" in m and 'aria-pressed' in m),
("témoin d'envoi visible",'data-gps-envoi' in m and "etatEnvoi: etatEnvoi" in m),
("envoi réussi affiché","Position partagée avec le client" in l),
("refus serveur expliqué","Position refusée" in l),
("aucune livraison en route expliqué","aucune livraison en route" in l),
("erreur réseau affichée","Envoi impossible" in l)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
