"use strict";
/* Test NAVIGATEUR V119 : le studio visuel des Réglages s'applique réellement à la boutique (local).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-design-apply-v119.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); }; const erreurs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message)); p.on("dialog", d => d.accept());
    const entrer = async () => { if (await p.isVisible("input[type=password]")) { await p.fill("input[type=password]", "corner69"); await p.click("text=Entrer"); } await p.waitForTimeout(1200); };
    const Q = "?mode=local&boutique=d119";
    const lire = () => p.evaluate(() => { const cs = getComputedStyle(document.documentElement), r = document.documentElement;
      return { fond: cs.getPropertyValue("--c-fond").trim(), texte: cs.getPropertyValue("--c-texte").trim(), accent: cs.getPropertyValue("--c-accent").trim(),
        font: getComputedStyle(document.body).fontFamily, corps: getComputedStyle(document.body).fontSize, titre: (document.querySelector(".titre") ? getComputedStyle(document.querySelector(".titre")).fontSize : ""),
        cols: (g => { const m = /^repeat\((\d+)/.exec(g); return m ? Number(m[1]) : g.split(" ").length; })(getComputedStyle(document.getElementById("grille")).gridTemplateColumns), tpl: r.getAttribute("data-template-id"), design: r.getAttribute("data-corner69-template-design") }; });
    /* 1. choisir un modèle SANS personnaliser : la palette ne doit pas être écrasée */
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(700); await entrer();
    const ouvrirTout = () => p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    await ouvrirTout();
    const id = await p.evaluate(() => [...document.querySelectorAll("[data-template-choice]")].find(e => !e.hidden).dataset.templateChoice);
    await p.evaluate(i => document.querySelector('[data-template-choice="' + i + '"]').click(), id); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector("#rTemplateApply").click()); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector("#rEnregistrer").click()); await p.waitForTimeout(900);
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1800);
    const avant = await lire();
    assert.equal(avant.design, null); assert.notEqual(avant.fond.toLowerCase(), "#f3efe8"); ok("modèle choisi sans personnalisation : la palette de la boutique n'est pas écrasée par les valeurs par défaut du studio");
    const baseCorps = avant.corps, baseTitre = avant.titre;
    /* 2. personnaliser et enregistrer dans le studio */
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(700); await entrer();
    await ouvrirTout(); await p.evaluate(i => document.querySelector('[data-template-preview="' + i + '"]').click(), id); await p.waitForTimeout(800);
    await p.evaluate(() => { const set = (k, v) => { const e = document.querySelector('[data-template-design="' + k + '"]'); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      set("background", "#0a0b0c"); set("text", "#fafafa"); set("accent", "#12ab34"); set("font", "serif"); set("titleSize", "40"); set("bodySize", "16"); set("productColumns", "3"); set("buttonStyle", "square"); set("blockRadius", "20"); set("blockSpacing", "24"); set("blockBackground", "#111111"); set("blockBorder", "#222222"); set("secondary", "#334455"); set("blockMargin", "10"); });
    await p.evaluate(() => document.querySelector("#rTemplateDesignSave").click()); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector("#rTemplateApply").click()); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector("#rEnregistrer").click()); await p.waitForTimeout(900);
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1800);
    const apres = await lire();
    assert.equal(apres.fond.toLowerCase(), "#0a0b0c"); assert.equal(apres.texte.toLowerCase(), "#fafafa"); assert.equal(apres.accent.toLowerCase(), "#12ab34"); ok("couleurs du studio appliquées à la boutique");
    assert.match(apres.font, /Georgia|serif/i); ok("typographie du studio appliquée");
    assert.ok(parseFloat(apres.titre) > parseFloat(baseTitre) && parseFloat(apres.corps) > parseFloat(baseCorps), JSON.stringify([apres.titre, baseTitre, apres.corps, baseCorps])); ok("tailles de titres et de texte du studio appliquées (titre " + baseTitre + " → " + apres.titre + ", texte " + baseCorps + " → " + apres.corps + ")");
    /* les colonnes ne s'appliquent qu'aux présentations en grille (« élégant » est une liste à une colonne par construction) */
    await p.evaluate(() => document.documentElement.setAttribute("data-catalog-layout", "grid"));
    { const g = await p.evaluate(() => [getComputedStyle(document.getElementById("grille")).gridTemplateColumns, getComputedStyle(document.documentElement).getPropertyValue("--c-product-columns"), document.documentElement.getAttribute("data-catalog-layout")]); assert.equal((await lire()).cols, 3, JSON.stringify(g)); } ok("colonnes du catalogue appliquées (présentation en grille)");
    const d = await p.evaluate(() => { const cs = getComputedStyle(document.documentElement), c = document.querySelector(".carte"), bt = document.querySelector(".btn--accent");
      return { carte: cs.getPropertyValue("--c-carte").trim(), bordure: cs.getPropertyValue("--c-bordure").trim(), doux: cs.getPropertyValue("--c-doux").trim(), rayonCarte: c && getComputedStyle(c).borderRadius, rayonBtn: bt && getComputedStyle(bt).borderRadius,
        gap: getComputedStyle(document.getElementById("grille")).rowGap, marge: getComputedStyle(document.querySelector(".info-bloc")).marginBottom }; });
    assert.deepEqual([d.carte.toLowerCase(), d.bordure.toLowerCase(), d.doux.toLowerCase()], ["#111111", "#222222", "#334455"]); ok("fond des blocs, bordures et couleur secondaire appliqués");
    assert.equal(d.rayonCarte, "20px"); assert.equal(d.rayonBtn, "0px"); assert.equal(d.gap, "24px"); assert.equal(d.marge, "21px"); ok("arrondi des blocs, style des boutons, espacement et marge des blocs appliqués");
    /* 3. réinitialiser : retour à la palette */
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(700); await entrer();
    await ouvrirTout(); await p.evaluate(i => document.querySelector('[data-template-preview="' + i + '"]').click(), id); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector("#rTemplateDesignReset").click()); await p.waitForTimeout(500);
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1800);
    const reset = await lire(); assert.equal(reset.design, null); assert.equal(reset.fond.toLowerCase(), avant.fond.toLowerCase()); ok("réinitialisation du studio : la boutique retrouve sa palette");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
