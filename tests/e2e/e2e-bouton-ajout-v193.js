"use strict";
/* Test NAVIGATEUR V193 : variantes du bouton « + » du catalogue.
   - choix du commerçant (infos.bouton_ajout) prioritaire, sinon celui de l'administrateur (boutique.bouton_ajout) ;
   - chaque variante change bien le bouton, le clic ajoute toujours au panier ;
   - valeur inconnue ignorée ; la gestion propose les variantes et enregistre le choix.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-bouton-ajout-v193.js */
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
const PRODUITS = [{ id: "p1", nom: "Produit 1", rayon: "r", prix: 12.9, stock: "disponible", contenu: { description: "D", options: [] } }];
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function vitrine(choixCommercant, choixAdmin, tpl) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: Object.assign({ slug: "demo", nom: "Démo", secteur: "alimentation", template_id: tpl || "" }, choixAdmin ? { bouton_ajout: choixAdmin } : {}), runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep({ ok: true, produits: PRODUITS, categories: [{ id: "r", nom: "Rayon" }], reglages: { nom: "Démo", infos: Object.assign({ secteur: "alimentation", template_id: tpl || "" }, choixCommercant !== undefined ? { bouton_ajout: choixCommercant } : {}), modes_publics: { meetup: true } } });
      return rep({}); });
    await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(1700);
    const r = await p.evaluate(() => { const m = document.querySelector("#grille .mini-plus[data-ajout]"), cs = getComputedStyle(m), av = getComputedStyle(m, "::before");
      return { attr: document.documentElement.getAttribute("data-bouton-ajout"), texte: av.content, largeur: m.getBoundingClientRect().width, rayon: cs.borderRadius, fond: cs.backgroundColor }; });
    await p.click("#grille .mini-plus[data-ajout]"); await p.waitForTimeout(250);
    r.panier = await p.evaluate(() => { const e = document.getElementById("pastillePanier"); return e && !e.hidden ? e.textContent : "0"; });
    await ctx.close(); return r;
  }
  try {
    const attendus = { pilule: /\+ Ajouter/, plein: /Ajouter au panier/, texte: /\+ Ajouter/ };
    for (const v of ["rond", "carre", "contour", "pilule", "panier", "plein", "texte"]) {
      const r = await vitrine(v, "", v === "pilule" ? "c69-57" : "");
      assert.equal(r.attr, v);
      if (attendus[v]) assert.match(r.texte, attendus[v], v + " : " + r.texte);
      if (v === "plein") assert.ok(r.largeur > 140, "pleine largeur : " + r.largeur);
      if (v === "rond" || v === "contour") assert.equal(r.rayon, "50%");
      if (v === "contour") assert.equal(r.fond, "rgba(0, 0, 0, 0)");
      assert.equal(r.panier, "1", v + " : le clic ajoute au panier");
      ok("variante « " + v + " » appliquée et le clic ajoute au panier");
    }
    let r = await vitrine(undefined, "pilule"); assert.equal(r.attr, "pilule"); ok("sans choix du commerçant : la variante de l'administrateur s'applique");
    r = await vitrine("rond", "pilule"); assert.equal(r.attr, "rond"); ok("le choix du commerçant passe avant celui de l'administrateur");
    r = await vitrine("<script>", ""); assert.equal(r.attr, null); ok("une valeur inconnue est ignorée");

    /* Gestion : choix et enregistrement */
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    let stocke = { modes: { meetup: true }, infos: { template_id: "c69-57" } }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async q => { const u = q.request().url(), rep = o => q.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Démo", secteur: "alimentation", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(q.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({}); });
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    const choix = await p.$$eval('[data-pick-key="bouton"]', x => x.map(e => e.getAttribute("data-pick")));
    assert.deepEqual(choix, ["", "rond", "carre", "contour", "pilule", "panier", "plein", "texte"]); ok("gestion : 8 choix (selon le modèle + 7 variantes) avec aperçu");
    await p.click('[data-pick-key="bouton"][data-pick="plein"]'); await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700);
    assert.equal(envois[envois.length - 1].infos.bouton_ajout, "plein"); assert.equal(envois[envois.length - 1].infos.template_id, "c69-57"); ok("gestion : le choix est enregistré sans toucher au modèle");
    await ctx.close();
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
