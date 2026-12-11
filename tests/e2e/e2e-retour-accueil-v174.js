"use strict";
/* V174 — bouton « retour » du navigateur : après un lien interne (#/infos, #/avis),
   revenir en arrière jusqu'à l'adresse de la boutique ramène bien sur la boutique. */
const assert = require("assert");
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const DOCS = process.env.DOCS_DIR || path.join(__dirname, "..", "..", "docs");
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
    const p = await ctx.newPage(); const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    const vue = () => p.evaluate(() => document.querySelector(".vue.actif").getAttribute("data-vue"));
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    await p.goto(U + "index.html?mode=local&boutique=retour-v174"); await p.waitForTimeout(1800); await fermerAccueil();
    assert.strictEqual(await vue(), "boutique"); ok("départ sur la boutique");

    await p.evaluate(() => document.querySelector('.liens a[href="#/infos"]').click()); await p.waitForTimeout(500);
    assert.strictEqual(await vue(), "infos"); ok("le lien « Infos » ouvre les infos");
    await p.goBack(); await p.waitForTimeout(600);
    assert.strictEqual(await vue(), "boutique"); ok("retour arrière depuis Infos : de nouveau sur la boutique");
    assert.ok(await p.evaluate(() => document.querySelector('.onglet[data-aller="boutique"]').classList.contains("actif")));
    ok("l'onglet Boutique est rallumé");

    await p.evaluate(() => document.querySelector('.liens a[href="#/avis"]').click()); await p.waitForTimeout(500);
    assert.strictEqual(await vue(), "avis");
    await p.goBack(); await p.waitForTimeout(600);
    assert.strictEqual(await vue(), "boutique"); ok("retour arrière depuis Avis : de nouveau sur la boutique");

    /* Les vues ouvertes par les onglets ne changent pas (pas d'entrée d'historique ajoutée). */
    await fermerAccueil(); await p.evaluate(() => document.querySelector('.onglet[data-aller="panier"]').click()); await p.waitForTimeout(400);
    assert.strictEqual(await vue(), "panier"); ok("les onglets naviguent comme avant");
    /* Une ancre inconnue ne fait rien. */
    await p.evaluate(() => { location.hash = "#/inconnue"; }); await p.waitForTimeout(400);
    assert.strictEqual(await vue(), "panier"); ok("une adresse inconnue ne change pas de page");
    assert.deepStrictEqual(erreurs, []);
  } finally { await b.close(); serveur.close(); }
  console.log(n + " vérifications retour V174 réussies.");
})().catch(e => { console.error(e); process.exit(1); });
