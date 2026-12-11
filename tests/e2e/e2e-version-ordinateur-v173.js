"use strict";
/* V173 — version ordinateur de la vitrine (démo locale) :
   à 1440 px : onglets dans l'en-tête, catalogue sur 4 ou 2 colonnes selon la présentation,
   fiche produit en deux colonnes, panier et commande en deux colonnes, commande complète passée ;
   redimensionnement : la barre revient en bas sous 1024 px ;
   téléphone : barre en bas, une seule colonne, aucun style ordinateur appliqué. */
const assert = require("assert");
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const DOCS = path.join(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const colonnes = (p, sel) => p.evaluate(s => {
  const e = document.querySelector(s); if (!e) return -1;
  const cs = getComputedStyle(e); if (cs.display !== "grid") return 1;
  return cs.gridTemplateColumns.split(" ").filter(Boolean).length;
}, sel);
const rect = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);

(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    /* ---------------- Ordinateur ---------------- */
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const p = await ctx.newPage(); const erreurs = [];
    p.on("pageerror", e => erreurs.push(e.message)); p.on("dialog", d => d.accept());
    const Q = "?mode=local&boutique=ordi-v173";
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1800); await fermerAccueil();

    const nav = await p.evaluate(() => {
      const n = document.querySelector("nav.onglets"); const t = document.querySelector("header.tete");
      return { dansTete: n.parentNode === t, avantOutils: n.nextElementSibling && n.nextElementSibling.classList.contains("tete__outils"),
        position: getComputedStyle(n).position, ecran: document.documentElement.getAttribute("data-ecran") };
    });
    assert.ok(nav.dansTete && nav.avantOutils, "onglets dans l'en-tête, avant les outils");
    assert.strictEqual(nav.position, "static"); assert.strictEqual(nav.ecran, "ordinateur");
    ok("ordinateur : les onglets sont dans l'en-tête, plus de barre fixée en bas");

    const page = await rect(p, "#contenu");
    assert.ok(page.w > 1100 && page.w <= 1200, "largeur utile " + page.w); ok("ordinateur : page de " + page.w + " px au lieu de 640");

    /* Catalogue : 2 colonnes pour la carte « menu » du café, 4 pour une grille simple. */
    assert.strictEqual(await colonnes(p, "#grille"), 2); ok("catalogue en liste (café) : 2 colonnes");
    await p.evaluate(() => { const h = document.documentElement; h.setAttribute("data-storefront", "tech"); h.setAttribute("data-storefront-card", "tech"); h.setAttribute("data-catalog-layout", "grid"); });
    assert.strictEqual(await colonnes(p, "#grille"), 4); ok("catalogue en grille : 4 colonnes");
    await p.reload(); await p.waitForTimeout(1500); await fermerAccueil();

    /* Les onglets de l'en-tête naviguent toujours. */
    await p.click("header.tete .onglet[data-aller='avis']"); await p.waitForTimeout(500);
    assert.ok(await p.evaluate(() => document.querySelector('.vue[data-vue="avis"]').classList.contains("actif")));
    assert.ok(await p.evaluate(() => document.querySelector("header.tete .onglet[data-aller='avis']").classList.contains("actif")));
    await p.click("header.tete .onglet[data-aller='boutique']"); await p.waitForTimeout(500);
    ok("les onglets de l'en-tête changent bien de vue et s'allument");

    /* Fiche produit : visuel à gauche, achat à droite. */
    await p.evaluate(() => document.querySelector("#grille .carte").click()); await p.waitForTimeout(700);
    assert.strictEqual(await colonnes(p, "#fiche"), 2);
    const vis = await rect(p, "#fiche > .fiche__visuel, #fiche > .fiche-carrousel"), nom = await rect(p, "#fiche .fiche__nom"), btn = await rect(p, "[data-ajouter-fiche], [data-reserver], [data-me-prevenir]");
    assert.ok(vis && nom && btn && vis.x + vis.w <= nom.x && btn.x >= nom.x - 1, "visuel à gauche, nom et bouton à droite");
    assert.ok(Math.abs(vis.y - nom.y) < 40, "visuel et nom à la même hauteur");
    ok("fiche produit : visuel à gauche, nom, prix et bouton à droite");
    await p.evaluate(() => { const x = document.querySelector("[data-ajouter-fiche]"); if (x) x.click(); }); await p.waitForTimeout(300);

    /* Panier : lignes à gauche, total et bouton à droite. */
    await p.goto(U + "index.html" + Q); await p.reload(); await p.waitForTimeout(1600); await fermerAccueil();
    for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(120); }
    await p.evaluate(() => { location.hash = "#/panier"; }); await p.waitForTimeout(800);
    assert.strictEqual(await colonnes(p, "#panierContenu .cmd-grille"), 2);
    const lg = await rect(p, "#panierContenu .ligne"), tot = await rect(p, "#panierContenu .cmd-col--recap .totaux");
    assert.ok(lg.x + lg.w <= tot.x, "lignes à gauche du total"); ok("panier : articles à gauche, total et bouton à droite");

    /* Commande : saisie à gauche, récapitulatif et confirmation à droite, puis commande passée. */
    await p.click("#panierContenu [data-aller='commander']"); await p.waitForTimeout(800); await fermerAccueil();
    assert.strictEqual(await colonnes(p, "#commandeContenu .cmd-grille"), 2);
    const champ = await rect(p, "#cNom"), conf = await rect(p, "[data-envoyer-commande]");
    assert.ok(champ.x + champ.w <= conf.x && conf.y < 900 * 3, "champ à gauche, confirmation à droite");
    assert.ok(await p.evaluate(() => !!document.querySelector(".cmd-col--recap [data-envoyer-commande]") && !!document.querySelector(".cmd-col--infos #cTel")));
    ok("commande : coordonnées à gauche, total et confirmation à droite");
    await p.evaluate(() => { const m = document.querySelector('[data-mode="meetup"]'); if (m) m.click(); }); await p.waitForTimeout(300);
    await p.fill("#cNom", "Client Ordinateur"); await p.fill("#cTel", "0611223344");
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); });
    const avant = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("corner69.commandes.demo") || "{}")).length);
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1600);
    const apres = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("corner69.commandes.demo") || "{}")).length);
    assert.strictEqual(apres, avant + 1, "une commande enregistrée"); ok("commande complète passée sur ordinateur");

    /* Messages : en bas à droite, largeur fixe. */
    const msg = await p.evaluate(() => { const m = document.getElementById("messages"); const cs = getComputedStyle(m); return { w: m.getBoundingClientRect().width, right: cs.right }; });
    assert.ok(msg.w <= 380 && msg.right === "24px"); ok("messages en bas à droite, sans couvrir toute la largeur");

    /* Redimensionnement : sous 1024 px, la barre revient en bas, à sa place. */
    await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(300);
    const retour = await p.evaluate(() => { const n = document.querySelector("nav.onglets"); return { tete: n.parentNode.tagName, pos: getComputedStyle(n).position, ecran: document.documentElement.getAttribute("data-ecran") }; });
    assert.ok(retour.tete !== "HEADER" && retour.pos === "fixed" && retour.ecran === null, JSON.stringify(retour));
    await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => document.querySelector("nav.onglets").parentNode.tagName === "HEADER"));
    ok("redimensionnement : la barre revient en bas sous 1024 px, puis remonte");
    assert.deepStrictEqual(erreurs, []); await ctx.close();

    /* ---------------- Téléphone : rien ne change ---------------- */
    const t = await b.newContext({ ...devices["iPhone 13"] });
    await t.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const m = await t.newPage(); const errM = []; m.on("pageerror", e => errM.push(e.message));
    await m.goto(U + "index.html" + Q); await m.waitForTimeout(1800);
    const tel = await m.evaluate(() => { const n = document.querySelector("nav.onglets"); return { tete: n.parentNode.tagName, pos: getComputedStyle(n).position, bas: getComputedStyle(n).bottom, ecran: document.documentElement.getAttribute("data-ecran"), page: document.getElementById("contenu").getBoundingClientRect().width }; });
    assert.ok(tel.tete !== "HEADER" && tel.pos === "fixed" && tel.bas === "0px" && tel.ecran === null && tel.page <= 640, JSON.stringify(tel));
    ok("téléphone : barre d'onglets toujours fixée en bas, page étroite");
    for (let k = 0; k < 4; k++) { await m.evaluate(() => document.querySelector("[data-ajout]").click()); await m.waitForTimeout(120); }
    await m.evaluate(() => { location.hash = "#/commander"; }); await m.waitForTimeout(900);
    assert.strictEqual(await colonnes(m, "#commandeContenu .cmd-grille"), 1);
    const c1 = await rect(m, "#cNom"), c2 = await rect(m, "[data-envoyer-commande]");
    assert.ok(c2.y > c1.y && Math.abs(c1.x - c2.x) < 2, "une seule colonne, confirmation sous les champs");
    ok("téléphone : commande sur une seule colonne, dans le même ordre qu'avant");
    assert.deepStrictEqual(errM, []); await t.close();
  } finally { await b.close(); serveur.close(); }
  console.log(n + " vérifications ordinateur V173 réussies.");
})().catch(e => { console.error(e); process.exit(1); });
