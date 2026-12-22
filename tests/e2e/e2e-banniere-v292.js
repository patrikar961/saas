"use strict";
/* Test NAVIGATEUR V292 : bannière — photo (inchangé), diaporama et vidéo en fond, sur plusieurs modèles ; réglage en gestion. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webm": "video/webm", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
  const f = u.startsWith("/donnees/") ? path.join(DON, u.slice(9)) : path.join(D, u.replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const MEDIAS = [1, 2, 3].map(i => ({ type: "image", url: U + "donnees/banniere-photo-" + i + ".jpg", path: "c/" + i })).concat([{ type: "video", url: U + "donnees/banniere-test.webm", path: "c/v" }]);
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function vitrine(tpl, mode, opts) {
    opts = opts || {};
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: opts.reduit ? "reduce" : "no-preference" }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    const cat = JSON.parse(JSON.stringify(CAT));
    cat.reglages.catalogue_medias = opts.sansVideo ? MEDIAS.filter(m => m.type === "image") : MEDIAS;
    Object.assign(cat.reglages.infos, { template_id: tpl, bandeau_actif: true, bandeau_vitesse: 3 }, mode ? { bandeau_mode: mode } : {});
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Test", secteur: "mode", template_id: tpl }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat);
      return r.abort(); });
    await p.goto(U + "index.html?boutique=t"); await p.waitForTimeout(2200);
    return { p, ctx };
  }
  const etat = p => p.evaluate(() => { const c = document.querySelector("#banniere .banniere-cadre"), v = c && c.querySelector("video");
    return { html: !!document.querySelector("#banniere .banniere"), cadre: c ? c.dataset.banniere : null, diapos: c ? c.querySelectorAll(".banniere__diapo").length : 0,
      active: c ? [...c.querySelectorAll(".banniere__diapo")].findIndex(x => x.classList.contains("est-active")) : -1,
      video: v ? { paused: v.paused, muted: v.muted, loop: v.loop, poster: v.getAttribute("poster") || "" } : null, pause: c && c.querySelector("[data-banniere-pause]") ? c.querySelector("[data-banniere-pause]").textContent : null,
      img: !!document.querySelector("#banniere .banniere > img") }; });
  try {
    let v = await vitrine("c69-06"); let e = await etat(v.p);
    assert.equal(e.cadre, null); assert.equal(e.img, true); ok("sans choix : bannière photo comme avant (aucun changement)"); await v.ctx.close();
    v = await vitrine("c69-51", "photo"); e = await etat(v.p); assert.equal(e.html, false); ok("Streetwear en « Photo » : pas de bannière, comme avant"); await v.ctx.close();

    v = await vitrine("c69-06", "diaporama"); e = await etat(v.p);
    assert.equal(e.cadre, "diaporama"); assert.equal(e.diapos, 3); assert.equal(e.active, 0); ok("diaporama : 3 photos, la première affichée");
    await v.p.waitForTimeout(3300); assert.equal((await etat(v.p)).active, 1); ok("défilement automatique (toutes les 3 s)");
    await v.p.click('[data-diapo="2"]'); assert.equal((await etat(v.p)).active, 2); assert.equal(await v.p.getAttribute('[data-diapo="2"]', "aria-current"), "true"); ok("point 3 touché : 3e photo");
    await v.p.evaluate(() => { const c = document.querySelector(".banniere-cadre"), t = (x) => [new Touch({ identifier: 1, target: c, clientX: x, clientY: 200 })];
      c.dispatchEvent(new TouchEvent("touchstart", { touches: t(300), changedTouches: t(300), bubbles: true })); c.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: t(150), bubbles: true })); });
    assert.equal((await etat(v.p)).active, 0); ok("glisser du doigt vers la gauche : photo suivante (retour à la 1re)");
    await v.p.waitForTimeout(400); await v.p.click("[data-banniere-pause]"); assert.equal((await etat(v.p)).pause, "▶"); await v.p.waitForTimeout(3400); assert.equal((await etat(v.p)).active, 0); ok("bouton pause : le défilement s'arrête");
    await v.ctx.close();
    v = await vitrine("c69-06", "diaporama", { reduit: true }); await v.p.waitForTimeout(3300); e = await etat(v.p);
    assert.equal(e.active, 0); assert.equal(e.pause, "▶"); ok("appareil réglé sur « moins d'animations » : pas de défilement automatique"); await v.ctx.close();

    for (const [tpl, nom] of [["c69-51", "Streetwear"], ["c69-61", "Néon"], ["c69-06", "classique"]]) {
      v = await vitrine(tpl, "video"); await v.p.waitForTimeout(500); e = await etat(v.p);
      assert.equal(e.cadre, "video", nom); assert.equal(e.video.paused, false, nom); assert.equal(e.video.muted, true); assert.equal(e.video.loop, true); assert.match(e.video.poster, /banniere-photo-1/);
      ok("vidéo en fond (" + nom + ") : lecture automatique, sans son, en boucle, photo pendant le chargement");
      if (tpl === "c69-06") { await v.p.click("[data-banniere-pause]"); e = await etat(v.p); assert.equal(e.video.paused, true); assert.equal(e.pause, "▶"); ok("bouton pause : la vidéo s'arrête"); }
      await v.ctx.close();
    }
    v = await vitrine("c69-06", "video", { reduit: true }); await v.p.waitForTimeout(400); e = await etat(v.p);
    assert.equal(e.video.paused, true); assert.equal(e.pause, "▶"); ok("« moins d'animations » : vidéo à l'arrêt (photo), bouton ▶ pour la lancer"); await v.ctx.close();
    v = await vitrine("c69-06", "video", { sansVideo: true }); e = await etat(v.p); assert.equal(e.cadre, null); assert.equal(e.img, true); ok("« Vidéo » sans vidéo déposée : la photo s'affiche"); await v.ctx.close();

    /* Gestion (démo locale) */
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", x => errs.push(x.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=ban292"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.deepEqual(await g.$$eval('input[name="c46-ban-mode"]', x => x.map(i => i.value + (i.checked ? "*" : ""))), ["photo*", "diaporama", "video"]); ok("gestion : 3 styles de bannière, « Photo » par défaut");
    await g.check('input[name="c46-ban-mode"][value="diaporama"]', { force: true }); await g.selectOption("#c46-r-bandeau-vitesse", "4");
    assert.equal(await g.isChecked("#c46-r-bandeau"), true); ok("choisir un style active la bannière");
    await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(800);
    const inf = (await g.evaluate(() => JSON.parse(localStorage.getItem("corner69.reglages.demo") || "{}"))).infos || {};
    assert.equal(inf.bandeau_mode, "diaporama"); assert.equal(inf.bandeau_vitesse, 4); assert.equal(inf.bandeau_actif, true); ok("enregistrement : diaporama, une photo toutes les 4 s");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
