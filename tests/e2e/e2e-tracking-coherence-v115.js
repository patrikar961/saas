"use strict";
/* Test NAVIGATEUR V115 : cohérence du suivi de commande (espèces, retrait/meet-up) et de l'accueil.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-tracking-coherence-v115.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function ouvrir(slug) { const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort()); const p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message)); return p; }
  /* Démo : Réglages = onglet Réglages de la console du produit (audit de synchronisation). */
  const { connexionDemo, enregistrerReglages } = require("./demo-console.js");
  async function regler(p, Q, modes) {
    await connexionDemo(p, U, Q, "reglages");
    const ids = { mMeetup: "c46-r-m-meetup", mLivraison: "c46-r-m-livraison", mEnvoi: "c46-r-m-envoi" };
    await p.evaluate(([m, ids]) => { for (const [id, v] of Object.entries(m)) document.getElementById(ids[id]).checked = v; }, [modes, ids]);
    await enregistrerReglages(p);
  }
  async function commander(p, Q) {
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1200);
    for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(120); }
    await p.goto(U + "index.html" + Q + "&v=2#/commander"); await p.waitForTimeout(1500);
    await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678");
    for (const [id, v] of [["#cAdr", "1 rue du Port"], ["#cCp", "56100"], ["#cVille", "Lorient"]]) if (await p.$(id)) await p.fill(id, v);
    await p.evaluate(() => { const c = document.querySelector("#blocContact [data-contact]"); if (c) c.click(); });
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1200);
    await p.goto(U + "index.html" + Q + "&v=3#/suivi"); await p.waitForTimeout(1500);
    return p.evaluate(() => document.querySelector('.vue[data-vue="suivi"]').innerText);
  }
  try {
    /* 1. livraison + espèces */
    let p = await ouvrir(), Q = "?mode=local&boutique=t115a";
    await regler(p, Q, { mMeetup: false, mLivraison: true, mEnvoi: false });
    let t = await commander(p, Q);
    assert.ok(!/en attente de vérification/i.test(t), "texte d'attente : " + t.slice(0, 300)); ok("espèces : plus de « paiement en attente de vérification » à la première étape");
    assert.match(t, /À régler en espèces à la remise/); ok("espèces : le badge dit « À régler en espèces à la remise »");
    assert.ok(!/Paiement attendu/.test(t)); ok("espèces : plus de « Paiement attendu »");
    assert.match(t, /Vous réglerez en espèces à la remise/); ok("espèces : la première étape explique le règlement à la remise");
    assert.match(t, /En route vers vous/); ok("livraison : l'étape « En route vers vous » reste présente");
    await p.context().close();
    /* 2. meet-up + espèces */
    p = await ouvrir(); Q = "?mode=local&boutique=t115b";
    await regler(p, Q, { mMeetup: true, mLivraison: false, mEnvoi: false });
    t = await commander(p, Q);
    assert.ok(!/En route vers vous|livreur arrive/i.test(t), t.slice(0, 400)); ok("retrait : plus de livreur « en route »");
    assert.match(t, /Prête pour le retrait/); assert.match(t, /Remise effectuée/); ok("retrait : étapes « Prête pour le retrait » et « Remise effectuée »");
    assert.ok(!/Adresse : Retrait sur place/.test(t)); ok("retrait : plus de « Adresse : Retrait sur place »");
    /* 3. accueil cohérent avec les modes */
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1500);
    const hero = await p.evaluate(() => document.querySelector(".heros .preuves").innerText);
    assert.ok(!/48 h/.test(hero) && /Retrait/.test(hero), hero); ok("accueil : sans envoi de colis, plus de « 48 h Expédition » (" + hero.replace(/\n+/g, " ") + ")");
    await p.context().close();
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
