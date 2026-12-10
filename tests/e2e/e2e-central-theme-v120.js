"use strict";
/* Test NAVIGATEUR V120 : thème, présentation du catalogue et design du studio publiés par le commerçant
   s'appliquent à la boutique publique CENTRALE, et un design supprimé côté serveur disparaît chez le visiteur.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-central-theme-v120.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const DESIGN = { primary: "#111111", secondary: "#888888", accent: "#ff0000", background: "#101820", text: "#f0f0f0", blockBackground: "#1c2733", blockBorder: "#334455",
  font: "serif", titleSize: 30, bodySize: 14, buttonRadius: 4, buttonStyle: "rounded", blockSpacing: 20, blockRadius: 18, blockMargin: 6, productColumns: "2", workflowPosition: "before", showWorkflow: true };
const PA = { id: "pa", nom: "Produit A", rayon: "cafes", prix: 5, stock: "disponible", contenu: { options: [] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function ouvrir(reglages, avant) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage();
    p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep({ ok: true, produits: [PA], categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages });
      return rep({});
    });
    if (avant) await p.addInitScript(avant);
    await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(1800);
    return p;
  }
  const base = { nom: "Demo", livraison: { frais: 3, gratuiteAPartirDe: 0 }, modes_publics: { meetup: true, livraison: true, envoi: false } };
  const lireEtat = p => p.evaluate(() => { const r = document.documentElement, cs = getComputedStyle(r);
    return { theme: r.getAttribute("data-theme"), layout: r.getAttribute("data-catalog-layout"), accent: r.style.getPropertyValue("--c-accent").trim(),
      fond: r.style.getPropertyValue("--c-fond").trim(), design: r.getAttribute("data-corner69-template-design") }; });

  // 1. thème + présentation + design publiés
  let p = await ouvrir(Object.assign({}, base, { theme: "brume-claire", infos: { secteur: "cafe", template_id: "t-test", catalogue_layout: "premium", template_designs: { "t-test": DESIGN } } }));
  let e = await lireEtat(p);
  assert.equal(e.theme, "brume-claire"); assert.equal(e.layout, "premium"); ok("palette et présentation du catalogue du commerçant appliquées en central");
  assert.equal(e.accent, "#ff0000"); assert.equal(e.fond, "#101820"); assert.equal(e.design, "t-test"); ok("design du studio publié appliqué en central");

  // 2. design supprimé côté serveur mais resté en cache chez le visiteur : le serveur gagne
  p = await ouvrir(Object.assign({}, base, { theme: "brume-claire", infos: { secteur: "cafe", template_id: "t-test", catalogue_layout: "grid" } }),
    () => { try { localStorage.setItem("corner69.template.design.v1.t-test", JSON.stringify({ accent: "#ff0000", background: "#101820" })); } catch (e) {} });
  e = await lireEtat(p);
  assert.equal(e.design, null); assert.notEqual(e.accent, "#ff0000"); assert.notEqual(e.fond, "#101820"); ok("design supprimé par le commerçant : plus appliqué chez le visiteur");

  // 3. palette locale périmée du visiteur : la palette du serveur gagne
  p = await ouvrir(Object.assign({}, base, { theme: "brume-claire", infos: { secteur: "cafe" } }),
    () => { try { localStorage.setItem("corner69.theme", JSON.stringify("violet-nuit")); } catch (e) {} });
  e = await lireEtat(p); assert.equal(e.theme, "brume-claire"); ok("la palette publiée l'emporte sur un ancien choix local du visiteur");
  assert.equal(erreurs.length, 0, erreurs.join("|")); ok("aucune erreur JavaScript");
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
