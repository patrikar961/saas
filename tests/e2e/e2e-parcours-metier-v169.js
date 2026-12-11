"use strict";
/* V169 — parcours par métier (étape 1 : questions au client), sur la démo locale (téléphone simulé).
   Fleuriste : « pour offrir » + date proposés par défaut, pas d'allergies. Café : allergies seulement.
   Commande → réponses enregistrées → fiche de la gestion → page livreur (destinataire, sans le message de la carte).
   Le commerçant peut couper ou activer chaque question dans ses réglages. */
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
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const versCommande = async (Q) => {
      await p.goto(U + "index.html" + Q); await p.waitForTimeout(2200); await fermerAccueil(); await p.waitForTimeout(300);
      for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(150); }
      await p.evaluate(() => { location.hash = "#/commander"; }); await p.waitForTimeout(1100); await fermerAccueil();
      await p.evaluate(() => { const m = document.querySelector('[data-mode="livraison"]'); if (m) m.click(); }); await p.waitForTimeout(400);
    };
    const dernierMessage = () => p.evaluate(() => { const l = document.querySelectorAll("#messages .msg"); return l.length ? l[l.length - 1].textContent : ""; });
    const present = (sel) => p.evaluate(s => !!document.querySelector(s), sel);

    /* 1. Café : seules les allergies sont proposées par défaut */
    await versCommande("?mode=local&boutique=cafe-v169&secteur=cafe");
    assert.deepEqual([await present("#mAllergies"), await present("#mOffrir"), await present("#mDate"), await present("#mPerso")], [true, false, false, false]);
    ok("café : seule la question « allergies et précisions » est proposée par défaut");

    /* 2. Fleuriste : pour offrir + date ; champs du destinataire masqués tant que la case n'est pas cochée */
    const Q = "?mode=local&boutique=fleurs-v169&secteur=fleuriste";
    await versCommande(Q);
    assert.deepEqual([await present("#mOffrir"), await present("#mDate"), await present("#mAllergies")], [true, true, false]);
    assert.equal(await p.evaluate(() => document.getElementById("mOffrirChamps").hidden), true);
    ok("fleuriste : « c'est pour offrir » et « date souhaitée » proposés, pas d'allergies");
    await p.fill("#cNom", "Paul Client"); await p.fill("#cTel", "0612345678");
    for (const [s, v] of [["#cAdr", "3 rue des Lilas"], ["#cCp", "44000"], ["#cVille", "Nantes"]]) { if (await p.$(s + ":visible")) await p.fill(s, v); }
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); });
    await p.check("#mOffrir"); await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => document.getElementById("mOffrirChamps").hidden), false); ok("cocher « pour offrir » affiche destinataire, téléphone et message de la carte");
    /* destinataire obligatoire quand la case est cochée */
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(800);
    assert.equal(Object.keys((await lireCle("corner69.commandes.demo")) || {}).length, 0, "aucune commande sans destinataire");
    assert.equal(await dernierMessage(), "Indiquez le nom du destinataire.");
    ok("commande bloquée tant que le nom du destinataire manque");
    /* date passée refusée */
    await p.fill("#mDest", "Léa Martin"); await p.fill("#mDestTel", "0698765432"); await p.fill("#mMsg", "Joyeux anniversaire !");
    await p.evaluate(() => { const d = document.getElementById("mDate"); d.value = "2020-01-01"; });
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(800);
    assert.equal(Object.keys((await lireCle("corner69.commandes.demo")) || {}).length, 0, "aucune commande avec une date passée");
    assert.equal(await dernierMessage(), "Choisissez une date à partir d’aujourd’hui.");
    ok("date passée refusée");
    const demain = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
    await p.fill("#mDate", demain);
    /* le changement de mode redessine le formulaire : les réponses sont conservées */
    await p.evaluate(() => { const m = document.querySelector('[data-mode="livraison"]'); if (m) m.click(); }); await p.waitForTimeout(400);
    assert.equal(await p.inputValue("#mDest"), "Léa Martin"); ok("les réponses sont conservées quand le formulaire se redessine");
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1800);
    const cmds = (await lireCle("corner69.commandes.demo")) || {}; const ref = Object.keys(cmds)[0];
    assert.ok(ref, "commande créée — messages : " + await p.evaluate(() => [...document.querySelectorAll("#messages .msg")].map(m => m.textContent).join(" | ")));
    assert.deepEqual(cmds[ref].metier, { offrir: { destinataire: "Léa Martin", tel: "0698765432", message: "Joyeux anniversaire !" }, date: demain });
    ok("réponses enregistrées avec la commande (destinataire, téléphone, message, date)");

    /* 3. Gestion : fiche commande */
    await connexionDemo(p, U, Q);
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(800);
    const resume = await p.evaluate(() => document.querySelector(".c46-omid small").textContent);
    assert.ok(resume.includes("🎁") && resume.includes("📅 " + demain.slice(8, 10) + "/" + demain.slice(5, 7)), resume); ok("la carte de commande résume « pour offrir » et la date");
    await p.evaluate(() => document.querySelector('[data-c46="toggle-order-detail"]').click()); await p.waitForTimeout(500);
    const fiche = await p.evaluate(() => (document.querySelector(".c46-demandes") || {}).innerText || "");
    assert.ok(/Demandes du client/.test(fiche) && fiche.includes("Léa Martin") && fiche.includes("Joyeux anniversaire !") && /Date souhaitée/.test(fiche), fiche);
    ok("la fiche commande affiche les demandes du client");
    /* étapes jusqu'à préparée, puis affectation au livreur */
    for (let k = 0; k < 2; k++) { const qs = await p.$('[data-c46="quick-status"]'); if (qs) { await qs.click(); await p.waitForTimeout(900); } }
    await p.evaluate(() => document.querySelector('[data-tab="couriers"]').click()); await p.waitForTimeout(900);
    const sel = await p.$("select[data-assign]"); await sel.selectOption(await p.evaluate(s => [...s.options].map(o => o.value).filter(Boolean)[0], sel)); await p.waitForTimeout(1200);

    /* 4. Livreur : destinataire visible, message de la carte jamais affiché */
    await p.goto(U + "livreur.html" + Q); await p.waitForTimeout(1500);
    if (await p.$("#lMdp")) { await p.fill("#lMdp", "1234"); await p.evaluate(() => document.getElementById("lEntrer").click()); await p.waitForTimeout(1800); }
    const tournee = await p.evaluate(() => document.body.innerText);
    assert.ok(/À remettre à : Léa Martin/.test(tournee) && tournee.includes("0698765432"), "destinataire visible");
    assert.ok(/Souhaitée le/.test(tournee)); assert.ok(!tournee.includes("Joyeux anniversaire"), "le message de la carte reste privé");
    ok("le livreur voit à qui remettre la commande et la date, jamais le message de la carte");

    /* 5. Réglages : le commerçant coupe « pour offrir » et active la personnalisation */
    await connexionDemo(p, U, Q, "reglages");
    assert.equal(await p.isChecked("#c46-r-q-offrir"), true); assert.equal(await p.isChecked("#c46-r-q-perso"), false);
    assert.match(await p.evaluate(() => document.body.innerText), /Conseillées pour votre métier \(Fleuriste/); ok("réglages : questions conseillées pour le métier, cochées par défaut");
    await p.uncheck("#c46-r-q-offrir"); await p.check("#c46-r-q-perso"); await enregistrerReglages(p);
    assert.deepEqual((await lireCle("corner69.reglages.demo")).questions_client, { offrir: false, date: true, allergies: false, perso: true });
    await versCommande(Q);
    assert.deepEqual([await present("#mOffrir"), await present("#mDate"), await present("#mPerso")], [false, true, true]);
    ok("le choix du commerçant remplace les questions par défaut dans la vitrine");

    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
