"use strict";
/* Test NAVIGATEUR (hors boucle standard : demande Playwright + Chromium).
   Usage : NODE_PATH=<dossier node_modules contenant playwright> node tests/e2e/e2e-settings-v113.js
   Couvre : (1) démo locale : thème, disposition du tableau de bord et du catalogue réellement
   appliqués à la gestion et à la boutique après enregistrement ; (2) mode central avec faux
   serveur : Réglages → gestion centrale, apparence appliquée, enregistrée, relue. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible (définir NODE_PATH)."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const { connexionDemo, enregistrerReglages } = require("./demo-console");
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  const snap = (p) => p.evaluate(() => { const r = document.documentElement; return { theme: r.dataset.theme, dash: r.dataset.dashboardLayout, cat: r.dataset.catalogLayout }; });
  try {
    /* 1. démo locale */
    let ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage(), Q = "?mode=local&boutique=e2e";
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    await connexionDemo(p, U, Q, "reglages");
    const clic = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
    await clic('[data-pick-key="theme"][data-pick="ivoire"]'); await clic('[data-pick-key="dashboard_layout"][data-pick="neon"]'); await clic('[data-pick-key="catalogue_layout"][data-pick="elegant"]');
    assert.equal((await snap(p)).dash, "neon", "le choix du tableau de bord doit s'appliquer tout de suite"); ok("démo : un clic sur une disposition du tableau de bord l'applique immédiatement");
    await enregistrerReglages(p);
    await p.goto(U + "gestion.html" + Q); await p.waitForTimeout(1200);
    let s = await snap(p); assert.deepEqual([s.theme, s.dash], ["ivoire", "neon"]); ok("démo : la gestion applique le thème et la disposition enregistrés");
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1500);
    s = await snap(p); assert.deepEqual([s.theme, s.cat], ["ivoire", "elegant"]); ok("démo : la boutique applique le thème et le catalogue enregistrés");
    assert.deepEqual(erreurs, [], "aucune erreur JavaScript : " + erreurs.join(" | ")); ok("démo : aucune erreur JavaScript");
    await ctx.close();

    /* 2. mode central (faux serveur) */
    ctx = await b.newContext({ viewport: { width: 430, height: 900 } }); p = await ctx.newPage();
    let stocke = { theme: "marine", dashboard_layout: "neon", catalogue_layout: "editorial", suivi_gps_client: false }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const e2 = []; p.on("pageerror", e => e2.push(e.message));
    await p.goto(U + "reglages.html?boutique=demo"); await p.waitForTimeout(2200);
    assert.match(p.url(), /gestion\.html\?boutique=demo#reglages$/); ok("central : la page Réglages ouvre la gestion centrale sur l'onglet Réglages");
    s = await snap(p); assert.deepEqual([s.theme, s.dash, s.cat], ["marine", "neon", "editorial"]); ok("central : l'apparence enregistrée est appliquée au chargement");
    /* Réglages rangés en familles : on ouvre d'abord « Ma boutique », puis la rubrique Apparence. */
    await p.click('details[data-groupe="boutique"] > summary');
    await p.click('details[data-acc="Apparence"] > summary');
    await p.click('[data-pick-key="dashboard_layout"][data-pick="business"]'); await p.click('[data-pick-key="theme"][data-pick="ivoire"]'); await p.click('[data-pick-key="catalogue_layout"][data-pick="elegant"]');
    s = await snap(p); assert.deepEqual([s.theme, s.dash, s.cat], ["ivoire", "business", "elegant"]); ok("central : aperçu immédiat au choix d'un aperçu");
    await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(800);
    assert.deepEqual([envois[0].theme, envois[0].dashboard_layout, envois[0].catalogue_layout], ["ivoire", "business", "elegant"]); ok("central : les trois réglages partent dans l'enregistrement");
    await p.reload(); await p.waitForTimeout(2000); s = await snap(p);
    assert.deepEqual([s.theme, s.dash, s.cat], ["ivoire", "business", "elegant"]); ok("central : après rechargement, l'apparence relue est appliquée");
    assert.deepEqual(e2, [], "aucune erreur JavaScript : " + e2.join(" | ")); ok("central : aucune erreur JavaScript");
    console.log("\n" + n + "/" + n + " vérifications réussies");
  } catch (e) { console.error("ÉCHEC —", e.message); process.exitCode = 1; }
  await b.close(); serveur.close();
})();
