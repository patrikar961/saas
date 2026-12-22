"use strict";
/* Test NAVIGATEUR V283 : bloc « Icône » d'une catégorie (gestion, démo locale = même code qu'en ligne).
   Aperçu en grand, bouton « Déposer mon image » mis en avant, emojis en second choix, emoji choisi repérable. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const { connexionDemo } = require("./demo-console.js");
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await connexionDemo(p, U, "?mode=local&boutique=ic283");
    await p.evaluate(() => { const t = document.querySelector('[data-tab="categories"]'); if (t) t.click(); else { document.querySelector('[data-c46="plus"]').click(); document.querySelector('#c46-plus [data-tab="categories"]').click(); } });
    await p.waitForSelector(".c46-icone-bloc", { timeout: 6000 });
    const v = await p.evaluate(() => { const vis = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== "hidden"; };
      return { apercu: vis("#c46-icone-apercu"), depot: vis(".c46-icone-depot"), champ: vis("#c46-cemoji"), ancien: vis("#c46-category-icon-preview"), ou: document.querySelector(".c46-icone-ou").textContent,
        txt: document.querySelector(".c46-icone-depot").textContent, ordre: !!(document.querySelector(".c46-icone-depot").compareDocumentPosition(document.querySelector(".c46-emojis")) & 4) }; });
    assert.equal(v.apercu, true); assert.equal(v.depot, true); assert.match(v.txt, /Déposer mon image/); assert.equal(v.ordre, true);
    ok("aperçu en grand + « 📷 Déposer mon image » au-dessus des emojis");
    /* V294 : le champ pour taper son propre emoji doit rester visible (il avait été caché par erreur en V283). */
    assert.equal(v.champ, true); assert.equal(v.ancien, false); assert.match(v.ou, /ou choisissez un emoji/);
    assert.ok(await p.evaluate(() => !!(document.querySelector(".c46-emojis").compareDocumentPosition(document.getElementById("c46-cemoji")) & 4)));
    ok("séparateur « ou choisissez un emoji », grille, puis champ visible pour taper son propre emoji");
    await p.click('[data-c46-emoji="👟"]'); await p.waitForTimeout(150);
    const e = await p.evaluate(() => ({ apercu: document.getElementById("c46-icone-apercu").textContent, champ: document.getElementById("c46-cemoji").value, presse: [...document.querySelectorAll("[data-c46-emoji][aria-pressed=true]")].map(x => x.textContent) }));
    assert.equal(e.apercu, "👟"); assert.equal(e.champ, "👟"); assert.deepEqual(e.presse, ["👟"]); ok("un emoji choisi s'affiche en grand et reste repérable (un seul à la fois)");
    /* V294 : emoji tapé au clavier (pas dans la grille). */
    await p.fill("#c46-cemoji", "🧽"); await p.waitForTimeout(150);
    const t = await p.evaluate(() => ({ apercu: document.getElementById("c46-icone-apercu").textContent, presse: [...document.querySelectorAll("[data-c46-emoji][aria-pressed=true]")].length }));
    assert.equal(t.apercu, "🧽"); assert.equal(t.presse, 0); ok("emoji tapé (🧽) : il s'affiche en grand, plus aucun emoji de la grille sélectionné");
    await p.fill("#c46-cname", "Mousse"); await p.click('#c46-category button[type="submit"]'); await p.waitForTimeout(900);
    const cats = await p.evaluate(() => (JSON.parse(localStorage.getItem("corner69.categories.perso") || "[]") || []).find(x => x && /Mousse/.test(JSON.stringify(x))) || null);
    assert.ok(cats && (cats.emoji === "🧽" || (cats.contenu && cats.contenu.emoji === "🧽")), "catégorie enregistrée : " + JSON.stringify(cats)); ok("catégorie « Mousse » enregistrée avec l'emoji 🧽");
    await p.click('[data-c46-emoji="👟"]'); await p.fill("#c46-cname", "Baskets"); await p.locator(".c46-icone-bloc").screenshot({ path: process.env.CAPTURE || "/tmp/icone-v283.png" });
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
