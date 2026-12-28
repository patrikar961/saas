"use strict";
/* Test NAVIGATEUR V307 : modèles « Enseigne » (clair, c69-91..100) et « Enseigne Noir » (c69-101..110), identifiants à 3 chiffres.
   Codes des grandes enseignes : bandeau d'infos en haut, titre en capitales centré, grille produits sans cadre.
   Les 20 modèles s'affichent sans erreur ni débordement ; zones de toucher ≥ 44 px sur les 4 styles modernes ;
   un modèle à 3 chiffres est bien mémorisé pour le préchargement ; filtre « Clairs / Sombres » dans la gestion. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
const ACT = ["mode", "cafe", "fleuriste", "restaurant", "artisan", "service", "epicerie", "tech", "maison", "sport"];
const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); let tpl = "", sect = "mode";
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl });
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Maison Rivage", secteur: sect, template_id: tpl }, runtime_ready: true });
    if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(tpl + " : " + e.message));
  const mesure = () => p.evaluate(() => { const R = document.documentElement, h1 = document.querySelector(".st-hero__titre") || document.querySelector(".heros h1"), c = [...document.querySelectorAll("#grille .carte")], pu = document.querySelector(".puce");
    return { style: R.getAttribute("data-template-style"), fond: getComputedStyle(document.body).backgroundColor, texte: getComputedStyle(document.body).color, poids: h1 ? getComputedStyle(h1).fontWeight : "", serre: h1 ? parseFloat(getComputedStyle(h1).letterSpacing) / parseFloat(getComputedStyle(h1).fontSize) : 0,
      famille: h1 ? getComputedStyle(h1).fontFamily : "", rayon: c.length ? parseFloat(getComputedStyle(c[0]).borderTopLeftRadius) : 0, pilule: pu ? parseFloat(getComputedStyle(pu).borderTopLeftRadius) : 0, barre: (document.getElementById("enBarre") || {}).textContent || "", centre: document.querySelector(".st-hero") ? (getComputedStyle(document.querySelector(".heros")).display === "none" ? "structure" : "double") : (document.querySelector(".heros") ? getComputedStyle(document.querySelector(".heros")).textAlign : ""), majuscules: h1 ? getComputedStyle(h1).textTransform : "", toucher: [...document.querySelectorAll(".mode-nav a, .puce, .mini-plus")].filter(x => x.offsetParent).map(x => Math.round(Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width))),
      cols: c.slice(0, 4).map(x => Math.round(x.getBoundingClientRect().left)), deborde: document.documentElement.scrollWidth > innerWidth + 1, cartes: c.length }; });
  try {
    for (const [famille, base, style] of [["Enseigne", 91, "enseigne"], ["Enseigne Noir", 101, "enseigne-noir"]]) {
      for (let i = 0; i < 10; i++) {
        tpl = "c69-" + (base + i); sect = ACT[i];
        await p.goto(U + "index.html?boutique=t&_=" + tpl); await p.waitForTimeout(1300);
        const m = await mesure();
        assert.equal(m.style, style, tpl); assert.ok(m.cartes >= 4, tpl + " cartes");
        assert.ok(style === "enseigne" ? lum(m.fond) > 240 && lum(m.texte) < 40 : lum(m.fond) < 15 && lum(m.texte) > 240, tpl + " couleurs " + m.fond + " / " + m.texte);
        assert.equal(m.rayon, 0, tpl + " cartes sans cadre ni arrondi");
        assert.equal(m.centre, "structure", tpl + " grande photo titrée à la place de l'ancien titre"); assert.equal(m.majuscules, "uppercase", tpl);
        assert.ok(m.barre.trim().length > 2, tpl + " bandeau d'infos");
        assert.ok(m.cols[0] === m.cols[2] && m.cols[1] === m.cols[3] && m.cols[0] < m.cols[1], tpl + " grille " + m.cols);
        assert.equal(m.deborde, false, tpl + " déborde");
        assert.ok(m.toucher.length && m.toucher.every(h => h >= 44), tpl + " toucher " + m.toucher);
      }
      ok(famille + " : les 10 activités (c69-" + base + " à c69-" + (base + 9) + ") — bandeau d'infos en haut, grande photo titrée en capitales (V308), grille sans cadre, 44 px minimum, sans débordement");
    }
    for (const t of ["c69-71", "c69-81"]) { tpl = t; sect = "mode"; await p.goto(U + "index.html?boutique=t&_=" + t); await p.waitForTimeout(1300);
      const m = await mesure(); assert.ok(m.toucher.length && m.toucher.every(h => h >= 44), t + " toucher " + m.toucher); }
    ok("Lumière et Minuit : menus, catégories et boutons « + » de 44 px minimum (V307)");
    const memo = await p.evaluate(() => { try { return JSON.stringify(Object.keys(localStorage).filter(k => /amorce|prechargeur|stv/i.test(k)).map(k => localStorage.getItem(k))); } catch (e) { return ""; } });
    tpl = "c69-105"; sect = "artisan"; await p.goto(U + "index.html?boutique=t&_=m"); await p.waitForTimeout(1300);
    const memo2 = await p.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join(" "));
    assert.match(memo2, /c69-105/); ok("un modèle à trois chiffres (c69-105) est bien mémorisé pour l'écran de chargement suivant");
    tpl = "c69-61"; sect = "mode"; await p.goto(U + "index.html?boutique=t&_=n"); await p.waitForTimeout(1300);
    let m = await mesure(); assert.equal(m.style, "neon"); assert.ok(m.rayon < 5); assert.equal(m.barre, ""); ok("Néon inchangé, sans bandeau d'infos (réservé à Enseigne)");
    tpl = "c69-06"; sect = "cafe"; await p.goto(U + "index.html?boutique=t&_=c"); await p.waitForTimeout(1300);
    m = await mesure(); assert.equal(m.style, null); assert.ok(!(m.serre < -0.05), "lettres " + m.serre); assert.ok(m.rayon !== 24 || m.pilule < 99); ok("modèle classique inchangé (aucun style moderne posé)");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript sur toutes les vitrines");
    /* Gestion : filtre « Clairs / Sombres » */
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", x => errs.push(x.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=mo307"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    await g.evaluate(() => { const c = document.querySelector('[data-c46-arch="fashion"]'); c && c.click(); }); await g.waitForTimeout(200);
    const ids = () => g.$$eval("#c46-tpl-row [data-pick]", x => x.map(y => y.getAttribute("data-pick")));
    const tous = await ids(); assert.ok(["c69-61", "c69-71", "c69-81", "c69-91", "c69-101"].every(i => tous.includes(i)), tous.join(","));
    await g.evaluate(() => document.querySelector('[data-c46-ton="sombre"]').click()); await g.waitForTimeout(200);
    const sombres = await ids(); assert.ok(sombres.includes("c69-61") && sombres.includes("c69-81") && sombres.includes("c69-101") && sombres.includes("c69-51") && !sombres.includes("c69-71") && !sombres.includes("c69-91"), sombres.join(","));
    await g.evaluate(() => document.querySelector('[data-c46-ton="clair"]').click()); await g.waitForTimeout(200);
    const clairs = await ids(); assert.ok(clairs.includes("c69-71") && clairs.includes("c69-91") && !clairs.includes("c69-101") && !clairs.includes("c69-81"), clairs.join(","));
    assert.equal(await g.getAttribute('[data-c46-ton="clair"]', "aria-pressed"), "true");
    ok("gestion : filtre « ☀️ Clairs / 🌙 Sombres » — seuls les modèles du bon ton restent (Automatique toujours proposé)");
    await g.evaluate(() => document.querySelector('[data-c46-ton=""]').click()); await g.waitForTimeout(200);
    assert.deepEqual(await ids(), tous); ok("« Tous les styles » : retour à la liste complète");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript en gestion");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
