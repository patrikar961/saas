import sys
m=open("docs/livreur-map.js",encoding="utf-8").read()
l=open("docs/livreur.js",encoding="utf-8").read()
g=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("dernière position mémorisée","etat.dernierePos = { lat: pos.coords.latitude" in m),
("renvoi périodique même sans déplacement","setInterval(function () { envoyerDernierePosition(false); }, 5000)" in m),
("pas de renvoi si partage arrêté, page cachée ou position > 10 min","etat.watch === null" in m and "document.hidden" in m and "600000" in m),
("rythme serveur respecté (15 s)","Date.now() - etat.dernierEnvoiGps < 15000" in m),
("envoi immédiat au départ","carteL.envoyerMaintenant" in l and "envoyerMaintenant: function" in m),
("rappel d'activer le partage au départ","Partager ma position avec les clients » sur la carte" in l),
("numéro du livreur pour WhatsApp/SMS direct",'id="c46-share-tel"' in g and "https://wa.me/\" + num" in g and "numeroInternational" in g)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
