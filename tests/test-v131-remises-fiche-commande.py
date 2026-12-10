"""V131 : la fiche commande du commerçant détaille remise parrainage et avoir (fonction réellement exécutée via Node)."""
import os, re, subprocess, sys, json
R = os.path.join(os.path.dirname(__file__), "..")
src = open(os.path.join(R, "docs/tenant-central-gestion.js"), encoding="utf-8").read()
n = 0
def ok(x, m):
    global n
    if not x: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
m = re.search(r"  function remisesDetail46\(t\) \{.*?\n  \}\n", src, re.S)
ok(m is not None, "fonction remisesDetail46 présente")
ok("remisesDetail46(totals) +" in src and src.index("remisesDetail46(totals)") < src.index("Total enregistré"), "affichée avant le total enregistré")
js = "const escapeHtml=v=>String(v).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\n" + m.group(0) + \
  "\nconsole.log(JSON.stringify([remisesDetail46({}),remisesDetail46({remise_parrainage:5,code_parrain:'C69-AB2CD'}),remisesDetail46({remise_avoir:2.5}),remisesDetail46({code_parrain:'<b>',remise_parrainage:1})]));"
out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
ok(out[0] == "", "commande sans remise : aucune ligne ajoutée")
ok("−5.00 €" in out[1] and "C69-AB2CD" in out[1], "remise parrainage affichée avec le code")
ok("Avoir parrainage utilisé" in out[2] and "−2.50 €" in out[2], "avoir affiché")
ok("<b>" not in out[3] and "&lt;b&gt;" in out[3], "valeurs échappées (pas d'injection HTML)")
print("TOTAL", n, "contrôles OK")
