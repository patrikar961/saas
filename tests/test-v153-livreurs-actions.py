import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("bulle de message visible partout","c46-toast" in s and "#c46-toast.on" in s),
("désactivation confirmée et annoncée","Il sera déconnecté" in s and "est désactivé." in s),
("suppression refusée (historique) → désactivation proposée","doit rester dans l’historique" in s),
("bouton bloqué pendant l'envoi (pas de double action)","action.disabled = true" in s),
("création sans doublon",'btnCreer.disabled = true' in s),
("livreurs actifs en premier","(b.actif === true) - (a.actif === true)" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
