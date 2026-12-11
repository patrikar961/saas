"use strict";
/* Test NAVIGATEUR V114 (Playwright). Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-settings-v114.js
   Couvre les défauts corrigés en V114 : filtre « Commandes », aides parasites, page Infos
   (« [object Object] », horaires), seuil de livraison offerte, fenêtre d'accueil avec clé « vu » ancienne,
   identifiant Telegram invalide refusé, Array.prototype non pollué. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium, devices; try { ({ chromium, devices } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible (définir NODE_PATH)."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const { connexionDemo, enregistrerReglages } = require("./demo-console.js");
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/", Q = "?mode=local&boutique=e2e114";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"] }), p = await ctx.newPage(), erreurs = [];
    p.on("pageerror", e => erreurs.push(e.message));
    /* Démo : Réglages = onglet Réglages de la console du produit (audit de synchronisation). */
    await connexionDemo(p, U, Q, "reglages");
    /* 1. les rubriques qui concernent les commandes sont présentes (la console range par rubriques, sans filtre) */
    const rub = await p.evaluate(() => [...document.querySelectorAll("details > summary")].map(x => x.textContent));
    assert.ok(rub.some(x => /Livraison/.test(x)) && rub.some(x => /Modes de service/.test(x)) && rub.some(x => /Canaux proposés/.test(x)), rub.join("|"));
    ok("les rubriques des commandes sont présentes (Livraison, Modes de service, Canaux proposés au client)");
    /* 2. aides parasites */
    const parasite = await p.evaluate(() => [...document.querySelectorAll(".c46-muted, .r-aide")].filter(e => /^(whatsapp|telegram)$/i.test(e.textContent.trim())).length);
    assert.equal(parasite, 0); ok("aucune aide parasite « whatsapp » / « telegram » sous les champs");
    /* 3. Telegram invalide refusé */
    await p.evaluate(() => { const m = document.getElementById("c46-tg-mode"); m.value = "shared"; m.dispatchEvent(new Event("change", { bubbles: true })); document.getElementById("c46-tg-chat").value = "abc123"; });
    await p.click('[data-c46="tg-save"]'); await p.waitForTimeout(500);
    const msg = await p.evaluate(() => document.getElementById("c46-toast").textContent);
    assert.match(msg, /identifiant de chat est un nombre/); ok("un identifiant Telegram invalide est refusé avec un message (plus de nettoyage silencieux)");
    const dis = await p.evaluate(() => document.querySelector('[data-c46="tg-save"]').disabled); assert.equal(dis, false); ok("le bouton Enregistrer reste utilisable après le refus");
    /* 4. enregistrement : baseline, seuil, accueil toujours */
    await p.evaluate(() => { const set = (s, v) => { const e = document.querySelector(s); if (e) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } };
      set("#c46-tg-chat", ""); set("#c46-r-baseline", "Mar–Sam 9h–18h"); set("#c46-r-seuil", "60");
      const a = document.querySelector("#c46-r-a-actif"); if (a && !a.checked) a.click(); set("#c46-r-a-freq", "always"); });
    await enregistrerReglages(p);
    await p.evaluate(() => { const r = JSON.parse(localStorage.getItem("corner69.reglages.demo")); r.accueil = Object.assign({}, r.accueil, { delai: 0 }); localStorage.setItem("corner69.reglages.demo", JSON.stringify(r)); });
    /* 5. boutique : clé « vu » périmée + fréquence always => la fenêtre s'affiche */
    await p.evaluate(() => localStorage.setItem("corner69.e2e114.corner69.accueil.v3.vu", "true"));
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1800);
    const cles = await p.evaluate(() => Object.keys(localStorage).filter(k => /accueil/.test(k)));
    await p.evaluate(() => { Object.keys(localStorage).filter(k => /accueil\.v3\.vu/.test(k)).forEach(k => localStorage.setItem(k, "true")); });
    await p.reload(); await p.waitForTimeout(2200);
    const fen = await p.evaluate(() => !!document.getElementById("accueilInvite"));
    assert.equal(fen, true, "fenêtre attendue avec fréquence always malgré clé vu (clés : " + cles + ")"); ok("fenêtre d'accueil visible en fréquence « toujours » malgré une ancienne clé « vu »");
    /* 6. seuil hero */
    const hero = await p.evaluate(() => document.querySelector(".heros .preuves li:nth-child(3) span").textContent);
    assert.match(hero, /60 €/); ok("la vitrine affiche le seuil enregistré (« " + hero + " »)");
    /* 7. infos */
    await p.evaluate(() => { location.hash = "#infos"; }); await p.waitForTimeout(500);
    const infos = await p.evaluate(() => document.body.innerText);
    assert.ok(!/\[object Object\]/.test(infos)); ok("la page Infos n'affiche plus « [object Object] »");
    assert.match(infos, /Mar–Sam 9h–18h/); ok("la page Infos affiche la ligne d'horaires enregistrée");
    /* 8. prototype */
    assert.equal(await p.evaluate(() => typeof Array.prototype.concatAvis), "undefined"); ok("Array.prototype n'est plus modifié");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
