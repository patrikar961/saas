"use strict";
/* Test NAVIGATEUR V296 : photos en hauteur (9:16) dans un catalogue en liste (image à gauche, texte à droite).
   Avant, une photo en hauteur agrandissait sa carte (cartes de tailles différentes, bandes noires). Maintenant toutes
   les cartes ont la même hauteur et la photo remplit son cadre. Les catalogues en grille ne changent pas. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
  const f = u.startsWith("/donnees/") ? path.join(DON, u.slice(9)) : path.join(D, u.replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function mesurer(secteur, tpl) {
    const cat = JSON.parse(JSON.stringify(CAT));
    Object.assign(cat.reglages.infos, { secteur, template_id: tpl || "" });
    cat.produits.forEach((p, i) => { p.contenu.media_gallery = [{ type: "image", url: U + "donnees/" + (i % 2 ? "photo-carree.jpg" : "photo-portrait-9x16.jpg") }]; });
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "g", nom: "Test", secteur, template_id: tpl || "" }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat);
      return r.abort(); });
    await p.goto(U + "index.html?boutique=g"); await p.waitForTimeout(2200);
    const m = await p.evaluate(() => ({ carte: document.documentElement.getAttribute("data-storefront-card"),
      hauteurs: [...document.querySelectorAll("#grille .carte")].map(x => Math.round(x.getBoundingClientRect().height)),
      fit: [...document.querySelectorAll("#grille .carte__media img")].map(i => getComputedStyle(i).objectFit) }));
    await ctx.close(); return m;
  }
  try {
    for (const secteur of ["general", "restaurant"]) {
      const m = await mesurer(secteur);
      assert.ok(m.carte === "grocery" || m.carte === "menu", secteur + " : " + m.carte);
      assert.equal(new Set(m.hauteurs).size, 1, secteur + " hauteurs " + m.hauteurs.join(","));
      assert.ok(m.fit.every(f => f === "cover"), m.fit.join(",")); /* V299 : par défaut « Remplir le cadre » */
      ok("catalogue en liste (" + secteur + ", cartes « " + m.carte + " ») : photos en hauteur et carrées, toutes les cartes à " + m.hauteurs[0] + " px, photo qui remplit son cadre");
    }
    const sw = await mesurer("mode", "c69-51");
    assert.equal(new Set(sw.hauteurs).size <= 2, true); ok("catalogue en grille (Streetwear) : inchangé");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
