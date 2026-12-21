"use strict";
/* V275 — page du livreur en arrière-plan : le GPS local s'arrête (limite du téléphone) mais la dernière position
   n'est PAS effacée côté serveur ; « Masquer ma position » l'efface toujours. Le client garde 10 min au plus.
   Exécute le vrai docs/livreur-map.js dans un bac à sable (faux navigateur, faux GPS). */
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), assert = require("node:assert/strict");
const src = fs.readFileSync(path.resolve(__dirname, "..", "docs/livreur-map.js"), "utf8");

function faux() {
  const f = new Proxy(function () {}, {
    get(t, k) { if (k === Symbol.toPrimitive) return () => ""; if (k === "then") return undefined;
      if (k === "querySelector" || k === "createElement" || k === "appendChild") return () => f;
      if (k === "classList") return { add() {}, remove() {}, toggle() {} };
      if (k === "style" || k === "dataset") return {}; return t[k] !== undefined ? t[k] : f; },
    set() { return true; }, apply() { return f; }
  });
  return f;
}
function monde() {
  const watchs = [], effaces = [], handlers = {}, doc = faux(); const purges = [];
  const document = new Proxy({}, { get(t, k) {
    if (k === "hidden") return t.hidden === true;
    if (k === "addEventListener") return (n, fn) => { (handlers[n] = handlers[n] || []).push(fn); };
    return doc[k]; }, set(t, k, v) { t[k] = v; return true; } });
  const navigator = { geolocation: {
    watchPosition(ok, ko) { watchs.push({ ok, ko }); return watchs.length; },
    clearWatch(id) { effaces.push(id); } } };
  const window = {}; 
  const ctx = vm.createContext({ window, document, navigator, console, setTimeout: () => 0, clearTimeout() {}, Promise, Date, Math, Object, Array, String, Number, JSON, isFinite });
  window.window = window; window.document = document; window.navigator = navigator;
  vm.runInContext(src, ctx);
  const api = window.Corner69LivreurMap;
  const cmds = [{ ref: "A1", adresse: "1 rue X", etape: 3 }];
  const monter = (autorise) => api.monter(faux(), cmds, { suiviGpsAutorise: autorise, transmettrePosition() {}, arreterPartage() { purges.push(1); } });
  const visible = (v) => { document.hidden = !v; (handlers.visibilitychange || []).forEach(fn => fn()); };
  return { api, watchs, effaces, monter, visible, document, purges };
}
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const m = monde(); m.monter(true); m.api.basculerPosition(); assert.equal(m.watchs.length, 1);
m.visible(false);
assert.equal(m.effaces.length, 1); assert.equal(m.purges.length, 0); assert.equal(m.api.suiviActif(), false);
ok("page quittée : GPS local arrêté, dernière position GARDÉE pour le client (aucun effacement serveur)");
m.visible(true); assert.equal(m.watchs.length, 2); ok("retour sur la page : le partage reprend tout seul");
m.api.basculerPosition(); assert.equal(m.purges.length, 1); ok("« Masquer ma position » : effacement immédiat côté serveur");
const fs2 = require("node:fs"), sql = fs2.readFileSync(path.resolve(__dirname, "..", "supabase/migrations/20261221_corner69_v275_gps_derniere_position.sql"), "utf8");
assert.ok(sql.includes("interval '600 seconds'") && !sql.includes("interval '120 seconds'")); assert.ok(sql.includes("'age_s'")); assert.ok(sql.includes("where maj_le < now() - interval '10 minutes'"));
assert.ok(sql.includes("v_saved_hash is distinct from p_tracking_hash") && sql.includes("tenant_setting_gps_enabled") && sql.includes("'order_closed'"));
ok("serveur : dernière position rendue 10 min au plus, avec son âge ; jeton, OFF commerçant et commande terminée toujours respectés");
const app = fs2.readFileSync(path.resolve(__dirname, "..", "docs/app.js"), "utf8");
assert.ok(app.includes("Dernière position connue à ") && app.includes("il y a \" + ageMin + \" min"));
ok("client : « Dernière position connue à HH:MM (il y a N min) », repère atténué");
console.log(`\n${n}/5 vérifications V275 réussies`);
