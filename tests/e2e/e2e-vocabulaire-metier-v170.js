"use strict";
/* V170 — parcours par métier, étape 2 : vocabulaire des étapes selon le métier (démo locale, téléphone simulé).
   Restaurant : « Accepter la commande », « En préparation », « Marquer prête » / « Prête », message Prévenir adapté,
   suivi client « En préparation ». Fleuriste : « En confection ». Le choix du commerçant (Standard) l'emporte. */
const assert = require("assert");
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const { connexionDemo, enregistrerReglages } = require("./demo-console");
const DOCS = path.join(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"] });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const p = await ctx.newPage(); const erreurs = [];
    p.on("pageerror", e => erreurs.push(p.url().split("/").pop().split("?")[0] + " : " + e.message)); p.on("dialog", d => d.accept());
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const commander = async (Q) => {
      await p.goto(U + "index.html" + Q); await p.waitForTimeout(2200); await fermerAccueil(); await p.waitForTimeout(300);
      for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(150); }
      await p.evaluate(() => { location.hash = "#/commander"; }); await p.waitForTimeout(1100); await fermerAccueil();
      await p.evaluate(() => { const m = document.querySelector('[data-mode="livraison"]'); if (m) m.click(); }); await p.waitForTimeout(400);
      await p.fill("#cNom", "Ami Test"); await p.fill("#cTel", "0612345678");
      for (const [s, v] of [["#cAdr", "1 rue du Port"], ["#cCp", "44000"], ["#cVille", "Nantes"]]) { if (await p.$(s + ":visible")) await p.fill(s, v); }
      await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); });
      await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1800);
      const ref = Object.keys((await lireCle("corner69.commandes.demo")) || {})[0]; assert.ok(ref, "commande créée"); return ref;
    };
    const bouton = () => p.evaluate(() => (document.querySelector('[data-c46="quick-status"]') || {}).textContent || "");
    const pastille = () => p.evaluate(() => document.querySelector(".c46-otop span[style]").textContent);

    /* 1. Restaurant */
    const QR = "?mode=local&boutique=resto-v170&secteur=restaurant";
    const ref = await commander(QR);
    await connexionDemo(p, U, QR);
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(800);
    assert.equal(await bouton(), "Accepter la commande"); ok("restaurant : le premier bouton est « Accepter la commande »");
    await p.click('[data-c46="quick-status"]'); await p.waitForTimeout(1000);
    assert.equal(await pastille(), "En préparation"); ok("restaurant : l'étape confirmée s'appelle « En préparation »");
    const lien = await p.getAttribute(".c46-prevenir-go", "href");
    assert.ok(decodeURIComponent(lien).includes("est acceptée, nous la préparons"), decodeURIComponent(lien)); ok("le message « Prévenir » dit « acceptée, nous la préparons »");
    assert.equal(await bouton(), "Marquer prête"); ok("restaurant en livraison : bouton suivant « Marquer prête »");
    await p.click('[data-c46="quick-status"]'); await p.waitForTimeout(1000);
    assert.equal(await pastille(), "Prête"); ok("étape suivante : « Prête »");
    if (!(await p.$(".c46-frise"))) { await p.evaluate(() => document.querySelector('[data-c46="toggle-order-detail"]').click()); await p.waitForTimeout(400); }
    const frise = await p.evaluate(() => [...document.querySelectorAll(".c46-frise li span")].map(x => x.textContent));
    assert.deepEqual(frise, ["Nouvelle", "En préparation", "Prête", "En livraison", "Livrée"]); ok("la frise de la fiche suit le vocabulaire (Nouvelle → En préparation → Prête → En livraison → Livrée)");
    /* suivi client */
    await p.goto(U + "index.html" + QR + "#/suivi"); await p.waitForTimeout(2200); await fermerAccueil();
    const titres = await p.evaluate(() => [...document.querySelectorAll(".etape__titre")].map(x => x.textContent));
    assert.equal(titres[1], "En préparation"); ok("suivi client : l'étape 2 s'appelle « En préparation »");

    /* 2. Le commerçant choisit « Standard » */
    await connexionDemo(p, U, QR, "reglages");
    assert.equal(await p.inputValue("#c46-r-vocab"), "auto");
    assert.match(await p.evaluate(() => document.querySelector("#c46-r-vocab option").textContent), /Selon mon métier \(cuisine/); ok("réglages : « Selon mon métier (cuisine…) » par défaut");
    await p.selectOption("#c46-r-vocab", "standard"); await enregistrerReglages(p);
    assert.equal((await lireCle("corner69.reglages.demo")).vocabulaire, "standard");
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(800);
    assert.equal(await pastille(), "Préparée"); ok("vocabulaire « Standard » choisi : retour à « Préparée »");
    await p.goto(U + "index.html" + QR + "#/suivi"); await p.waitForTimeout(2200); await fermerAccueil();
    assert.equal((await p.evaluate(() => [...document.querySelectorAll(".etape__titre")].map(x => x.textContent)))[1], "Commande en préparation"); ok("suivi client standard : « Commande en préparation »");

    /* 3. Fleuriste */
    const QF = "?mode=local&boutique=fleurs-v170&secteur=fleuriste";
    await commander(QF);
    await connexionDemo(p, U, QF);
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(800);
    await p.click('[data-c46="quick-status"]'); await p.waitForTimeout(1000);
    assert.equal(await pastille(), "En confection"); assert.ok(decodeURIComponent(await p.getAttribute(".c46-prevenir-go", "href")).includes("nous la confectionnons"));
    ok("fleuriste : « En confection » et message « nous la confectionnons »");

    /* 4. Métier standard : rien ne change */
    const QM = "?mode=local&boutique=mode-v170&secteur=mode";
    await commander(QM);
    await connexionDemo(p, U, QM);
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(800);
    assert.equal(await bouton(), "Confirmer"); await p.click('[data-c46="quick-status"]'); await p.waitForTimeout(1000);
    assert.equal(await pastille(), "Confirmée"); ok("mode & accessoires : vocabulaire standard inchangé (Confirmer → Confirmée)");

    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
