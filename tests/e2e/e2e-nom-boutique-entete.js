"use strict";
/* Test NAVIGATEUR : nom affiché dans l'en-tête de la vitrine (faux serveur).
   Vraie boutique sans nom dans ses Réglages → nom de la boutique, jamais la marque plateforme. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  async function vitrine(nomReglages) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const erreurs = [];
    p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "gazier", nom: "Mon Haz", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep({ ok: true, produits: [], categories: [], reglages: { nom: nomReglages, livraison: { frais: 0 }, modes: { livraison: true } } });
      return rep({ ok: true });
    });
    await p.goto(U + "index.html?boutique=gazier"); await p.waitForTimeout(1800);
    const r = { entete: (await p.locator("#marqueNom").innerText()).trim(), titre: await p.title(), erreurs };
    await ctx.close(); return r;
  }
  const a = await vitrine("");
  assert.equal(a.entete, "Mon Haz"); assert.match(a.titre, /^Mon Haz/); assert.equal(a.erreurs.length, 0, a.erreurs.join("|"));
  ok("vraie boutique sans nom dans les Réglages : l'en-tête et l'onglet affichent « Mon Haz »");
  const c = await vitrine("Le Comptoir");
  assert.equal(c.entete, "Le Comptoir"); ok("le nom saisi dans les Réglages reste prioritaire");
  /* démo locale : la marque de démonstration reste autorisée */
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await p.goto(U + "index.html?mode=local&boutique=prospect-demo"); await p.waitForTimeout(1500);
  assert.ok((await p.locator("#marqueNom").innerText()).trim().length > 0); ok("démo locale : en-tête inchangé");
  await ctx.close(); await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
