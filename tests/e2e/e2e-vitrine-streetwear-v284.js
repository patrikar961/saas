"use strict";
/* Test NAVIGATEUR V284 — vitrine Streetwear (c69-51), catalogue au format réel anonymisé.
   1. Cartes produit sur téléphone : « À partir de », le prix et « 6 pointures » restent dans leur carte.
   2. Écran de chargement : à la visite suivante, il prend tout de suite le fond du modèle (sombre),
      au lieu de montrer d'abord les couleurs du studio (fond clair) puis de passer au noir. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, "donnees", "catalogue-streetwear-v283.json"), "utf8"));
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const RESOLVE = { boutique: { slug: "boutique-test-69", nom: "Boutique Test 69", secteur: "mode", template_id: "c69-51", theme: "nuit-cafe", bouton_ajout: "plein",
  prechargeur: { actif: true, style: "rebond", forme: "arrondi", taille_logo: 150, taille: 100, couleur: "", fond: "", nom: false } }, runtime_ready: true };
const clair = rgb => { const m = rgb.match(/\d+/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000 > 148; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => { const u = r.request().url(); const rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) { await new Promise(x => setTimeout(x, 1200)); return rep(RESOLVE); }
      if (u.includes("tenant-storefront-api")) { const c = JSON.parse(r.request().postData() || "{}"); await new Promise(x => setTimeout(x, 300)); return rep(c.action === "catalogue" ? CAT : { ok: true }); }
      return r.abort(); });
    const page = U + "index.html?boutique=boutique-test-69";
    await p.goto(page); await p.waitForTimeout(3500);
    /* 1. Cartes */
    const cartes = await p.$$eval("#grille .carte", cs => cs.map(c => { const r = c.getBoundingClientRect();
      const dep = [...c.querySelectorAll(".carte__ligne, .carte__ligne *")].some(e => { const x = e.getBoundingClientRect(); return x.width && (x.right > r.right + 1 || x.left < r.left - 1); });
      return { dep, prix: c.querySelector(".prix").textContent, info: (c.querySelector(".carte__info") || {}).textContent }; }));
    assert.ok(cartes.length === 4, JSON.stringify(cartes));
    assert.ok(cartes.every(c => !c.dep), JSON.stringify(cartes)); ok("cartes sur téléphone : prix et nombre de tailles restent dans la carte (plus de chevauchement)");
    assert.equal(cartes[0].prix, "À partir de 70,00 €"); assert.equal(cartes[0].info, "6 pointures"); ok("textes inchangés : « À partir de 70,00 € », « 6 pointures »");
    const tailles = await p.$eval("#grille .carte .prix__prefixe", e => [parseFloat(getComputedStyle(e).fontSize), parseFloat(getComputedStyle(e.parentNode).fontSize)]);
    assert.ok(tailles[0] < tailles[1]); ok("« À partir de » en petit au-dessus du prix");
    /* 2. Écran de chargement, visite suivante */
    const releves = [];
    await p.goto(page, { waitUntil: "commit" });
    for (let i = 0; i < 6; i++) { await p.waitForTimeout(150); const v = await p.evaluate(() => { const e = document.getElementById("chargeEcran"); return e && !e.classList.contains("fini") ? getComputedStyle(e).backgroundColor : null; }).catch(() => null); if (v) releves.push(v); }
    assert.ok(releves.length >= 3, "écran de chargement relevé " + releves.length + " fois");
    assert.ok(releves.every(v => !clair(v)), "fond clair vu : " + releves.join(" | ")); ok("visite suivante : écran de chargement sombre dès le début (plus de passage du clair au noir)");
    await p.waitForTimeout(3000);
    assert.equal(await p.evaluate(() => document.documentElement.getAttribute("data-template-id")), "c69-51");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("modèle bien appliqué ensuite, aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
