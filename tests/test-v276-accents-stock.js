/* V276 — trois défauts trouvés en remettant les tests à jour :
   1. icônes personnelles : « Prévenir mes clients » donnait « pre-venir-mes-clients » (accents mal retirés) ;
   2. recherche de l'admin : même erreur (« prevenir » ne trouvait pas « Prévenir ») ;
   3. vitrine : un produit épuisé SANS variantes restait commandable (sa variante « std » était « disponible »). */
"use strict";
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const D = path.resolve(__dirname, "..", "docs");
const extraire = (src, nom) => { const i = src.indexOf("function " + nom + "("); assert.ok(i >= 0, nom); let p = src.indexOf("{", i), n = 0, j = p;
  for (; j < src.length; j++) { if (src[j] === "{") n++; else if (src[j] === "}" && --n === 0) break; } return src.slice(i, j + 1); };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const g = fs.readFileSync(path.join(D, "tenant-central-gestion.js"), "utf8");
const nomIcone = new Function(extraire(g, "nomIcone") + "; return nomIcone;")();
assert.equal(nomIcone("Prévenir mes clients"), "prevenir-mes-clients"); assert.equal(nomIcone("Sécurité"), "securite"); assert.equal(nomIcone("Être prévenu"), "etre-prevenu");
ok("icônes personnelles : « Prévenir mes clients » → prevenir-mes-clients, « Sécurité » → securite");
const a = fs.readFileSync(path.join(D, "admin.js"), "utf8");
const rech = new Function(extraire(a, "normaliserRecherche") + "; return normaliserRecherche;")();
assert.equal(rech("  Prévenir Café "), "prevenir cafe"); ok("recherche de l'admin : accents retirés (« prevenir » trouve « Prévenir »)");
const app = fs.readFileSync(path.join(D, "app.js"), "utf8");
const outils = new Function("var ETAT={};" + extraire(app, "normaliser") + extraire(app, "optionDe") + extraire(app, "enRupture") + "; return { normaliser: normaliser, enRupture: enRupture };")();
const epuise = outils.normaliser({ id: "pr", nom: "Produit", prix: 9, stock: "rupture", options: [] }, 0);
assert.equal(outils.enRupture(epuise), true); assert.equal(outils.enRupture(epuise, "std"), true);
assert.equal(outils.enRupture(outils.normaliser({ id: "pr2", nom: "P", prix: 9, stock: { etat: "rupture" } }, 0)), true);
ok("produit épuisé sans variantes : affiché « Épuisé » et non commandable");
assert.equal(outils.enRupture(outils.normaliser({ id: "pa", nom: "A", prix: 9, stock: "disponible", options: [] }, 0)), false);
const variantes = outils.normaliser({ id: "pv", nom: "V", prix: 9, stock: "rupture", options: [{ id: "s", nom: "S", prix: 9, stock: "rupture" }, { id: "m", nom: "M", prix: 9, stock: "disponible" }] }, 0);
assert.equal(outils.enRupture(variantes), false); assert.equal(outils.enRupture(variantes, "s"), true);
ok("produit disponible, et produit à variantes dont une reste disponible : toujours commandables");
console.log(`\n${n}/4 vérifications V276 réussies`);
