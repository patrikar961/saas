"use strict";
/* Test NAVIGATEUR V308 : structure « Grande enseigne » (modèles Enseigne c69-91..100 et Enseigne Noir c69-101..110).
   Accueil : grande photo avec le titre du commerçant posé dessus, pastilles de catégories, carrousel de produits,
   tuiles photo par catégorie, garanties sous le catalogue. Fiche produit : photo bord à bord, tailles en grille,
   bouton « Ajouter au panier » toujours visible. Le panier fonctionne comme avant ; les autres modèles ne changent pas. */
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
const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "", sect = "mode";
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, secteur: sect });
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: sect, template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const ouvrir = async (t, s) => { tpl = t; sect = s || "mode"; await p.goto(U + "index.html?boutique=t&_=" + t); await p.waitForTimeout(1400); };
  const accueil = () => p.evaluate(() => { const q = s => document.querySelector(s), vis = e => !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0;
    const h1 = q(".st-hero__titre");
    return { zone: !!q("#stAccueil"), photo: !!q(".st-hero img.st-hero__fond"), titre: h1 ? h1.textContent : "", h1vis: vis(h1), heros: vis(q(".heros")), banniere: vis(q("#banniere")),
      puces: [...document.querySelectorAll(".st-puce")].map(x => x.textContent), rail: document.querySelectorAll(".st-mini").length, railTitre: (q("#stRailTitre") || {}).textContent || "",
      tuiles: [...document.querySelectorAll(".st-tuile span")].map(x => x.textContent), garanties: [...document.querySelectorAll("#stConfiance b")].map(x => x.textContent),
      ordre: !!q("#stConfiance") && !!(q("#catalogue").compareDocumentPosition(q("#stConfiance")) & 4), fond: getComputedStyle(document.body).backgroundColor,
      toucher: [...document.querySelectorAll(".st-puce, .st-btn, .st-lien")].filter(x => x.offsetParent).map(x => Math.round(Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width))),
      deborde: document.documentElement.scrollWidth > innerWidth + 1, emoji: (q("#filtres") || {}).textContent || "" }; });
  try {
    for (const [t, ton] of [["c69-91", "clair"], ["c69-101", "sombre"], ["c69-95", "clair"]]) {
      await ouvrir(t, t === "c69-95" ? "artisan" : "mode");
      const a = await accueil();
      assert.ok(a.zone && a.photo && a.h1vis, t + " grande photo titrée");
      assert.equal(a.titre, "La rue,en couleur", t + " titre du commerçant");
      assert.ok(!a.heros && !a.banniere, t + " ancien titre masqué");
      assert.deepEqual(a.puces, ["Tout", "Sneakers", "Sweats", "Casquettes"], t + " pastilles");
      assert.ok(a.rail >= 3 && a.railTitre === "À la une", t + " carrousel " + a.rail + " " + a.railTitre);
      assert.deepEqual(a.tuiles, ["Sneakers", "Sweats", "Casquettes"], t + " tuiles");
      assert.deepEqual(a.garanties.slice(0, 2), ["Livraison 24 h", "Retours"], t + " garanties = pastilles");
      assert.ok(a.ordre, t + " garanties sous le catalogue");
      assert.ok(ton === "clair" ? lum(a.fond) > 240 : lum(a.fond) < 15, t + " fond " + a.fond);
      assert.ok(a.toucher.length >= 6 && a.toucher.every(h => h >= 44), t + " toucher " + a.toucher);
      assert.equal(a.deborde, false, t + " déborde");
      assert.ok(!/[✦🛒]/u.test(a.emoji), t + " filtres sans pictogrammes");
    }
    ok("accueil Grande enseigne (clair, sombre, autre activité) : grande photo titrée, pastilles, carrousel « À la une », tuiles par catégorie, garanties sous le catalogue, 44 px, sans débordement");
    await ouvrir("c69-91");
    await p.click('.st-tuile[data-filtre="sweats"]'); await p.waitForTimeout(500);
    const f = await p.evaluate(() => ({ noms: [...document.querySelectorAll("#grille .carte .carte__nom")].map(x => x.textContent), presse: (document.querySelector('.st-puce[aria-pressed="true"]') || {}).textContent,
      haut: Math.round(document.getElementById("catalogue").getBoundingClientRect().top) }));
    assert.deepEqual(f.noms.sort(), ["Hoodie Gris", "Hoodie Noir"]); assert.equal(f.presse, "Sweats"); assert.ok(f.haut < 300, "défile jusqu'au catalogue " + f.haut);
    ok("une tuile de catégorie filtre le catalogue, allume la bonne pastille et emmène au catalogue");
    await p.click('.st-puce[data-filtre=""]'); await p.waitForTimeout(400);
    assert.equal(await p.$$eval("#grille .carte", x => x.length), 6); ok("« Tout » remet tout le catalogue");
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click(".st-mini >> nth=1"); await p.waitForTimeout(600);
    const fi = await p.evaluate(() => { const g = document.querySelector("#fiche .btn__groupe"), v = document.querySelector("#fiche .fiche__visuel");
      return { nom: (document.querySelector("#fiche .fiche__nom") || {}).textContent, sticky: g ? getComputedStyle(g).position : "", prixCache: [...document.querySelectorAll("#fiche .option__prix")].every(x => getComputedStyle(x).display === "none"),
        texte: [...document.querySelectorAll("#fiche .option")].map(x => x.textContent), barre: getComputedStyle(document.querySelector("#fiche .option--rupture")).textDecorationLine,
        large: v ? Math.round(v.getBoundingClientRect().width) : 0, rayon: v ? getComputedStyle(v).borderTopLeftRadius : "", deborde: document.documentElement.scrollWidth > innerWidth + 1 }; });
    assert.equal(fi.nom, "Court Vert"); assert.equal(fi.sticky, "sticky"); assert.ok(fi.prixCache, "prix identique masqué sur les tailles");
    assert.equal(fi.texte[0], "40 · 119,00 €", "texte lu par les lecteurs d'écran inchangé"); assert.equal(fi.barre, "line-through");
    assert.equal(fi.large, 390); assert.equal(fi.rayon, "0px"); assert.equal(fi.deborde, false);
    ok("fiche : ouverte depuis le carrousel, photo bord à bord, tailles en grille (épuisée barrée, prix unique masqué), bouton toujours visible");
    await p.click("#fiche [data-option='41']"); await p.click("#fiche [data-ajouter-fiche]"); await p.waitForTimeout(500);
    assert.equal(await p.textContent("#pastillePanier"), "1"); ok("l'ajout au panier fonctionne comme avant");
    await ouvrir("c69-61"); let a = await accueil(); assert.equal(a.zone, false); assert.equal(a.heros, true); ok("Néon inchangé (pas de structure Grande enseigne)");
    await ouvrir("c69-06", "cafe"); a = await accueil(); assert.equal(a.zone, false); assert.equal(a.heros, true);
    await p.click("#grille .carte"); await p.waitForTimeout(500);
    const vis = await p.evaluate(() => getComputedStyle(document.querySelector("#fiche .option__prix")).display);
    assert.notEqual(vis, "none"); ok("modèle classique inchangé : accueil habituel, prix affiché sur chaque variante");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
