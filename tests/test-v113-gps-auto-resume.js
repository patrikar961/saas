"use strict";
/* V113 — reprise AUTOMATIQUE du partage GPS sur la livraison suivante.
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
  const watchs = [], effaces = [], handlers = {}, doc = faux();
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
  const monter = (autorise) => api.monter(faux(), cmds, { suiviGpsAutorise: autorise, transmettrePosition() {}, arreterPartage() {} });
  const visible = (v) => { document.hidden = !v; (handlers.visibilitychange || []).forEach(fn => fn()); };
  return { api, watchs, effaces, monter, visible, document };
}
const parti = (m) => m.watchs.length - m.effaces.length; /* suivis actifs */
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

/* a. aucun accord donné : jamais de démarrage automatique (consentement explicite) */
let m = monde(); m.monter(true); m.monter(true);
assert.equal(m.watchs.length, 0); ok("sans accord du livreur, aucun partage ne démarre tout seul");

/* b. accord donné par le bouton */
m.api.basculerPosition(); assert.equal(m.watchs.length, 1); assert.equal(m.api.consentementActif(), true);
ok("le bouton active le partage et enregistre l'accord pour la session");

/* c. page masquée puis visible : pause puis reprise */
m.visible(false); assert.equal(parti(m), 0); assert.equal(m.api.consentementActif(), true);
m.visible(true); assert.equal(m.watchs.length, 2); assert.equal(parti(m), 1);
ok("page en arrière-plan : pause, puis reprise automatique au retour");

/* d. tournée vide (pause) puis nouvelle livraison */
m.api.desactiverSuiviGps({ garderConsentement: true }); assert.equal(parti(m), 0);
m.monter(true); assert.equal(m.watchs.length, 3); assert.equal(parti(m), 1);
ok("tournée vide puis nouvelle livraison : le partage reprend sans nouvelle action");

/* e. arrêt volontaire par le bouton */
m.api.basculerPosition(); assert.equal(m.api.consentementActif(), false);
m.monter(true); assert.equal(parti(m), 0);
ok("arrêt volontaire : plus de reprise automatique");

/* f. arrêt depuis le bandeau / déconnexion */
m = monde(); m.monter(true); m.api.basculerPosition(); m.api.desactiverSuiviGps();
m.monter(true); assert.equal(parti(m), 0); assert.equal(m.api.consentementActif(), false);
ok("arrêt par le bandeau ou la déconnexion : accord retiré");

/* g. le commerçant coupe le suivi */
m = monde(); m.monter(true); m.api.basculerPosition(); m.monter(false);
assert.equal(m.api.consentementActif(), false); m.monter(true); assert.equal(parti(m), 0);
ok("commerçant coupe le suivi : accord retiré, pas de reprise même s'il le réactive");

/* h. erreur de géolocalisation (refus) */
m = monde(); m.monter(true); m.api.basculerPosition(); m.watchs[0].ko({ code: 1 });
assert.equal(m.api.consentementActif(), false); m.monter(true); assert.equal(m.watchs.length, 1);
ok("localisation refusée : accord retiré, aucune relance en boucle");

/* i. sortie de session */
m = monde(); m.monter(true); m.api.basculerPosition(); m.api.detruire();
m.monter(true); assert.equal(m.api.consentementActif(), false); assert.equal(parti(m), 0);
ok("fin de session : accord retiré");

/* j. page masquée au moment de reprendre : pas de démarrage en arrière-plan */
m = monde(); m.monter(true); m.api.basculerPosition(); m.api.desactiverSuiviGps({ garderConsentement: true });
m.visible(false); m.monter(true); assert.equal(m.watchs.length, 1);
ok("jamais de démarrage du GPS pendant que la page est masquée");
console.log("\n" + n + "/" + n + " vérifications réussies");
