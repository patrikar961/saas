/* Tests unitaires V27 — moteur de templates, sans navigateur ni serveur. */
"use strict";
const fs = require("fs");
const vm = require("vm");
const source = fs.readFileSync(require("path").resolve(__dirname, "../docs/storefront-templates.js"), "utf8");
const store = new Map();
const document = { documentElement: { setAttribute() {} } };
const sandbox = {
  window: {}, document,
  localStorage: {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); }
  },
  Date, Math, JSON, Object, Array, String, Number, RegExp, Error
};
vm.runInNewContext(source, sandbox, { filename: "storefront-templates.js" });
const api = sandbox.window.Corner69Templates;
function assert(condition, message) { if (!condition) throw new Error(message); }
assert(api.list.filter(function (t) { return !t.signature; }).length === 50, "Le registre doit contenir 50 modèles de base");
assert(api.list.filter(function (t) { return t.signature && !t.style; }).length === 10, "V192 → V202 : dix modèles Signature (un par activité)");
/* V279 : dix modèles Néon, un par activité (c69-61 à c69-70). */
assert(api.list.filter(function (t) { return t.style === "neon"; }).length === 10, "V279 : dix modèles Néon");
assert(Object.keys(api.architectures).every(function (a, i) { var t = api.get("c69-" + (61 + i)); return t && t.style === "neon" && t.architecture === a; }), "V279 : Néon c69-61..70 dans l'ordre des activités");
/* V306 : Lumière (c69-71..80) et Minuit (c69-81..90), un par activité. */
assert(Object.keys(api.architectures).every(function (a, i) { var l = api.get("c69-" + (71 + i)), m = api.get("c69-" + (81 + i)); return l && l.style === "lumiere" && l.architecture === a && m && m.style === "minuit" && m.architecture === a; }), "V306 : Lumière c69-71..80 et Minuit c69-81..90 dans le bon ordre");
/* V307 : Enseigne (c69-91..100) et Enseigne Noir (c69-101..110), un par activité ; ton clair/sombre des modèles à couleurs fixes. */
assert(Object.keys(api.architectures).every(function (a, i) { var b = api.get("c69-" + (91 + i)), p = api.get("c69-" + (101 + i)); return b && b.style === "enseigne" && b.architecture === a && b.ton === "clair" && p && p.style === "enseigne-noir" && p.architecture === a && p.ton === "sombre"; }), "V307 : Enseigne et Enseigne Noir dans le bon ordre");
assert(api.get("c69-61").ton === "sombre" && api.get("c69-81").ton === "sombre" && api.get("c69-71").ton === "clair" && !api.get("c69-06").ton, "V307 : ton des modèles");
assert(Object.keys(api.architectures).length === 10, "Dix architectures doivent être présentes");
assert(api.families.length === 5, "Cinq familles visuelles doivent être présentes");
const original = api.list[0].id;
const next = api.list[6].id;
assert(api.recordSelection(original, next) === true, "Le changement doit être historisé");
assert(api.history().length === 1, "L'historique doit contenir un changement");
assert(api.rollbackSelection(next) === original, "Le retour arrière doit restituer l'identifiant précédent");
assert(api.history().length === 0, "Le retour arrière doit consommer l'entrée correspondante");
assert(api.recordSelection(next, next) === false, "Une sélection identique ne doit pas créer d'entrée");
for (let i = 0; i < 25; i++) api.recordSelection("from-" + i, "to-" + i);
assert(api.history().length === 20, "L'historique doit être limité aux 20 dernières entrées");
assert(api.rollbackSelection("not-the-current") === null, "Un retour arrière incohérent doit être refusé");
const businessSnapshot = JSON.stringify({ products: [{ id: "p1", stock: 7 }], orders: [{ id: "o1" }] });
store.set("corner69.catalogue.demo", businessSnapshot);
api.apply("cafe", next);
assert(store.get("corner69.catalogue.demo") === businessSnapshot, "L'application d'un modèle ne doit pas toucher au catalogue ou aux commandes");
const custom = api.create({ name: "Test V27", architecture: "cafe", family: "minimal" });
assert(custom.status === "draft", "Un nouveau modèle personnalisé doit être un brouillon");
api.update(custom.id, { status: "published" });
assert(api.get(custom.id).status === "published", "La publication locale doit être persistée");
api.archive(custom.id);
assert(api.get(custom.id).status === "archived", "L'archivage doit conserver le modèle sans l'afficher dans la galerie");
console.log("PASS V27 — 50 modèles / 10 architectures / 5 styles");
console.log("PASS V27 — historique local, limite 20, retour arrière et rejet incohérent");
console.log("PASS V27 — création, publication et archivage de modèle personnalisé");
