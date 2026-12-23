"use strict";
/* Test NAVIGATEUR V305 : une seule adresse — www.shoptavitrine.com et http:// renvoient vers https://shoptavitrine.com
   (page, paramètres et ancre gardés) ; la bonne adresse et les autres hôtes ne bougent pas. Le serveur refusait les
   autres adresses (inscription impossible depuis Safari). */
const fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff": "font/woff", ".json": "application/json" };
(async () => {
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ ignoreHTTPSErrors: true }); const vus = [];
    await ctx.route(/^https?:\/\//, r => { const u = new URL(r.request().url());
      if (!/shoptavitrine\.com$|^exemple\.test$/.test(u.hostname)) return r.abort();
      if (r.request().isNavigationRequest()) vus.push(u.href);
      const f = path.join(D, u.pathname.replace(/^\/+/, "") || "index.html");
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: "" });
      /* page de test : seulement le script d'adresse (le reste de la page n'est pas l'objet du test) */
      if (f.endsWith(".html")) { const h = fs.readFileSync(f, "utf8"); const m = h.match(/<script src="domaine\.js\?v=\d+"><\/script>/);
        return r.fulfill({ status: 200, contentType: "text/html", body: "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" + (m ? m[0] : "") + "</head><body>ok</body></html>" }); }
      return r.fulfill({ status: 200, contentType: T[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
    const p = await ctx.newPage();
    const cas = [["https://www.shoptavitrine.com/inscription.html?offre=complete#formulaire", "https://shoptavitrine.com/inscription.html?offre=complete#formulaire"],
      ["http://shoptavitrine.com/gestion.html?boutique=gazier", "https://shoptavitrine.com/gestion.html?boutique=gazier"],
      ["http://www.shoptavitrine.com/index.html?boutique=l-accessible-69", "https://shoptavitrine.com/index.html?boutique=l-accessible-69"]];
    for (const [de, vers] of cas) { await p.goto(de); await p.waitForTimeout(400); assert.equal(p.url(), vers); ok(de.replace(/\?.*/, "") + " → " + vers.replace(/\?.*/, "") + " (paramètres gardés)"); }
    vus.length = 0; await p.goto("https://shoptavitrine.com/lancer.html"); await p.waitForTimeout(400);
    assert.equal(p.url(), "https://shoptavitrine.com/lancer.html"); assert.equal(vus.length, 1); ok("bonne adresse : aucune redirection");
    await p.goto("http://exemple.test/index.html"); await p.waitForTimeout(300); assert.equal(p.url(), "http://exemple.test/index.html"); ok("autre hôte (tests, aperçus) : rien ne change");
    const pages = fs.readdirSync(D).filter(f => f.endsWith(".html"));
    pages.forEach(f => { const h = fs.readFileSync(path.join(D, f), "utf8"); const i = h.indexOf("domaine.js"); assert.ok(i > 0 && i < h.indexOf("</head>") && (h.indexOf("<script") === h.indexOf('<script src="domaine.js')), f); });
    ok("les " + pages.length + " pages chargent la correction d'adresse en tout premier");
  } finally { await b.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
