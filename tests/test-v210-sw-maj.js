"use strict";
/* V210 : le service worker revalide les pages auprès du serveur et accepte l'ordre « activer » ; pwa.js vérifie les mises à jour. */
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "docs", "sw.js"), "utf8");
const ecouteurs = {}, appels = [];
let skip = 0;
const self = { addEventListener: (t, f) => (ecouteurs[t] = f), skipWaiting: () => { skip++; }, location: { origin: "https://shoptavitrine.com" }, clients: { claim() {} }, registration: {} };
const caches = { open: async () => ({ put() {} }), match: async () => null, keys: async () => [] };
let redirige = false;
const fetch = async (r, init) => { appels.push({ r: typeof r === "string" ? r : "REQ", init }); return { ok: true, redirected: typeof r === "string" && redirige, clone() { return this; } }; };
new Function("self", "caches", "fetch", "Response", src)(self, caches, fetch, function () {});
(async () => {
  ecouteurs.message({ data: "activer" }); assert.equal(skip, 1); console.log("OK — « activer » fait passer la nouvelle version tout de suite");
  ecouteurs.message({ data: "autre" }); assert.equal(skip, 1); console.log("OK — un autre message est ignoré");
  let rep; const ev = (u) => ({ request: { method: "GET", url: u, mode: "navigate" }, respondWith: (p) => (rep = p) });
  await ecouteurs.fetch(ev("https://shoptavitrine.com/gestion.html")); await rep;
  assert.equal(appels[0].r, "https://shoptavitrine.com/gestion.html"); assert.equal(appels[0].init.cache, "no-cache");
  console.log("OK — une page est toujours revalidée auprès du serveur (cache: no-cache)");
  appels.length = 0; redirige = true; await ecouteurs.fetch(ev("https://shoptavitrine.com/")); await rep;
  assert.equal(appels.length, 2); assert.equal(appels[1].r, "REQ"); console.log("OK — réponse redirigée : on repasse par la requête d'origine (Safari)");
  const pwa = fs.readFileSync(path.join(__dirname, "..", "docs", "pwa.js"), "utf8");
  assert.ok(/updateViaCache: "none"/.test(pwa) && /visibilitychange/.test(pwa) && /controllerchange/.test(pwa) && /Nouvelle version disponible/.test(pwa));
  console.log("OK — pwa.js : sw.js relu sur le réseau, vérification au retour sur l'application, bandeau « Actualiser »");
  console.log("\nTOTAL 5 contrôles OK");
})().catch((e) => { console.error("ECHEC", e.message); process.exit(1); });
