"use strict";
/* Test NAVIGATEUR V309 : structure « Drop » (c69-111..120, sombre) et « Drop Blanc » (c69-121..130, clair).
   Une sortie = un produit dont la date d'arrivage est dans le futur : il n'est pas vendu, il est annoncé en tête
   (grande photo, compte à rebours en direct, « Me prévenir » = message prêt à envoyer à la boutique) et dans
   « Sorties à venir ». Sans sortie : grande photo titrée avec le titre du commerçant, sans compte à rebours. */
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
const jour = n => { const d = new Date(Date.now() + n * 86400000); const p = x => (x < 10 ? "0" : "") + x; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const CAT = JSON.parse(JSON.stringify(BASE));
CAT.categories = [{ id: "sneakers", nom: "Sneakers", position: 1 }, { id: "sweats", nom: "Sweats", position: 2 }, { id: "casquettes", nom: "Casquettes", position: 3 }];
CAT.produits = [P("p1", "Runner Orange", "sneakers", 129, "#f60"), P("p2", "Court Vert", "sneakers", 119, "#264"), P("p3", "Hoodie Noir", "sweats", 79, "#222"),
  P("p4", "Casquette Club", "casquettes", 35, "#333"), P("p5", "Court Blanc", "sneakers", 109, "#eee"), P("p6", "Hoodie Gris", "sweats", 79, "#999")];
Object.assign(CAT.reglages, { nom: "Maison Rivage", slogan: "Nouvelle collection", accroche: "Accroche du commerçant." });
Object.assign(CAT.reglages.infos, { hero_titre: "La rue,", hero_accent: "en couleur", pastilles: [{ b: "Livraison 24 h", s: "Partout en France" }, { b: "Retours", s: "30 jours" }, { b: "", s: "" }] });
const A = (id, nom, n, c) => { const x = P(id, nom, "sneakers", 149, c); x.contenu.arrivage_date = jour(n); return x; };
const SORTIES = [A("s2", "Ember Low", 6, "#f60"), A("s1", "Acid Runner", 3, "#9f0"), A("s3", "Ghost Court", 10, "#ddd")];
const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "", sect = "mode", avecSorties = true;
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, secteur: sect });
    if (avecSorties) cat.produits = SORTIES.concat(cat.produits);
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: sect, template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const ouvrir = async (t, s) => { tpl = t; sect = s || "mode"; await p.goto(U + "index.html?boutique=t&_=" + t + avecSorties); await p.waitForTimeout(1400); };
  const etat = () => p.evaluate(() => { const q = s => document.querySelector(s);
    return { zone: !!q("#dpAccueil"), ruban: (q(".dp-ruban") || {}).getAttribute ? q(".dp-ruban").getAttribute("aria-label") : "", titre: (q(".dp-hero__titre") || {}).textContent || "",
      oeil: (q(".dp-hero__oeil") || {}).textContent || "", compte: [...document.querySelectorAll("#dpCompte b")].map(x => x.textContent), bouton: (q(".dp-btn") || {}).textContent || "",
      sorties: [...document.querySelectorAll(".dp-carte__nom")].map(x => x.textContent), grille: [...document.querySelectorAll("#grille .carte__nom")].map(x => x.textContent),
      heros: getComputedStyle(q(".heros")).display, fond: getComputedStyle(document.body).backgroundColor,
      toucher: [...document.querySelectorAll(".dp-btn, .dp-carte__btn, .puce")].filter(x => x.offsetParent).map(x => Math.round(Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width))),
      deborde: document.documentElement.scrollWidth > innerWidth + 1 }; });
  try {
    for (const [t, ton] of [["c69-111", "sombre"], ["c69-121", "clair"], ["c69-117", "sombre"]]) {
      await ouvrir(t, t === "c69-117" ? "tech" : "mode");
      const e = await etat();
      assert.ok(e.zone, t + " bloc Drop"); assert.equal(e.heros, "none", t + " ancien titre masqué");
      assert.equal(e.titre, "Acid Runner", t + " la sortie la plus proche en tête");
      assert.match(e.oeil, /^Prochaine sortie · /); assert.match(e.ruban, /^Prochaine sortie : /);
      assert.equal(e.compte.length, 4); assert.ok(["02", "03"].includes(e.compte[0]), t + " jours " + e.compte);
      assert.equal(e.bouton, "Me prévenir de la sortie");
      assert.deepEqual(e.sorties, ["Acid Runner", "Ember Low", "Ghost Court"], t + " sorties triées par date");
      assert.ok(!e.grille.some(x => ["Acid Runner", "Ember Low", "Ghost Court"].includes(x)) && e.grille.length === 6, t + " les sorties ne sont pas en vente " + e.grille);
      assert.ok(ton === "sombre" ? lum(e.fond) < 20 : lum(e.fond) > 235, t + " fond " + e.fond);
      assert.ok(e.toucher.length >= 6 && e.toucher.every(h => h >= 44), t + " toucher " + e.toucher);
      assert.equal(e.deborde, false, t + " déborde");
    }
    ok("Drop, Drop Blanc, autre activité : sortie la plus proche en tête avec compte à rebours, sorties à venir triées, pas en vente, 44 px, sans débordement");
    const s1 = (await etat()).compte[3]; await p.waitForTimeout(1300); const s2 = (await etat()).compte[3];
    assert.notEqual(s1, s2); ok("le compte à rebours avance en direct");
    await p.evaluate(() => { window.__ouvert = []; window.open = u => { window.__ouvert.push(String(u)); return null; }; });
    await p.click(".dp-btn"); await p.click(".dp-carte__btn >> nth=2"); await p.waitForTimeout(200);
    const urls = await p.evaluate(() => window.__ouvert);
    assert.equal(urls.length, 2); assert.match(decodeURIComponent(urls[0]), /^https:\/\/wa\.me\/33600000000\?text=.*Acid Runner/); assert.match(decodeURIComponent(urls[1]), /Ghost Court/);
    ok("« Me prévenir » ouvre un message WhatsApp prêt à envoyer à la boutique, pour la bonne sortie");
    await p.click("#grille .carte"); await p.waitForTimeout(500);
    await p.click("#fiche [data-ajouter-fiche]"); await p.waitForTimeout(400);
    assert.equal(await p.textContent("#pastillePanier"), "1"); ok("l'ajout au panier fonctionne comme avant");
    avecSorties = false; await ouvrir("c69-111");
    let e = await etat();
    assert.equal(e.titre, "La rue,en couleur"); assert.equal(e.compte.length, 0); assert.equal(e.bouton, "Voir la boutique"); assert.deepEqual(e.sorties, []);
    assert.equal(e.oeil, "Nouvelle collection"); assert.equal(e.deborde, false);
    ok("sans sortie prévue : grande photo titrée avec le titre du commerçant, sans compte à rebours ni fausse sortie");
    await ouvrir("c69-91"); e = await etat(); assert.equal(e.zone, false); ok("Enseigne inchangé (pas de bloc Drop)");
    avecSorties = true; await ouvrir("c69-06", "cafe"); e = await etat(); assert.equal(e.zone, false); assert.notEqual(e.heros, "none");
    assert.equal(e.grille.length, 9, "modèle classique : produits datés toujours affichés comme avant"); ok("modèle classique inchangé");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
