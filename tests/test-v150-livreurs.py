import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("tournées regroupées par livreur avec arrêts numérotés","c46-tour" in s and "c46-stop-num" in s),
("livraisons à affecter mises à part","À affecter" in s),
("itinéraire de la tournée","maps/dir/?api=1" in s),
("livreurs en cartes avec interrupteurs","c46-courier" in s and "c46-switch" in s),
("options d'accès repliées","Accès et options" in s),
("accès à transmettre mis en avant, envoi par SMS","c46-reveal" in s and 'href="sms:' in s),
("envoi par WhatsApp et Telegram","https://wa.me/?text=" in s and "https://t.me/share/url?url=" in s),
("contrôles existants conservés",all(x in s for x in ('data-vis="voir_montants"','data-newmode=','data-assign=','data-c46="tour-up"','data-c46="courier-secret"','id="c46-courier"'))),
("plus de mention « historique » dans les modes d'accès","Code livreur (historique)" not in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
