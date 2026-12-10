import re,sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("lien mot de passe oublié","c46-forgot" in s and "Mot de passe oublié ?" in s),
("appel recover","/auth/v1/recover" in s),
("nouveau mot de passe via PUT","/auth/v1/user" in s and 'method: "PUT"' in s),
("traduction invalid_credentials","invalid_credentials" in s and "E-mail ou mot de passe incorrect" in s),
("plus de message brut anglais","new Error(data.msg" not in s),
("jeton de récupération lu dans l'URL","type=(recovery|invite)" in s),
("hash nettoyé","history.replaceState" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
