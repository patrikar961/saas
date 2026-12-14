"use strict";
/* Test NAVIGATEUR V192 : modèles Signature — chaque activité a sa police, sa mise en page et ses couleurs.
   Un modèle classique (ex. c69-06) n'est pas touché. Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-styles-signature-v192.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".webmanifest": "application/manifest+json" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const ATTENDU = {
  "c69-51": { police: /STV Anton/, fond: "rgb(10, 10, 15)", grille: "grid", secteur: "mode" },
  "c69-52": { police: /STV Bitter/, fond: "rgb(242, 233, 220)", grille: "flex", secteur: "cafe" },
  "c69-53": { police: /STV Lora/, fond: "rgb(251, 243, 241)", grille: "grid", secteur: "fleuriste" },
  "c69-54": { police: /STV Cardo/, fond: "rgb(15, 31, 25)", grille: "flex", secteur: "restaurant" },
  "c69-56": { police: /STV Crimson/, fond: "rgb(250, 248, 244)", grille: "flex", secteur: "beaute" },
  "c69-57": { police: /STV Archivo Black/, fond: "rgb(247, 244, 236)", grille: "grid", secteur: "alimentation" },
  "c69-55": { police: /STV Bitter/, fond: "rgb(243, 237, 228)", grille: "grid", secteur: "artisanat" },
  "c69-58": { police: /STV Inter/, fond: "rgb(11, 15, 20)", grille: "grid", secteur: "tech" },
  "c69-59": { police: /STV Lora/, fond: "rgb(246, 242, 236)", grille: "grid", secteur: "maison" },
  "c69-60": { police: /STV Anton/, fond: "rgb(242, 244, 247)", grille: "grid", secteur: "sport" },
};
const PRODUITS = [1, 2, 3].map(i => ({ id: "p" + i, nom: "Produit " + i, rayon: "r", prix: 10 * i, stock: "disponible", contenu: { description: "Description " + i, options: [], media_gallery: [{ type: "image", url: "exemples/cafe/espresso.svg" }] } }));
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function vitrine(tpl, secteur) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Démo", secteur, template_id: tpl }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep({ ok: true, produits: PRODUITS, categories: [{ id: "r", nom: "Rayon" }], reglages: { nom: "Démo", theme: "marine", infos: { secteur, template_id: tpl, hero_titre: "Titre", hero_accent: "accent" }, modes_publics: { meetup: true } } });
      return rep({}); });
    await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(1800);
    const r = await p.evaluate(() => {
      const h1 = document.querySelector(".heros h1"), g = document.getElementById("grille");
      return { famille: document.documentElement.getAttribute("data-template-family"), police: getComputedStyle(h1).fontFamily,
        fond: getComputedStyle(document.body).backgroundColor, grille: getComputedStyle(g).display, cartes: g.querySelectorAll(".carte").length,
        polices: [...document.fonts].filter(f => f.status === "loaded").map(f => f.family) };
    });
    await ctx.close(); return r;
  }
  try {
    for (const [tpl, a] of Object.entries(ATTENDU)) {
      const r = await vitrine(tpl, a.secteur);
      assert.equal(r.famille, "signature", tpl);
      assert.match(r.police, a.police, tpl + " police " + r.police);
      assert.equal(r.fond, a.fond, tpl + " fond");
      assert.equal(r.grille, a.grille, tpl + " grille");
      assert.equal(r.cartes, 3, tpl + " cartes");
      assert.ok(r.polices.some(f => a.police.test(f)), tpl + " police chargée depuis le site : " + r.polices.join(","));
      ok(tpl + " : style propre (" + a.police.source.replace(/\\/g, "") + ", fond " + a.fond + ", " + a.grille + ")");
    }
    const c = await vitrine("c69-06", "cafe");
    assert.equal(c.famille, "editorial"); assert.doesNotMatch(c.police, /STV /); ok("un modèle classique (c69-06) garde son style d'origine");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
