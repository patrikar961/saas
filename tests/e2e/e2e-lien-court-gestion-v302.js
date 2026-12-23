"use strict";
/* Test NAVIGATEUR V302 : accueil de la gestion (mode central, faux serveur) — le lien court shoptavitrine.com/b/<boutique>/
   est affiché, copiable et partageable ; « Premiers pas » le montre aussi. Base : test V116.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-central-settings-v116.js */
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
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: U.replace(/\/$/, "") });
    let stocke = { theme: "marine", infos: { template_id: "c69-51" } }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "l-accessible-69", nom: "L’accessible 69", secteur: "mode", template_id: "c69-51" }, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    await p.goto(U + "gestion.html?boutique=l-accessible-69"); await p.waitForTimeout(2500);
    const attendu = U + "b/l-accessible-69/";
    const carte = await p.evaluate(() => { const a = document.querySelector("[data-lien-court]"); return a && { txt: a.textContent, href: a.href, titre: document.querySelector(".c46-lien-court__titre").textContent }; });
    assert.ok(carte, "carte absente"); assert.equal(carte.href, attendu); assert.equal(carte.txt, attendu.replace(/^https?:\/\//, ""));
    assert.match(carte.titre, /Lien de votre boutique/);
    ok("accueil : « Lien de votre boutique » affiché en clair (" + carte.txt + ")");
    assert.equal(await p.textContent("[data-lien-court-pas]"), attendu.replace(/^https?:\/\//, "")); ok("« Premiers pas » : le lien court apparaît sous « Partager votre lien à vos clients »");
    await p.evaluate(() => { navigator.share = (d) => { window.__partage = d; return Promise.resolve(); }; });
    await p.click('.c46-debut [data-c46="partager-lien"]'); await p.waitForTimeout(300);
    assert.equal((await p.evaluate(() => window.__partage)).url, attendu); ok("bouton Partager (premiers pas) : partage le lien court");
    await p.click('[data-c46="copier-lien"]'); await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), attendu); assert.match(await p.evaluate(() => document.body.innerText), /Lien copié/);
    ok("bouton Copier : le lien court est dans le presse-papiers");
    await p.evaluate(() => { window.__partage = null; }); await p.click('.c46-lien-court [data-c46="partager-lien"]'); await p.waitForTimeout(300);
    assert.equal((await p.evaluate(() => window.__partage)).url, attendu); ok("bouton Partager (carte du lien) : partage le lien court");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
