"use strict";
/* Test NAVIGATEUR V303 : réglages sur téléphone — l'aperçu de la page d'accueil ne prend plus la moitié de l'écran :
   replié en fine barre, il s'ouvre sur les champs qu'il montre (nom, titres, accroche…) ou d'un geste. */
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
  try {
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", x => errs.push(x.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=ap303"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const etat = () => g.evaluate(() => { const z = document.querySelector('[data-live="identite"]'), ph = z.querySelector(".c46-phone");
      return { replie: z.getAttribute("data-replie"), haut: Math.round(z.getBoundingClientRect().height), tel: !!ph && getComputedStyle(ph).display !== "none", bouton: z.querySelector('[data-c46="live-bascule"] b').textContent }; });
    let e = await etat();
    assert.equal(e.replie, "1"); assert.equal(e.tel, false); assert.ok(e.haut <= 60, "hauteur " + e.haut); assert.match(e.bouton, /Afficher/);
    ok("au départ : l'aperçu est une fine barre (" + e.haut + " px) au lieu de la moitié de l'écran");
    await g.focus("#c46-r-hero-titre"); await g.waitForTimeout(150); e = await etat();
    assert.equal(e.replie, "0"); assert.equal(e.tel, true); assert.match(e.bouton, /Réduire/); ok("titre de la page d'accueil : l'aperçu s'ouvre tout seul (" + e.haut + " px)");
    await g.fill("#c46-r-hero-titre", "Sneakers du moment"); await g.waitForTimeout(150);
    assert.match(await g.textContent('[data-live="identite"] [data-k="t1"]'), /Sneakers du moment/); ok("l'aperçu ouvert suit toujours ce qu'on tape");
    await g.focus("#c46-r-apercu-texte"); await g.waitForTimeout(150); e = await etat();
    assert.equal(e.replie, "1"); assert.equal(e.tel, false); ok("autre réglage (texte du lien) : l'aperçu se replie, la place est rendue");
    await g.click('[data-c46="live-bascule"]'); await g.waitForTimeout(150); e = await etat();
    assert.equal(e.replie, "0"); assert.equal(e.tel, true); ok("bouton « Afficher » : l'aperçu s'ouvre à la demande");
    await g.click('[data-c46="live-bascule"]'); await g.waitForTimeout(150); e = await etat();
    assert.equal(e.replie, "1"); ok("bouton « Réduire » : il se replie");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
    if (process.env.CAPTURE) { await g.focus("#c46-r-apercu-texte"); await g.waitForTimeout(200); await g.screenshot({ path: process.env.CAPTURE }); }
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
