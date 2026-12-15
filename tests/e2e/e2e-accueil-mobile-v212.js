"use strict";
/* Test NAVIGATEUR V212 : page d'accueil sur téléphone (320, 375, 393, 430 px), tablette et ordinateur, thèmes sombre et clair.
   - téléphone : une seule page qui défile ; le compteur et les points suivent la partie affichée ; « Suivant » descend à la partie suivante ;
   - aucune partie inutilisable (inert), aucun défilement horizontal, rien de caché sous la barre du bas ;
   - visuel du téléphone : la notification ne cache plus le nom ni le prix ; les logos ne mordent pas sur la photo ;
   - en-tête : nom ShopTavitrine visible de 341 à 480 px, « Connexion » jamais coupé ;
   - tablette et ordinateur : les six écrans glissants sont inchangés. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "lancer.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/lancer.html";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  try {
    for (const theme of ["sombre", "clair"]) for (const [w, h] of [[320, 568], [375, 667], [393, 852], [430, 932]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const p = await ctx.newPage(); const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
      await p.goto(U); await attendre(700);
      if (theme === "clair") await p.evaluate(() => document.documentElement.setAttribute("data-theme", "clair"));
      const r = await p.evaluate(async () => {
        const R = (e) => e.getBoundingClientRect(), ov = (a, c) => !(a.right <= c.left || c.right <= a.left || a.bottom <= c.top || c.bottom <= a.top);
        const sl = [...document.querySelectorAll(".slide")], compte = [];
        for (let i = 0; i < sl.length; i++) { window.scrollTo(0, R(sl[i]).top + pageYOffset - 68 + 4); await new Promise(x => setTimeout(x, 220)); compte.push(document.getElementById("compte").textContent); }
        window.scrollTo(0, 0); await new Promise(x => setTimeout(x, 250));
        document.getElementById("suiv").click(); await new Promise(x => setTimeout(x, 900));
        const apres = { compte: document.getElementById("compte").textContent, haut: Math.round(R(sl[1]).top) };
        window.scrollTo(0, document.documentElement.scrollHeight); await new Promise(x => setTimeout(x, 250));
        const t = document.querySelector(".top"), cta = document.querySelector(".cta-top");
        const notif = R(document.querySelector(".scene__notif")), photo = R(document.querySelector(".st__photo"));
        return { compte, apres, fin: document.getElementById("compte").textContent, finCache: R(sl[sl.length - 1]).bottom > R(document.querySelector(".ctrl")).top + 1,
          inert: sl.filter(s => s.hasAttribute("inert")).length, debordeX: document.documentElement.scrollWidth > innerWidth + 1,
          ctaCoupe: R(cta).right > innerWidth + 0.5, nom: getComputedStyle(document.querySelector(".brand span")).display !== "none",
          notifPrix: ov(notif, R(document.querySelector(".st__prix"))) || ov(notif, R(document.querySelector(".st__nom"))),
          notifEcran: innerWidth <= 720 && ov(notif, R(document.querySelector(".st__btn"))),
          bulles: [...document.querySelectorAll(".scene__bulle")].some(x => ov(R(x), photo) || ov(R(x), R(document.querySelector(".st__prix")))),
          points: [...document.querySelectorAll("#points button")].map(x => Math.round(R(x).height)) };
      });
      const lib = theme + " " + w + "px";
      assert.deepEqual(r.compte, ["01 / 06", "02 / 06", "03 / 06", "04 / 06", "05 / 06", "06 / 06"], lib);
      assert.equal(r.apres.compte, "02 / 06", lib); assert.ok(Math.abs(r.apres.haut - 68) <= 2, lib + " haut=" + r.apres.haut);
      assert.equal(r.fin, "06 / 06", lib); assert.equal(r.finCache, false, lib); assert.equal(r.inert, 0, lib);
      assert.equal(r.debordeX, false, lib); assert.equal(r.ctaCoupe, false, lib); assert.equal(r.nom, w > 340, lib);
      assert.equal(r.notifPrix, false, lib); assert.equal(r.notifEcran, false, lib + " : la notification cache l'écran du téléphone"); assert.equal(r.bulles, false, lib); assert.ok(r.points.every(x => x <= 12), lib + " points " + r.points);
      assert.equal(erreurs.length, 0, erreurs.join("|"));
      ok(lib + " : page qui défile, compteur juste (01→06), « Suivant » descend, rien de masqué, pas de débordement, visuel lisible, en-tête complet");
      await ctx.close();
    }
    for (const [w, h] of [[768, 1024], [1366, 800]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      const p = await ctx.newPage(); await p.goto(U); await attendre(700);
      const r = await p.evaluate(async () => {
        const tr = document.getElementById("track"), avant = getComputedStyle(tr).position;
        document.getElementById("suiv").click(); await new Promise(x => setTimeout(x, 900));
        return { position: avant, gauche: Math.round(tr.scrollLeft), largeur: tr.clientWidth, compte: document.getElementById("compte").textContent,
          inert: [...document.querySelectorAll(".slide")].filter(s => s.hasAttribute("inert")).length, pageY: window.pageYOffset };
      });
      assert.equal(r.position, "fixed"); assert.equal(r.compte, "02 / 06"); assert.ok(Math.abs(r.gauche - r.largeur) <= 2); assert.equal(r.inert, 5); assert.equal(r.pageY, 0);
      ok(w + "px : les six écrans glissants sont inchangés");
      await ctx.close();
    }
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
