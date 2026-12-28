"use strict";
/* Test NAVIGATEUR V314 : case « Marquer comme nouveauté » dans la fiche produit (gestion) → contenu.nouveau,
   badge « Nouveau » sur la boutique, carrousel « Les nouveautés » des modèles Enseigne (au moins deux produits). */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const { connexionDemo } = require("./demo-console.js");
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, "donnees", "catalogue-streetwear-v283.json"), "utf8"));
const img = c => "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="' + c + '"/></svg>');
const P = (id, nom, nouveau) => ({ id, nom, rayon: "sneakers", prix: 99, stock: "disponible", contenu: Object.assign({ options: [], media_gallery: [{ type: "image", url: img("#888") }] }, nouveau ? { nouveau: true } : {}) });
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const Q = "?mode=local&boutique=nouv314";
    await connexionDemo(p, U, Q);
    await p.evaluate(() => { const t = [...document.querySelectorAll("[data-tab]")].find(x => x.getAttribute("data-tab") === "products"); t && t.click(); }); await p.waitForTimeout(400);
    await p.evaluate(() => { const x = [...document.querySelectorAll("button")].find(y => /Ajouter un produit/.test(y.textContent)); x && x.click(); }); await p.waitForTimeout(400);
    assert.equal(await p.isChecked("#c46-nouveau"), false); assert.match(await p.textContent('label:has(#c46-nouveau)'), /Marquer comme nouveauté/);
    ok("fiche produit : case « Marquer comme nouveauté », décochée par défaut, pour tous les modèles");
    await p.fill("#c46-pname", "Runner Néo"); await p.fill("#c46-price", "120"); await p.check("#c46-nouveau");
    await p.click('#c46-product button[type="submit"]'); await p.waitForTimeout(900);
    const lire = () => p.evaluate(() => (JSON.parse(localStorage.getItem("corner69.produits.perso") || "[]") || []).find(x => x && /Runner Néo/.test(x.nom || "")));
    let prod = await lire();
    assert.equal(prod.badge, "Nouveau", JSON.stringify(prod).slice(0, 300)); ok("cochée : enregistrée avec le produit");
    await p.click('[data-c46="edit-product"][data-id="' + prod.id + '"]'); await p.waitForTimeout(500);
    assert.equal(await p.isChecked("#c46-nouveau"), true); await p.uncheck("#c46-nouveau");
    await p.click('#c46-product button[type="submit"]'); await p.waitForTimeout(900);
    prod = await lire(); assert.equal(prod.badge, ""); ok("retrouvée cochée à la modification ; décochée : retirée");
    await ctx.close();
    /* Boutique en ligne : contenu.nouveau → badge, et carrousel « Les nouveautés » sur Enseigne. */
    const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "";
    await ctx2.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      const cat = JSON.parse(JSON.stringify(BASE)); cat.categories = [{ id: "sneakers", nom: "Sneakers", position: 1 }];
      cat.produits = [P("a", "Alpha", false), P("b", "Bravo", true), P("c", "Charlie", false), P("d", "Delta", true), P("e", "Echo", false)];
      Object.assign(cat.reglages.infos, { template_id: tpl, secteur: "mode" });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Test", secteur: "mode", template_id: tpl }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
    const v = await ctx2.newPage(); v.on("pageerror", e => errs.push(e.message));
    for (const t of ["c69-06", "c69-91"]) {
      tpl = t; await v.goto(U + "index.html?boutique=t&_=" + t); await v.waitForTimeout(1400);
      const badges = await v.$$eval("#grille .carte", cs => cs.filter(c => /Nouveau/.test((c.querySelector(".carte__etat--badge") || {}).textContent || "")).map(c => c.querySelector(".carte__nom").textContent));
      assert.deepEqual(badges.sort(), ["Bravo", "Delta"], t + " badges");
    }
    const rail = await v.evaluate(() => ({ titre: (document.getElementById("stRailTitre") || {}).textContent, noms: [...document.querySelectorAll(".st-mini__nom")].map(x => x.textContent) }));
    assert.equal(rail.titre, "Les nouveautés"); assert.deepEqual(rail.noms, ["Bravo", "Delta"]);
    ok("boutique : badge « Nouveau » sur les produits cochés (classique et Enseigne) ; Enseigne : carrousel « Les nouveautés » avec ces produits");
    await ctx2.close();
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
