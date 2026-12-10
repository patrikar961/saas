"use strict";
/* Test NAVIGATEUR V115 (Playwright) : parcours de commande, choix du canal de suivi / recontact.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-checkout-channel-v115.js */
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
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  const erreurs = [];
  async function page(slug) { const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort()); const p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message)); return p; }
  async function versCommande(p, Q) {
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1200);
    for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(150); }
    await p.goto(U + "index.html" + Q + "&v=2#/commander"); await p.waitForTimeout(1500);
  }
  const boutons = (p) => p.evaluate(() => [...document.querySelectorAll("#blocContact [data-contact]")].map(e => e.dataset.contact));
  try {
    /* 1. boutique neuve, AUCUNE coordonnée commerçant renseignée : le choix est proposé */
    let p = await page(), Q = "?mode=local&boutique=c115a";
    await versCommande(p, Q);
    assert.deepEqual(await boutons(p), ["whatsapp", "phone", "telegram", "sms"]); ok("sans coordonnées commerçant, le client peut choisir WhatsApp, appel, Telegram ou SMS");
    /* 2. sans choix : refus avec message */
    await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678");
    const adr = await p.$("#cAdr"); if (adr) { await p.fill("#cAdr", "1 rue du Port"); }
    const cp = await p.$("#cCp"); if (cp) await p.fill("#cCp", "56100"); const vi = await p.$("#cVille"); if (vi) await p.fill("#cVille", "Lorient");
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(400);
    const msgs = await p.evaluate(() => document.querySelector("#messages").innerText); assert.match(msgs, /Choisissez comment vous souhaitez être recontacté/, "messages : " + msgs); ok("sans choix de canal, la commande est refusée avec un message clair");
    /* 3. avec choix : commande passée, canal mémorisé */
    await p.evaluate(() => document.querySelector('#blocContact [data-contact="whatsapp"]').click()); await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => document.querySelector('#blocContact [data-contact="whatsapp"]').getAttribute("aria-pressed")), "true"); ok("le canal cliqué est marqué comme choisi");
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1200);
    const vue = await p.evaluate(() => document.querySelector(".vue.actif").dataset.vue);
    assert.notEqual(vue, "commander"); ok("avec un canal choisi, la commande part (vue : " + vue + ")");
    /* le stockage de la démo est cloisonné par boutique : on lit par les noms logiques */
    const cmd = await p.evaluate(() => ["corner69.commandes.demo", "corner69.profil.v1"].map(k => localStorage.getItem(k)).join("\n"));
    assert.match(cmd, /"contact(_canal)?":\s*"whatsapp"/, cmd.slice(0, 300)); ok("le canal choisi est enregistré avec la commande et le profil");
    await p.context().close();
    /* 4. le commerçant ne propose que WhatsApp et l'appel */
    p = await page(); Q = "?mode=local&boutique=c115b";
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(700); await p.fill("input[type=password]", "corner69"); await p.click("text=Entrer"); await p.waitForTimeout(900);
    await p.evaluate(() => { ["telegram", "sms"].forEach(k => { const e = document.getElementById("rCanalClient_" + k); e.checked = false; e.dispatchEvent(new Event("change", { bubbles: true })); }); document.getElementById("rEnregistrer").click(); });
    await p.waitForTimeout(900);
    await versCommande(p, Q);
    assert.deepEqual(await boutons(p), ["whatsapp", "phone"]); ok("les canaux décochés dans Réglages disparaissent de la commande");
    await p.context().close();
    /* 5. tout décoché : message explicite, commande possible sans canal */
    p = await page(); Q = "?mode=local&boutique=c115c";
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(700); await p.fill("input[type=password]", "corner69"); await p.click("text=Entrer"); await p.waitForTimeout(900);
    await p.evaluate(() => { ["telegram", "sms", "whatsapp", "phone"].forEach(k => { document.getElementById("rCanalClient_" + k).checked = false; }); document.getElementById("rEnregistrer").click(); });
    await p.waitForTimeout(900); await versCommande(p, Q);
    assert.deepEqual(await boutons(p), []); assert.match(await p.evaluate(() => document.getElementById("blocContact").innerText), /n’a activé aucun canal/); ok("aucun canal activé : message explicite, pas de blocage");
    await p.context().close();
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
