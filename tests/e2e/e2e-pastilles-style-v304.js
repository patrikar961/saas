"use strict";
/* Test NAVIGATEUR V304 : pastilles de l'accueil — petits textes lisibles (Streetwear, Néon), taille / police / effet
   réglables en gestion ; compteur exact à la fin ; rien ne déborde ; animations coupées si le client les refuse. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
const PA = [{ b: "Livraison", s: "Moins de 24h" }, { b: "48/72h", s: "Envoi" }, { b: "250", s: "Clients ravis" }];
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function vitrine(tpl, ps, opts) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, opts || {})), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, pastilles: PA }); if (ps) cat.reglages.infos.pastilles_style = ps;
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Test", secteur: "mode", template_id: tpl }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat); return r.abort(); });
    await p.goto(U + "index.html?boutique=t"); return { p, ctx };
  }
  const mesure = p => p.evaluate(() => { const u = document.querySelector(".heros .preuves"), U = u.getBoundingClientRect(), H = document.querySelector(".heros").getBoundingClientRect();
    return [...u.querySelectorAll("li")].map(li => { const b = li.querySelector("b"), s = li.querySelector("span"), cb = getComputedStyle(b), cs = getComputedStyle(s), r = li.getBoundingClientRect();
      return { b: b.textContent, fb: parseFloat(cb.fontSize), fs: parseFloat(cs.fontSize), poids: Number(cs.fontWeight), famille: cb.fontFamily, anim: getComputedStyle(li).animationName + "|" + cb.animationName,
        dedans: r.left >= Math.min(U.left, H.left) - 1 && r.right <= Math.max(U.right, H.right) + 1 && r.right <= innerWidth + 1, couleur: cs.color }; }); });
  try {
    /* 1. lisibilité par défaut sur Streetwear */
    let v = await vitrine("c69-51"); await v.p.waitForTimeout(2200); const ref = await mesure(v.p); await v.ctx.close();
    assert.ok(ref.every(x => x.fs >= 12 && x.poids >= 600), JSON.stringify(ref.map(x => [x.fs, x.poids])));
    ok("Streetwear : les petits textes sous les valeurs sont plus grands et plus gras (" + ref[0].fs + " px, " + ref[0].poids + ")");
    /* 2. taille */
    v = await vitrine("c69-51", { taille: "tres-grande" }); await v.p.waitForTimeout(2200); let m = await mesure(v.p); await v.ctx.close();
    m.forEach((x, i) => assert.ok(Math.abs(x.fb / ref[i].fb - 1.5) < 0.03, "facteur " + x.fb / ref[i].fb));
    assert.ok(m.every(x => x.dedans), "débordement " + JSON.stringify(m)); ok("taille « Très grande » : valeurs ×1,5, et rien ne sort de l'écran (passage à la ligne)");
    v = await vitrine("c69-06", { taille: "petite" }); await v.p.waitForTimeout(2200); m = await mesure(v.p); const ref6 = await (async () => { const w = await vitrine("c69-06"); await w.p.waitForTimeout(2200); const r = await mesure(w.p); await w.ctx.close(); return r; })(); await v.ctx.close();
    assert.ok(Math.abs(m[0].fb / ref6[0].fb - 0.85) < 0.03); ok("taille « Petite » sur un autre modèle : ×0,85");
    /* 3. police */
    for (const [pol, fam] of [["impact", "STV Anton"], ["elegante", "STV Lora"], ["classique", "STV Cardo"], ["moderne", "STV Inter"], ["ronde", "STV DM Sans"], ["epaisse", "STV Archivo Black"]]) {
      v = await vitrine("c69-61", { police: pol }); await v.p.waitForTimeout(1800); m = await mesure(v.p); await v.ctx.close();
      assert.ok(m.every(x => x.famille.includes(fam)), pol + " " + m[0].famille);
    }
    ok("police des valeurs : les 6 choix s'appliquent, même sur Néon");
    /* 4. effets */
    v = await vitrine("c69-51", { effet: "compteur" });
    const vus = new Set(); for (let i = 0; i < 25; i++) { (await v.p.$$eval(".heros .preuves li b", x => x.map(y => y.textContent))).forEach(t => vus.add(t)); await v.p.waitForTimeout(80); }
    m = await mesure(v.p); await v.ctx.close();
    assert.deepEqual(m.map(x => x.b), ["Livraison", "48/72h", "250"]); assert.ok([...vus].some(t => /^\d+$/.test(t) && t !== "250"), [...vus].join(","));
    ok("effet « Compteur » : les chiffres défilent puis s'arrêtent exactement sur la valeur (250, 48/72h)");
    v = await vitrine("c69-51", { effet: "apparition" }); await v.p.waitForTimeout(2200); m = await mesure(v.p); await v.ctx.close();
    assert.ok(m.every(x => x.anim.startsWith("stvPaMonte"))); ok("effet « Apparition » : les pastilles montent une à une");
    v = await vitrine("c69-51", { effet: "brillance" }); await v.p.waitForTimeout(2200); m = await mesure(v.p); await v.ctx.close();
    assert.ok(m.every(x => x.anim.endsWith("stvPaReflet"))); ok("effet « Brillance » actif");
    v = await vitrine("c69-51", { effet: "lueur" }); await v.p.waitForTimeout(2200); m = await mesure(v.p); await v.ctx.close();
    assert.ok(m.every(x => x.anim.endsWith("stvPaLueur"))); ok("effet « Lueur » actif");
    v = await vitrine("c69-51", { effet: "compteur" }, { reducedMotion: "reduce" });
    const vus2 = new Set(); for (let i = 0; i < 15; i++) { (await v.p.$$eval(".heros .preuves li b", x => x.map(y => y.textContent))).forEach(t => vus2.add(t)); await v.p.waitForTimeout(80); }
    await v.ctx.close(); assert.ok(![...vus2].some(t => /^\d+$/.test(t) && t !== "250"), [...vus2].join(","));
    v = await vitrine("c69-51", { effet: "brillance" }, { reducedMotion: "reduce" }); await v.p.waitForTimeout(2000); m = await mesure(v.p); await v.ctx.close();
    assert.ok(m.every(x => !/stvPa/.test(x.anim))); ok("client qui refuse les animations : aucun effet, aucun compteur");
    /* 5. gestion */
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", x => errs.push(x.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=pa304"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const t = (await g.textContent(".c46-pastilles-style")).replace(/\s+/g, " ");
    assert.match(t, /Style des pastilles/); assert.match(t, /Compteur/); assert.doesNotMatch(t, /font|CSS|animation-name/i);
    await g.selectOption("#c46-r-pa-taille", "grande"); await g.selectOption("#c46-r-pa-police", "impact"); await g.selectOption("#c46-r-pa-effet", "compteur");
    await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(800);
    const inf = (await g.evaluate(() => JSON.parse(localStorage.getItem("corner69.reglages.demo") || "{}"))).infos || {};
    assert.deepEqual(inf.pastilles_style, { taille: "grande", police: "impact", effet: "compteur" });
    ok("gestion : « Style des pastilles » (taille, police, effet) en mots simples, enregistré");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
