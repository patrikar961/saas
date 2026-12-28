"use strict";
/* Test NAVIGATEUR V306 : modèles modernes « Lumière » (clair, c69-71..80) et « Minuit » (sombre, c69-81..90).
   Les 20 modèles s'affichent sans erreur ni débordement, avec leur style ; les autres modèles ne changent pas ;
   la gestion les propose. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
const ACT = ["mode", "cafe", "fleuriste", "restaurant", "artisan", "service", "epicerie", "tech", "maison", "sport"];
const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "", sect = "mode";
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl });
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: sect, template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const mesure = () => p.evaluate(() => { const R = document.documentElement, h1 = document.querySelector(".heros h1"), c = [...document.querySelectorAll("#grille .carte")], pu = document.querySelector(".puce");
    return { style: R.getAttribute("data-template-style"), fond: getComputedStyle(document.body).backgroundColor, texte: getComputedStyle(document.body).color, poids: h1 ? getComputedStyle(h1).fontWeight : "", serre: h1 ? parseFloat(getComputedStyle(h1).letterSpacing) / parseFloat(getComputedStyle(h1).fontSize) : 0,
      famille: h1 ? getComputedStyle(h1).fontFamily : "", rayon: c.length ? parseFloat(getComputedStyle(c[0]).borderTopLeftRadius) : 0, pilule: pu ? parseFloat(getComputedStyle(pu).borderTopLeftRadius) : 0,
      cols: c.slice(0, 4).map(x => Math.round(x.getBoundingClientRect().left)), deborde: document.documentElement.scrollWidth > innerWidth + 1, cartes: c.length }; });
  try {
    for (const [famille, base, style] of [["Lumière", 71, "lumiere"], ["Minuit", 81, "minuit"]]) {
      for (let i = 0; i < 10; i++) {
        tpl = "c69-" + (base + i); sect = ACT[i];
        await p.goto(U + "index.html?boutique=t&_=" + tpl); await p.waitForTimeout(1300);
        const m = await mesure();
        assert.equal(m.style, style, tpl); assert.ok(m.cartes >= 4, tpl + " cartes");
        assert.ok(style === "lumiere" ? lum(m.fond) > 200 && lum(m.texte) < 60 : lum(m.fond) < 40 && lum(m.texte) > 200, tpl + " couleurs " + m.fond + " / " + m.texte);
        assert.equal(m.poids, "800", tpl); assert.ok(m.serre < -0.05, tpl + " titre serré"); assert.match(m.famille, /STV Inter/, tpl);
        assert.ok(m.rayon >= 20 && m.pilule >= 99, tpl + " rayons " + m.rayon + "/" + m.pilule);
        assert.ok(m.cols[0] === m.cols[2] && m.cols[1] === m.cols[3] && m.cols[0] < m.cols[1], tpl + " grille " + m.cols);
        assert.equal(m.deborde, false, tpl + " déborde");
      }
      ok(famille + " : les 10 activités (c69-" + base + " à c69-" + (base + 9) + ") s'affichent " + (style === "lumiere" ? "en clair" : "en sombre") + ", grands titres, cartes arrondies, boutons pilule, grille alignée, sans débordement");
    }
    tpl = "c69-61"; sect = "mode"; await p.goto(U + "index.html?boutique=t&_=n"); await p.waitForTimeout(1300);
    let m = await mesure(); assert.equal(m.style, "neon"); assert.ok(m.rayon < 5); ok("Néon inchangé (angles droits, style néon)");
    tpl = "c69-06"; sect = "cafe"; await p.goto(U + "index.html?boutique=t&_=c"); await p.waitForTimeout(1300);
    m = await mesure(); assert.equal(m.style, null); assert.ok(!(m.serre < -0.05), "lettres " + m.serre); assert.ok(m.rayon !== 24 || m.pilule < 99); ok("modèle classique inchangé (aucun style moderne posé)");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript sur les 22 vitrines");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
