import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("onglet Tableau de bord en premier",'data-tab="home"' in s and 'function homeView()' in s),
("six présentations distinctes",all(k in s for k in ('dispo === "orders"','dispo === "compact"','dispo === "business"','dispo === "neon"','dispo === "minimal"'))),
("action rapide de changement d'étape",'quick-status' in s and '"set-status"' in s),
("libellés de statuts en français","LIBELLES_STATUT" in s and "En livraison" in s),
("Réglages en rubriques repliables","function accordeon" in s and "c46-acc" in s),
("barre d'enregistrement visible","c46-sticky" in s),
("bouton Trouver mon identifiant vers userinfobot","https://t.me/userinfobot" in s and "Trouver un identifiant" in s),
("lien du bot plateforme cliquable","\"https://t.me/\" + encodeURIComponent(t.partage_bot)" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
