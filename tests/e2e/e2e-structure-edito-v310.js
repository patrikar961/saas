"use strict";
/* Test NAVIGATEUR V310 : structure « Éditorial » (c69-131..140, clair) et « Éditorial Nuit » (c69-141..150, sombre).
   Titre à empattements (titre du commerçant), grande photo d'ambiance avec le produit mis en avant (ouvre sa fiche),
   texte de la maison (l'accroche), catalogue aéré en quinconce, un vrai avis client en citation — rien d'inventé. */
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
CAT.avis = [{ note: 5, texte: "Très belle qualité, et un petit mot glissé dans le colis.", auteur: "Camille" }, { note: 2, texte: "Livraison un peu lente mais produit correct.", auteur: "Paul" }];
Object.assign(CAT.reglages, { nom: "Maison Rivage", slogan: "Nouvelle collection", accroche: "Accroche du commerçant." });
Object.assign(CAT.reglages.infos, { hero_titre: "La rue,", hero_accent: "en couleur", pastilles: [{ b: "Livraison 24 h", s: "Partout en France" }, { b: "Retours", s: "30 jours" }, { b: "", s: "" }] });
const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "", sect = "mode", sansTexte = false;
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, secteur: sect });
    if (sansTexte) { cat.reglages.accroche = ""; cat.avis = []; }
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: sect, template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const ouvrir = async (t, s) => { tpl = t; sect = s || "mode"; await p.goto(U + "index.html?boutique=t&_=" + t + sansTexte); await p.waitForTimeout(1400); };
  const etat = () => p.evaluate(() => { const q = s => document.querySelector(s), h1 = q(".ed-titre");
    const c = [...document.querySelectorAll("#grille .carte")];
    return { zone: !!q("#edAccueil"), titre: h1 ? h1.textContent : "", police: h1 ? getComputedStyle(h1).fontFamily : "", italique: q(".ed-titre em") ? getComputedStyle(q(".ed-titre em")).fontStyle : "",
      photo: !!q(".ed-look__photo"), vedette: (q(".ed-look__nom") || {}).textContent || "", histoire: (q(".ed-histoire__texte") || {}).textContent || "",
      avis: (q(".ed-avis__texte") || {}).textContent || "", auteur: (q(".ed-avis__auteur") || {}).textContent || "", ordre: !!q("#edAvis") && !!(q("#catalogue").compareDocumentPosition(q("#edAvis")) & 4),
      heros: getComputedStyle(q(".heros")).display, fond: getComputedStyle(document.body).backgroundColor,
      decale: c.length > 1 ? Math.round(c[1].getBoundingClientRect().top - c[0].getBoundingClientRect().top) : 0, ratio: c[0] ? Math.round(100 * q("#grille .carte__media").getBoundingClientRect().height / q("#grille .carte__media").getBoundingClientRect().width) : 0,
      toucher: [...document.querySelectorAll(".ed-look__produit, .ed-lien, .puce")].filter(x => x.offsetParent).map(x => Math.round(Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width))),
      deborde: document.documentElement.scrollWidth > innerWidth + 1 }; });
  try {
    for (const [t, ton] of [["c69-131", "clair"], ["c69-141", "sombre"], ["c69-138", "clair"]]) {
      await ouvrir(t, t === "c69-138" ? "tech" : "mode");
      const e = await etat();
      assert.ok(e.zone && e.photo, t + " accueil Éditorial"); assert.equal(e.heros, "none", t + " ancien titre masqué");
      assert.equal(e.titre, "La rue, en couleur"); assert.match(e.police, /Crimson|Cardo|Georgia|serif/); assert.equal(e.italique, "italic");
      assert.equal(e.vedette, "Runner Orange", t + " produit mis en avant");
      assert.equal(e.histoire, "Accroche du commerçant.");
      assert.equal(e.avis, "« Très belle qualité, et un petit mot glissé dans le colis. »", t + " seul un bon avis réel est cité"); assert.equal(e.auteur, "Camille"); assert.ok(e.ordre);
      assert.ok(ton === "clair" ? lum(e.fond) > 220 : lum(e.fond) < 30, t + " fond " + e.fond);
      assert.ok(e.decale >= 30, t + " quinconce " + e.decale); assert.equal(e.ratio, 133, t + " photos verticales");
      assert.ok(e.toucher.length >= 4 && e.toucher.every(h => h >= 44), t + " toucher " + e.toucher);
      assert.equal(e.deborde, false, t + " déborde");
    }
    ok("Éditorial, Éditorial Nuit, autre activité : titre à empattements, photo d'ambiance, produit en avant, texte de la maison, avis réel en citation, catalogue en quinconce");
    await ouvrir("c69-131"); await p.click(".ed-look__produit"); await p.waitForTimeout(500);
    assert.equal(await p.textContent("#fiche .fiche__nom"), "Runner Orange"); await p.click("#fiche [data-ajouter-fiche]"); await p.waitForTimeout(400);
    assert.equal(await p.textContent("#pastillePanier"), "1"); ok("le produit mis en avant ouvre sa fiche ; l'ajout au panier fonctionne comme avant");
    sansTexte = true; await ouvrir("c69-131"); let e = await etat();
    assert.equal(e.histoire, ""); assert.equal(e.avis, ""); assert.ok(e.zone); ok("sans accroche ni avis : aucun bloc vide ni texte inventé");
    sansTexte = false; await ouvrir("c69-111"); e = await etat(); assert.equal(e.zone, false); ok("Drop inchangé (pas de bloc Éditorial)");
    await ouvrir("c69-06", "cafe"); e = await etat(); assert.equal(e.zone, false); assert.notEqual(e.heros, "none"); ok("modèle classique inchangé");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
