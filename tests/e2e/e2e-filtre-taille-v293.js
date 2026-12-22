"use strict";
/* Test NAVIGATEUR V293 — filtre « Taille » du catalogue (Streetwear), catalogue réel anonymisé de L'accessible 69 :
   les tailles des vêtements (XS…XXL, variante sans nom) apparaissent avec les pointures, en deux groupes ; le filtre marche.
   (Base reprise du test V283.) Ancien en-tête : Test NAVIGATEUR V283 — correctifs signalés sur la vitrine Streetwear (c69-51) d'une vraie boutique
   (catalogue au format réel, anonymisé : tests/e2e/donnees/catalogue-streetwear-v283.json).
   1. Panier mémorisé avec un article retiré du catalogue : avant, « Confirmer la commande » ne faisait rien.
   2. Menu du haut depuis les mentions légales (et page ouverte directement) : Accueil, Catalogue, Suivi.
   3. Démarrage : jamais « ShopTavitrine » dans l'en-tête ni l'onglet d'une boutique.
   4. Formulaire : plus de « € » isolé sous le code parrainage, créneau jamais vide. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
let lent = false;
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, "donnees", "catalogue-streetwear-v283.json"), "utf8"));
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const cat = JSON.parse(JSON.stringify(CAT));
    /* Un produit avec des couleurs (variante sans nom) : ce ne sont pas des tailles. */
    cat.produits.push({ id: "casquette", nom: "Casquette", rayon: cat.produits[0].rayon, prix: 20, stock: "disponible", publie: true,
      contenu: { description: "", media_gallery: [], options: [{ id: "rouge", nom: "Rouge", prix: 20, stock: "disponible" }, { id: "bleu", nom: "Bleu", prix: 20, stock: "disponible" }] } });
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Test", secteur: "mode", template_id: "c69-51" }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat);
      return r.abort(); });
    await p.goto(U + "index.html?boutique=t#/boutique"); await p.waitForTimeout(2200);
    const groupes = await p.$$eval("#modeFiltreTaille optgroup", g => g.map(x => [x.label, [...x.querySelectorAll("option")].map(o => o.value)]));
    assert.deepEqual(groupes, [["Tailles", ["XS", "S", "M", "L", "XL", "XXL"]], ["Pointures", ["41", "42", "43", "44", "45", "46"]]]);
    ok("liste « Taille » : vêtements XS → XXL (dans l'ordre) puis pointures 41 → 46, en deux groupes");
    assert.ok(!(await p.$$eval("#modeFiltreTaille option", o => o.map(x => x.value))).some(v => /Rouge|Bleu/.test(v))); ok("des couleurs (Rouge, Bleu) ne sont pas prises pour des tailles");
    const noms = () => p.$$eval("#grille .carte", c => c.map(x => (x.querySelector(".carte__nom, h3") || x).textContent.trim()));
    await p.selectOption("#modeFiltreTaille", "M"); await p.waitForTimeout(400);
    assert.deepEqual(await noms(), ["Under Armour"]); ok("taille M : seul l'ensemble Under Armour s'affiche");
    await p.selectOption("#modeFiltreTaille", "42"); await p.waitForTimeout(400);
    assert.deepEqual((await noms()).sort(), ["Asics", "QC", "Salomon"]); ok("pointure 42 : les trois paires de baskets");
    await p.selectOption("#modeFiltreTaille", ""); await p.waitForTimeout(400);
    assert.equal((await noms()).length, 5); ok("« Toutes » : tout le catalogue revient");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
