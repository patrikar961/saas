"use strict";
/* Test NAVIGATEUR V299 : réglage « Photos du catalogue ». Par défaut « Remplir le cadre » : la photo épouse exactement
   le cadre (aucun bord, pas de flou) ; « Photo entière » = rendu V297. Réglage en gestion. Base V297 : le produit se voit EN ENTIER (jamais recadré) et sans bandes unies (fond = même photo floutée).
   Basé sur le test V296 : photos en hauteur (9:16) dans un catalogue en liste (image à gauche, texte à droite).
   Avant, une photo en hauteur agrandissait sa carte (cartes de tailles différentes, bandes noires). Maintenant toutes
   les cartes ont la même hauteur et la photo remplit son cadre. Les catalogues en grille ne changent pas. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
  const f = u.startsWith("/donnees/") ? path.join(DON, u.slice(9)) : path.join(D, u.replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function mesurer(secteur, tpl, cadrage) {
    const cat = JSON.parse(JSON.stringify(CAT));
    Object.assign(cat.reglages.infos, { secteur, template_id: tpl || "", }); if (cadrage) cat.reglages.infos.photos_cadrage = cadrage;
    cat.produits.forEach((p, i) => { p.contenu.media_gallery = [{ type: "image", url: U + "donnees/" + (i % 2 ? "photo-carree.jpg" : "photo-portrait-9x16.jpg") }]; });
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "g", nom: "Test", secteur, template_id: tpl || "" }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat);
      return r.abort(); });
    await p.goto(U + "index.html?boutique=g"); await p.waitForTimeout(2200);
    const m = await p.evaluate(() => ({ carte: document.documentElement.getAttribute("data-storefront-card"),
      hauteurs: [...document.querySelectorAll("#grille .carte")].map(x => Math.round(x.getBoundingClientRect().height)),
      fit: [...document.querySelectorAll("#grille .carte__media img")].map(i => getComputedStyle(i).objectFit),
      /* la photo affichée (contain) tient entièrement dans le cadre visible de la carte */
      entier: [...document.querySelectorAll("#grille .carte__media")].map(m => { const i = m.querySelector("img"); if (!i || !i.naturalWidth) return "pas chargée";
        const R = m.getBoundingClientRect(), r = i.getBoundingClientRect(), k = Math.min(r.width / i.naturalWidth, r.height / i.naturalHeight);
        const w = i.naturalWidth * k, h = i.naturalHeight * k, x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2;
        return (x >= R.left - 1 && y >= R.top - 1 && x + w <= R.right + 1 && y + h <= R.bottom + 1) ? "ok" : [Math.round(x - R.left), Math.round(y - R.top), Math.round(R.right - x - w), Math.round(R.bottom - y - h)].join("/"); }),
      remplit: [...document.querySelectorAll("#grille .carte__media")].map(m => { const i = m.querySelector("img"), B = m.getBoundingClientRect(), cs = getComputedStyle(m), bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, r = i.getBoundingClientRect();
        const R = { left: B.left + bl, top: B.top + bt, width: m.clientWidth, height: m.clientHeight }; /* intérieur du cadre (sans sa bordure) */
        return R.height > 50 && Math.abs(r.left - R.left) < 1.5 && Math.abs(r.top - R.top) < 1.5 && Math.abs(r.width - R.width) < 1.5 && Math.abs(r.height - R.height) < 1.5 ? "ok" : [R.width, R.height, r.width, r.height].map(Math.round).join("/"); }),
      flouVisible: [...document.querySelectorAll("#grille .carte__flou")].some(f => getComputedStyle(f).display !== "none"),
      flou: [...document.querySelectorAll("#grille .carte__media")].map(m => { const f = m.querySelector(".carte__flou"); return !!f && /url\(/.test(getComputedStyle(f).backgroundImage) && getComputedStyle(f).filter.includes("blur"); }) }));
    await ctx.close(); return m;
  }
  try {
    const cas = [["general", ""], ["restaurant", ""], ["mode", "c69-51"], ["mode", "c69-61"], ["mode", "c69-01"], ["fleuriste", ""], ["tech", ""], ["mode", "c69-05"]];
    for (const [secteur, tpl] of cas) {
      const m = await mesurer(secteur, tpl), nom = secteur + (tpl ? " " + tpl : "") + " (cartes « " + m.carte + " »)";
      assert.ok(m.fit.length >= 4, nom + " : pas de photos");
      assert.ok(m.fit.every(f => f === "cover"), nom + " fit " + m.fit.join(","));
      assert.ok(m.remplit.every(e => e === "ok"), nom + " cadre " + m.remplit.join(" "));
      assert.equal(m.flouVisible, false, nom + " flou visible");
      ok(nom + " — par défaut : chaque photo (en hauteur, en largeur, carrée) épouse exactement son cadre, aucun bord");
    }
    const l = await mesurer("general");
    assert.equal(new Set(l.hauteurs).size, 1, "hauteurs " + l.hauteurs.join(",")); ok("catalogue en liste : toutes les cartes gardent la même hauteur (" + l.hauteurs[0] + " px)");
    const e = await mesurer("mode", "c69-51", "entiere");
    assert.ok(e.fit.every(f => f === "contain") && e.entier.every(x => x === "ok") && e.flou.every(Boolean), JSON.stringify(e));
    ok("réglage « Photo entière » : produit en entier, côtés remplis par la photo floutée");

    /* Gestion (démo locale) */
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", x => errs.push(x.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=cad299"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.deepEqual(await g.$$eval('input[name="c46-photo-cadrage"]', x => x.map(i => i.value + (i.checked ? "*" : ""))), ["remplir*", "entiere"]);
    const tg = (await g.textContent(".c46-photos-cadrage")).replace(/\s+/g, " ");
    assert.match(tg, /Remplir le cadre/); assert.match(tg, /Photo entière/); assert.doesNotMatch(tg, /contain|cover|CSS/i);
    ok("gestion : « Photos du catalogue » — « Remplir le cadre » (par défaut) ou « Photo entière », en mots simples");
    await g.check('input[name="c46-photo-cadrage"][value="entiere"]', { force: true });
    await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(800);
    let inf = (await g.evaluate(() => JSON.parse(localStorage.getItem("corner69.reglages.demo") || "{}"))).infos || {};
    assert.equal(inf.photos_cadrage, "entiere"); ok("enregistrement : « Photo entière »");
    await g.check('input[name="c46-photo-cadrage"][value="remplir"]', { force: true });
    await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(800);
    inf = (await g.evaluate(() => JSON.parse(localStorage.getItem("corner69.reglages.demo") || "{}"))).infos || {};
    assert.equal(inf.photos_cadrage, "remplir"); ok("retour à « Remplir le cadre » enregistré");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
