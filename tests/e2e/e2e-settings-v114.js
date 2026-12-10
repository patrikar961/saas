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
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/", Q = "?mode=local&boutique=e2e114";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"] }), p = await ctx.newPage(), erreurs = [];
    p.on("pageerror", e => erreurs.push(e.message));
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(700);
    await p.fill("input[type=password]", "corner69"); await p.click("text=Entrer"); await p.waitForTimeout(900);
    /* 1. filtre Commandes non vide */
    await p.evaluate(() => document.querySelector('[data-r-filter="commandes"]').click()); await p.waitForTimeout(200);
    const cmd = await p.evaluate(() => ({ txt: document.querySelector("#rFilterCount").textContent, vis: [...document.querySelectorAll("[data-r-group]")].filter(e => !e.hidden && e.offsetParent).length }));
    assert.ok(cmd.vis >= 1 && !/^\s*0\b/.test(cmd.txt), "filtre Commandes : " + JSON.stringify(cmd)); ok("le filtre « Commandes » affiche au moins une rubrique (" + cmd.txt.trim() + ")");
    await p.evaluate(() => document.querySelector('[data-r-filter="all"]').click());
    /* 2. aides parasites */
    const parasite = await p.evaluate(() => [...document.querySelectorAll(".r-aide")].filter(e => /^(whatsapp|telegram)$/i.test(e.textContent.trim())).length);
    assert.equal(parasite, 0); ok("aucune aide parasite « whatsapp » / « telegram » sous les champs");
    /* 3. Telegram invalide refusé */
    await p.evaluate(() => { const i = document.querySelector("#rTelegramChatId"); i.value = "abc123"; });
    await p.evaluate(() => document.querySelector("#rEnregistrer").click()); await p.waitForTimeout(300);
    const msg = await p.evaluate(() => document.body.innerText);
    assert.match(msg, /Identifiant Telegram invalide/); ok("un identifiant Telegram invalide est refusé avec un message (plus de nettoyage silencieux)");
    const dis = await p.evaluate(() => document.querySelector("#rEnregistrer").disabled); assert.equal(dis, false); ok("le bouton Enregistrer reste utilisable après le refus");
    /* 4. enregistrement : baseline, seuil, accueil toujours */
    await p.evaluate(() => { const set = (s, v) => { const e = document.querySelector(s); if (e) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } };
      set("#rTelegramChatId", ""); set("#rBaseline", "Mar–Sam 9h–18h"); set("#rSeuil", "60");
      const a = document.querySelector("#aActif"); if (a && !a.checked) a.click(); set("#aDelai", "0"); set("#aFrequence", "always"); });
    await p.evaluate(() => document.querySelector("#rEnregistrer").click()); await p.waitForTimeout(1000);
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
