"use strict";
/* Test NAVIGATEUR V313 :
   1. « Me prévenir du retour » ne promet plus rien de faux : sur une variante épuisée, « Demander à être prévenu »
      ouvre un message prêt à envoyer à la boutique (produit + variante) ; sans contact de la boutique, pas de bouton.
   2. Néon : une seule barre de navigation (celle du bas), comme les autres modèles modernes. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const BASE = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
const img = c => "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="' + c + '"/></svg>');
const P = (id, nom, rayon, prix, c) => ({ id, nom, rayon, prix, stock: "disponible", contenu: { options: ["40", "41", "42", "43"].map(t => ({ id: t, nom: t, prix, stock: t === "43" ? "rupture" : "disponible" })),
  options_label: "Pointure", description: "Description de test.", media_gallery: [{ type: "image", url: img(c) }] } });
const CAT = JSON.parse(JSON.stringify(BASE));
CAT.categories = [{ id: "sneakers", nom: "Sneakers", position: 1 }, { id: "sweats", nom: "Sweats", position: 2 }, { id: "casquettes", nom: "Casquettes", position: 3 }];
CAT.produits = [P("p1", "Runner Orange", "sneakers", 129, "#f60"), P("p2", "Court Vert", "sneakers", 119, "#264"), P("p3", "Hoodie Noir", "sweats", 79, "#222"),
  P("p4", "Casquette Club", "casquettes", 35, "#333"), P("p5", "Court Blanc", "sneakers", 109, "#eee"), P("p6", "Hoodie Gris", "sweats", 79, "#999")];
Object.assign(CAT.reglages, { nom: "Maison Rivage", slogan: "Nouvelle collection", accroche: "Accroche du commerçant." });
Object.assign(CAT.reglages.infos, { hero_titre: "La rue,", hero_accent: "en couleur", pastilles: [{ b: "Livraison 24 h", s: "Partout en France" }, { b: "Retours", s: "30 jours" }, { b: "", s: "" }] });
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "c69-06", sansContact = false;
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, secteur: "mode" });
    if (sansContact) cat.reglages.contact = {};
    cat.produits[0].stock = "rupture"; cat.produits[0].contenu.options.forEach(o => { o.stock = "rupture"; });
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: "mode", template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const ouvrir = async t => { tpl = t; await p.goto(U + "index.html?boutique=t&_=" + t + sansContact); await p.waitForTimeout(1400); };
  try {
    for (const t of ["c69-06", "c69-91", "c69-61"]) {
      await ouvrir(t);
      await p.click("#grille .carte"); await p.waitForTimeout(400);
      const e = await p.evaluate(() => ({ btn: (document.querySelector("#fiche [data-me-prevenir]") || {}).textContent || "", aide: (document.querySelector("#fiche .fiche__prevenir-aide") || {}).textContent || "",
        ajout: !!document.querySelector("#fiche [data-ajouter-fiche]") }));
      assert.equal(e.btn, "Demander à être prévenu", t); assert.match(e.aide, /message prêt à envoyer à la boutique/); assert.equal(e.ajout, false);
      await p.evaluate(() => { window.__ouvert = []; window.open = u => { window.__ouvert.push(String(u)); return null; }; });
      await p.click("#fiche [data-me-prevenir]"); await p.waitForTimeout(200);
      const urls = await p.evaluate(() => window.__ouvert), corps = await p.evaluate(() => document.body.innerText);
      assert.equal(urls.length, 1); assert.match(decodeURIComponent(urls[0]), /^https:\/\/wa\.me\/33600000000\?text=.*« Runner Orange » est épuisé/);
      assert.ok(!/Nous vous préviendrons/.test(corps), t + " plus de fausse promesse");
    }
    ok("variante épuisée (classique, Enseigne, Néon) : « Demander à être prévenu » ouvre un message WhatsApp prêt avec le produit ; plus de « Nous vous préviendrons »");
    sansContact = true; await ouvrir("c69-06");
    await p.click("#grille .carte"); await p.waitForTimeout(400);
    assert.equal(await p.$("#fiche [data-me-prevenir]"), null); assert.equal(await p.$("#fiche .fiche__prevenir-aide"), null);
    assert.match(await p.textContent("#fiche .bandeau--alerte"), /épuisée/); ok("sans contact de la boutique : pas de bouton, seulement l'information « épuisée »");
    sansContact = false;
    for (const [t, attendu] of [["c69-61", "none"], ["c69-51", "flex"]]) {
      await ouvrir(t);
      const nav = await p.evaluate(() => ({ haut: document.querySelector(".mode-nav") ? getComputedStyle(document.querySelector(".mode-nav")).display : "absent", bas: getComputedStyle(document.querySelector(".onglets")).display }));
      if (attendu === "none") { assert.equal(nav.haut, "none", "Néon : barre du haut"); assert.notEqual(nav.bas, "none"); }
      else assert.notEqual(nav.haut, "none", "Streetwear inchangé");
    }
    ok("Néon : une seule barre de navigation (celle du bas) ; Streetwear inchangé");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
