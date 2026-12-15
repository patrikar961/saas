"use strict";
/* V217 : la mise à jour automatique ne recharge JAMAIS la page dans un onglet du navigateur ni en arrière-plan
   (sur iPhone, « Sur l'écran d'accueil » met la page en arrière-plan : un rechargement à ce moment bloquait l'installation).
   Elle recharge seulement l'application installée, visible, juste après sa réouverture. */
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "docs", "pwa.js"), "utf8");
function scenario({ installee, visible, recent }) {
  const ec = { sw: {}, doc: {}, win: {} }; let recharge = 0, bandeau = 0, majs = 0;
  const enreg = { update: async () => { majs++; }, waiting: null };
  const document = {
    visibilityState: visible ? "visible" : "hidden", documentElement: { setAttribute() {}, removeAttribute() {} },
    head: { appendChild() {} }, querySelector: () => null, querySelectorAll: () => [],
    getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, querySelector: () => ({ addEventListener() {} }) }),
    body: { appendChild() { bandeau++; } }, addEventListener: (t, f) => (ec.doc[t] = f), dispatchEvent() {}
  };
  const navigator = { userAgent: "Mozilla/5.0 (iPhone)", platform: "iPhone", maxTouchPoints: 5, webdriver: false, standalone: installee,
    serviceWorker: { controller: {}, addEventListener: (t, f) => (ec.sw[t] = f), register: async () => enreg } };
  const window = { matchMedia: () => ({ matches: installee }), navigator, addEventListener: (t, f) => (ec.win[t] = f) };
  const location = { protocol: "https:", search: "?boutique=gazier", pathname: "/gestion.html", origin: "https://shoptavitrine.com", reload: () => { recharge++; } };
  const now = Date.now; let t = 1e12; Date.now = () => t;
  new Function("window", "document", "navigator", "location", "localStorage", "URLSearchParams", "CustomEvent", src)(
    window, document, navigator, location, { getItem: () => null, setItem() {} }, URLSearchParams, function () {});
  return (async () => {
    await ec.win.load(); await new Promise((r) => setImmediate(r));
    if (!recent) t += 60000;
    if (recent && ec.doc.visibilitychange) ec.doc.visibilitychange();
    ec.sw.controllerchange();
    const avantRetour = recharge;
    // L'utilisateur quitte puis revient sur l'application.
    document.visibilityState = "hidden"; ec.doc.visibilitychange && ec.doc.visibilitychange();
    document.visibilityState = "visible"; ec.doc.visibilitychange && ec.doc.visibilitychange();
    Date.now = now;
    return { recharge: avantRetour, apresRetour: recharge, bandeau, majs };
  })();
}
(async () => {
  let r = await scenario({ installee: false, visible: false, recent: true });
  assert.equal(r.recharge, 0); assert.equal(r.apresRetour, 0); assert.equal(r.bandeau, 0);
  console.log("OK — onglet Safari en arrière-plan (ex. « Sur l'écran d'accueil ») : aucun rechargement, aucun bandeau");
  r = await scenario({ installee: false, visible: true, recent: true });
  assert.equal(r.recharge, 0); assert.equal(r.apresRetour, 0); assert.equal(r.bandeau, 0);
  console.log("OK — onglet Safari : jamais de rechargement (la page suivante est déjà à jour)");
  r = await scenario({ installee: true, visible: false, recent: true });
  assert.equal(r.recharge, 0); assert.equal(r.apresRetour, 1); assert.equal(r.bandeau, 0);
  console.log("OK — application installée en arrière-plan : pas de rechargement, mise à jour au retour");
  r = await scenario({ installee: true, visible: true, recent: true });
  assert.equal(r.recharge, 1); assert.equal(r.bandeau, 0);
  console.log("OK — application installée rouverte : passe à la nouvelle version tout de suite");
  r = await scenario({ installee: true, visible: true, recent: false });
  assert.equal(r.recharge, 0); assert.equal(r.apresRetour, 1); assert.equal(r.bandeau, 0);
  console.log("OK — application en cours d'utilisation : rien n'est effacé, mise à jour automatique au prochain retour, sans bandeau");
  console.log("\nTOTAL 5 contrôles OK");
})().catch((e) => { console.error("ECHEC", e.message); process.exit(1); });
