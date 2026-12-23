"use strict";
/* Test NAVIGATEUR V295 : nom de variante libre (« Autre : je l'écris moi-même »), gestion démo + affichage sur la boutique. */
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
    const Q = "?mode=local&boutique=var295";
    await connexionDemo(p, U, Q);
    const ouvrirNouveau = async () => {
      await p.evaluate(() => { const t = [...document.querySelectorAll("[data-tab]")].find(x => x.getAttribute("data-tab") === "products"); t && t.click(); }); await p.waitForTimeout(400);
      await p.evaluate(() => { const x = [...document.querySelectorAll("button")].find(y => /Ajouter un produit/.test(y.textContent)); x && x.click(); }); await p.waitForTimeout(400);
    };
    await ouvrirNouveau();
    const opts = await p.$$eval("#c46-options-label option", o => o.map(x => x.value));
    assert.ok(opts.includes("__autre") && opts.includes("Taille") && opts.includes("Parfum")); assert.equal(await p.isHidden("#c46-var-perso"), true);
    ok("liste des noms de variante + « Autre : je l'écris moi-même… » ; champ libre caché au départ");
    await p.selectOption("#c46-options-label", "__autre"); assert.equal(await p.isVisible("#c46-options-label-perso"), true);
    assert.equal(await p.evaluate(() => document.activeElement.id), "c46-options-label-perso"); ok("« Autre » : le champ libre apparaît, prêt à taper");
    await p.fill("#c46-pname", "Mousse au chocolat"); await p.fill("#c46-price", "6");
    await p.click('[data-c46="add-option"]'); await p.fill(".c46-opt-nom", "Chocolat noir"); await p.fill(".c46-opt-prix, .c46-option-row input[inputmode=decimal], .c46-option-row input[type=number]", "6");
    assert.equal(await p.$$eval(".c46-option-row label", l => l.some(x => x.textContent === "Choix")), true); ok("chaque ligne s'appelle « Choix » (plus deux champs « Nom de la variante »)");
    await p.click('#c46-product button[type="submit"]'); await p.waitForTimeout(500);
    assert.match(await p.evaluate(() => document.body.innerText), /Écrivez le nom de votre variante/); ok("« Autre » laissé vide : message clair, rien n'est enregistré");
    await p.fill("#c46-options-label-perso", "Saveur"); await p.click('#c46-product button[type="submit"]'); await p.waitForTimeout(900);
    const prod = await p.evaluate(() => (JSON.parse(localStorage.getItem("corner69.produits.perso") || "[]") || []).find(x => x && /Mousse au chocolat/.test(x.nom || "")));
    const lib = prod && (prod.options_label || (prod.contenu && prod.contenu.options_label));
    assert.equal(lib, "Saveur", JSON.stringify(prod).slice(0, 400)); ok("produit enregistré avec le nom de variante « Saveur »");
    await p.click('[data-c46="edit-product"][data-id="' + prod.id + '"]'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => [document.getElementById("c46-options-label").value, document.getElementById("c46-options-label-perso").value, document.getElementById("c46-var-perso").hidden]);
    assert.deepEqual(r, ["__autre", "Saveur", false]); ok("à la modification : « Autre » + « Saveur » retrouvés");
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1600);
    const id = prod.id; await p.evaluate(i => { const x = document.querySelector('[data-ouvrir="' + i + '"]'); x && x.click(); }, id); await p.waitForTimeout(800);
    assert.match(await p.evaluate(() => document.querySelector('.vue[data-vue="fiche"]').innerText), /Saveur/); ok("boutique : la fiche affiche « Saveur »");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
