/* Tests V29 — personnalisation visuelle isolée par template. */
"use strict";
const fs = require("fs");
const vm = require("vm");
const source = fs.readFileSync(require("path").resolve(__dirname, "../docs/template-design.js"), "utf8");
const store = new Map();
const sandbox = {
  window: {},
  localStorage: {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); }
  },
  JSON, Object, Array, String, Number, RegExp, Error, isFinite
};
vm.runInNewContext(source, sandbox, { filename: "template-design.js" });
const api = sandbox.window.Corner69TemplateDesign;
function assert(condition, message) { if (!condition) throw new Error(message); }
assert(!!api, "L'API de personnalisation doit être exposée");
const commercial = JSON.stringify({ products:[{id:"p1",price:12,stock:4}], orders:[{id:"o1"}], customers:[{id:"c1"}] });
store.set("corner69.catalogue.demo", commercial);
store.set("corner69.commandes.demo", commercial);
const designA = api.normalize({ primary:"#123456", accent:"#abcdef", font:"serif", titleSize:99, buttonStyle:"pill" });
assert(designA.primary === "#123456" && designA.font === "serif", "Les valeurs valides doivent être conservées");
assert(designA.titleSize === 42, "Les tailles doivent être bornées");
assert(designA.secondary === api.defaults.secondary, "Les valeurs invalides ou absentes doivent revenir au défaut");
api.save("fashion-editorial", designA);
api.save("cafe-premium", { primary:"#654321" });
assert(api.load("fashion-editorial").primary === "#123456", "Le design doit persister pour le premier template");
assert(api.load("cafe-premium").primary === "#654321", "Le second template doit avoir ses propres réglages");
assert(api.key("fashion-editorial") !== api.key("cafe-premium"), "Les clés doivent être indépendantes");
assert(store.get("corner69.catalogue.demo") === commercial && store.get("corner69.commandes.demo") === commercial, "La personnalisation ne doit pas toucher les données commerciales");
api.reset("fashion-editorial");
assert(api.load("fashion-editorial").primary === api.defaults.primary, "La réinitialisation doit restaurer les valeurs visuelles par défaut");
assert(api.load("cafe-premium").primary === "#654321", "La réinitialisation d'un template ne doit pas affecter les autres");
assert(store.get("corner69.catalogue.demo") === commercial && store.get("corner69.commandes.demo") === commercial, "La réinitialisation ne doit pas toucher les données commerciales");
const originalSet = sandbox.localStorage.setItem;
sandbox.localStorage.setItem = function () { throw new Error("quota exceeded"); };
let saveFailed = false;
try { api.save("fashion-editorial", { primary:"#010203" }); } catch (e) { saveFailed = true; }
assert(saveFailed, "Une erreur de stockage doit être remontée, pas présentée comme un succès");
sandbox.localStorage.setItem = originalSet;
console.log("PASS V29 — erreur de stockage propagée sans faux succès");
console.log("PASS V29 — validation et bornage des réglages visuels");
console.log("PASS V29 — sauvegarde locale indépendante par template");
console.log("PASS V29 — réinitialisation isolée sans modification des données commerciales");
