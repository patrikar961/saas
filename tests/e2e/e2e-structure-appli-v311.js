"use strict";
/* Test NAVIGATEUR V311 : structure « Appli rapide » (c69-151..160, clair) et « Appli Nuit » (c69-161..170, sombre).
   Recherche en premier (ouvre la recherche habituelle), carte de la boutique avec le mode de réception choisi dès
   l'accueil (repris à la commande), frais réels, rayons en vignettes, pastilles en tuiles, carte en liste,
   barre panier flottante seulement sur la page boutique. Rien d'inventé. */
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
CAT.reglages.modes_publics = { meetup: true, livraison: true, envoi: false }; CAT.reglages.modes = CAT.reglages.modes_publics;
CAT.reglages.livraison = Object.assign({}, CAT.reglages.livraison, { frais: 3, gratuiteAPartirDe: 30, minimum: 0, zone: "Marseille centre" });
Object.assign(CAT.reglages, { nom: "Maison Rivage", slogan: "Nouvelle collection", accroche: "Accroche du commerçant." });
Object.assign(CAT.reglages.infos, { hero_titre: "La rue,", hero_accent: "en couleur", pastilles: [{ b: "Livraison 24 h", s: "Partout en France" }, { b: "Retours", s: "30 jours" }, { b: "", s: "" }] });
const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "", sect = "cafe";
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, secteur: sect });
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: sect, template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const ouvrir = async (t, s) => { tpl = t; sect = s || "cafe"; await p.goto(U + "index.html?boutique=t&_=" + t); await p.waitForTimeout(1400); };
  const etat = () => p.evaluate(() => { const q = s => document.querySelector(s), c = [...document.querySelectorAll("#grille .carte")];
    const bar = q("#apPanier");
    return { zone: !!q("#apAccueil"), recherche: (q(".ap-recherche") || {}).textContent || "", nom: (q(".ap-carte__nom") || {}).textContent || "",
      infos: [...document.querySelectorAll(".ap-carte__infos")].map(x => x.textContent), modes: [...document.querySelectorAll("[data-ap-mode]")].map(x => x.textContent + (x.getAttribute("aria-pressed") === "true" ? "*" : "")),
      rayons: [...document.querySelectorAll(".ap-rayon")].map(x => x.textContent), tuiles: [...document.querySelectorAll(".ap-tuile b")].map(x => x.textContent),
      heros: getComputedStyle(q(".heros")).display, fond: getComputedStyle(document.body).backgroundColor,
      liste: c.length > 1 ? [Math.round(c[0].getBoundingClientRect().left), Math.round(c[1].getBoundingClientRect().left), Math.round(c[0].getBoundingClientRect().width)] : [],
      photoDroite: c[0] ? q("#grille .carte__media").getBoundingClientRect().left > q("#grille .carte__corps").getBoundingClientRect().left : false,
      barre: bar ? { vis: getComputedStyle(bar).display !== "none", txt: bar.textContent } : null,
      toucher: [...document.querySelectorAll(".ap-recherche, .ap-mode, .puce, .mini-plus")].filter(x => x.offsetParent).map(x => Math.round(Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width))),
      deborde: document.documentElement.scrollWidth > innerWidth + 1 }; });
  try {
    for (const [t, ton] of [["c69-152", "clair"], ["c69-162", "sombre"], ["c69-157", "clair"]]) {
      await ouvrir(t, t === "c69-157" ? "grocery" : "cafe");
      const e = await etat();
      assert.ok(e.zone, t + " accueil Appli"); assert.equal(e.heros, "none");
      assert.equal(e.recherche, "Rechercher chez Maison Rivage…"); assert.equal(e.nom, "Maison Rivage");
      assert.deepEqual(e.infos, ["Livraison 3,00 € · offerte dès 30,00 €", "Marseille centre"], t + " infos réelles " + e.infos);
      assert.equal(e.modes.length, 2); assert.ok(e.modes.some(x => /Livraison/.test(x)) && e.modes.some(x => /Meet-up/.test(x)) && e.modes.filter(x => x.endsWith("*")).length === 1, t + " modes " + e.modes);
      assert.deepEqual(e.rayons, ["Sneakers", "Sweats", "Casquettes"]); assert.deepEqual(e.tuiles.slice(0, 2), ["Livraison 24 h", "Retours"]);
      assert.ok(e.liste[0] === e.liste[1] && e.liste[2] > 330, t + " carte en liste " + e.liste); assert.ok(e.photoDroite, t + " photo à droite");
      assert.equal(e.barre, null, t + " pas de barre panier vide");
      assert.ok(ton === "clair" ? lum(e.fond) > 235 : lum(e.fond) < 30, t + " fond " + e.fond);
      assert.ok(e.toucher.length >= 6 && e.toucher.every(h => h >= 44), t + " toucher " + e.toucher);
      assert.equal(e.deborde, false, t + " déborde");
    }
    ok("Appli, Appli Nuit, autre activité : recherche, carte avec frais réels et modes de réception, rayons, tuiles, carte en liste photo à droite, 44 px");
    await ouvrir("c69-152");
    await p.click(".ap-recherche"); await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => !document.getElementById("zoneRecherche").hidden && document.activeElement.id === "recherche"), true);
    ok("la barre de recherche ouvre la recherche habituelle, prête à écrire");
    const autre = await p.evaluate(() => { const b = [...document.querySelectorAll("[data-ap-mode]")].find(x => x.getAttribute("aria-pressed") !== "true"); return b.getAttribute("data-ap-mode"); });
    await p.click('[data-ap-mode="' + autre + '"]');
    assert.equal(await p.getAttribute('[data-ap-mode="' + autre + '"]', "aria-pressed"), "true");
    await p.click('#grille .carte'); await p.waitForTimeout(400); await p.click('#fiche [data-ajouter-fiche]'); await p.waitForTimeout(300); await p.click('.onglet[data-aller="boutique"]'); await p.waitForTimeout(500);
    let e = await etat(); assert.ok(e.barre && e.barre.vis && /^1Voir le panier.*€$/.test(e.barre.txt), "barre " + JSON.stringify(e.barre));
    ok("après un ajout : barre panier flottante avec le nombre d'articles et le total");
    await p.click("#apPanier"); await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => document.querySelector('[data-vue="panier"]').classList.contains("actif")), true);
    assert.equal(await p.evaluate(() => { const b = document.getElementById("apPanier"); return !b || getComputedStyle(b).display === "none"; }), true);
    ok("la barre ouvre le panier et disparaît hors de la page boutique");
    const cmd = await p.$("[data-aller='commander'], [data-commander]");
    if (cmd) { await cmd.click(); await p.waitForTimeout(600);
      const choisi = await p.evaluate(() => (document.querySelector('[data-mode][aria-pressed="true"]') || {}).getAttribute ? document.querySelector('[data-mode][aria-pressed="true"]').getAttribute("data-mode") : "");
      assert.equal(choisi, autre, "mode repris à la commande"); ok("le mode de réception choisi à l'accueil est repris à la commande"); }
    else console.log("NON VÉRIFIÉ — bouton « Commander » introuvable dans le panier de test");
    await ouvrir("c69-131"); e = await etat(); assert.equal(e.zone, false); assert.equal(e.barre, null); ok("Éditorial inchangé (pas de bloc Appli)");
    await ouvrir("c69-06"); e = await etat(); assert.equal(e.zone, false); assert.notEqual(e.heros, "none"); ok("modèle classique inchangé");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
