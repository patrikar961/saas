"use strict";
/* Test NAVIGATEUR V291 — modèle Néon sur téléphone (375 px), textes réels de la boutique d'exemple Café Lumière :
   grand titre jamais coupé, recherche et panier à côté du nom malgré un long slogan, titre court inchangé.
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
function catalogue(tpl, accent) {
  const c = JSON.parse(JSON.stringify(CAT)); c.reglages.nom = "Café Lumière"; c.reglages.slogan = "Torréfié avec amour, servi avec le sourire";
  Object.assign(c.reglages.infos, { secteur: "cafe", template_id: tpl, hero_titre: "Le goût du bon", hero_accent: accent });
  return c;
}
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function vitrine(tpl, accent) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "cafe", nom: "Café Lumière", secteur: "cafe", template_id: tpl }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(catalogue(tpl, accent));
      return r.abort(); });
    await p.goto(U + "index.html?boutique=cafe"); await p.waitForTimeout(2500);
    const m = await p.evaluate(() => { const em = document.querySelector("#herosTitre em"), o = document.querySelector(".tete__outils").getBoundingClientRect(), mq = document.querySelector(".marque").getBoundingClientRect();
      const r = em.getBoundingClientRect(), mots = em.textContent.split(/\s+/).filter(Boolean), s = document.createElement("span");
      s.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit;text-transform:inherit"; em.appendChild(s);
      const larg = Math.max(...mots.map(w => { s.textContent = w; return s.getBoundingClientRect().width; })); em.removeChild(s);
      return { style: document.documentElement.getAttribute("data-template-style"), taille: parseFloat(getComputedStyle(em).fontSize), larg, place: em.clientWidth, droite: r.right, vw: innerWidth, outils: o.top, marque: mq.top, outilsDroite: o.right }; });
    await ctx.close(); return m;
  }
  try {
    const a = await vitrine("c69-62", "commence ici");
    assert.equal(a.style, "neon");
    assert.ok(a.larg <= a.place, "mot plus large que la place : " + a.larg + " > " + a.place); assert.ok(a.taille >= 60 && a.taille < 90, "taille " + a.taille);
    ok("Néon, « COMMENCE ICI » sur 375 px : le mot le plus long tient (taille réduite juste ce qu'il faut : " + a.taille + " px)");
    assert.ok(Math.abs(a.outils - a.marque) < 12, "outils " + a.outils + " / marque " + a.marque); assert.ok(a.outilsDroite <= a.vw);
    ok("long slogan : la recherche et le panier restent à côté du nom");
    const c = await vitrine("c69-62", "ici");
    assert.equal(c.taille, 90); ok("titre court (« ICI ») : taille d'origine inchangée (90 px)");
    const sw = await vitrine("c69-51", "commence ici");
    assert.equal(sw.style, null); assert.equal(sw.taille, 52.5); ok("modèle Streetwear : inchangé");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
