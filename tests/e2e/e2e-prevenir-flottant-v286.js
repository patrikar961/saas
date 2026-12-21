"use strict";
/* Test NAVIGATEUR V286 : proposition « Prévenir le client » après un changement d'étape (gestion, démo locale).
   Carte à la largeur de l'écran (avant : 12 px de trop à droite), message complet en bulle, bouton « Envoyer le SMS »,
   croix pour fermer. Dans la fiche commande, la version compacte reste la même. Vitrine : « Livraison offerte 🎁 ». */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const { connexionDemo } = require("./demo-console.js");
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const Q = "?mode=local&boutique=pv286";
    await connexionDemo(p, U, Q);
    await p.evaluate(() => localStorage.setItem("corner69.commandes.demo", JSON.stringify({ "5F328UN27F": { etape: 0, statut: "nouvelle", cree_le: new Date().toISOString(), client_nom: "Abed Vilele", client_tel: "0612345678", contact: "sms", mode: "livraison", adresse: "1 rue A", ville: "Lyon", articles: [{ nom: "Asics", qte: 4, prix: 70 }], total: 280 } })));
    await connexionDemo(p, U, Q); await p.waitForTimeout(600);
    await p.click('[data-c46="quick-status"]'); await p.waitForTimeout(1200);
    const f = await p.evaluate(() => { const el = document.querySelector("#c46-prevenir-flottant .c46-prevenir"); if (!el) return null; const r = el.getBoundingClientRect(), vis = s => { const e = el.querySelector(s); return !!e && getComputedStyle(e).display !== "none"; };
      return { g: r.left, d: r.right, vw: innerWidth, bulle: el.querySelector(".c46-prev-bulle").textContent, cta: el.querySelector(".c46-prev-cta").textContent.trim(), href: el.querySelector(".c46-prevenir-go").getAttribute("href"),
        vBulle: vis(".c46-prev-bulle"), vCta: vis(".c46-prev-cta"), vSmall: vis(".c46-prev-txt small"), x: !!el.querySelector(".c46-prevenir-x") }; });
    assert.ok(f, "proposition flottante absente");
    assert.ok(f.g >= 8 && f.d <= f.vw - 8, "dépasse de l'écran : " + f.g + "→" + f.d); ok("la carte tient dans l'écran (marges des deux côtés)");
    assert.equal(f.vBulle, true); assert.match(f.bulle, /Votre commande 5F328UN27F/); assert.doesNotMatch(f.bulle, /…$/); assert.equal(f.vSmall, false); ok("message complet dans une bulle (plus coupé par « … »)");
    assert.equal(f.vCta, true); assert.match(f.cta, /^Envoyer le SMS/); assert.match(f.href, /^sms:\+33612345678\?&body=/); ok("bouton « Envoyer le SMS » qui ouvre les SMS avec le message prêt");
    assert.equal(f.x, true); await p.click("#c46-prevenir-flottant .c46-prevenir-x"); await p.waitForTimeout(300);
    assert.equal(await p.$("#c46-prevenir-flottant .c46-prevenir"), null); ok("la croix ferme la proposition");
    /* Version compacte de la fiche commande : inchangée */
    const fiche = await p.evaluate(() => { const el = document.querySelector(".c46-prevenir--fiche"); if (!el) return null; const vis = s => { const e = el.querySelector(s); return !!e && getComputedStyle(e).display !== "none"; }; return { bulle: vis(".c46-prev-bulle"), cta: vis(".c46-prev-cta"), small: vis(".c46-prev-txt small") }; });
    if (fiche) { assert.deepEqual(fiche, { bulle: false, cta: false, small: true }); ok("fiche commande : version compacte inchangée"); }
    /* Vitrine : livraison offerte */
    await p.evaluate(() => localStorage.setItem("corner69.panier.v1", "[]"));
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1500);
    const bandeau = await p.evaluate(async () => { const src = document.querySelector('script[src*="app.js"]'); const r = await fetch(src.src); return (await r.text()).match(/Livraison offerte [^<]*/)[0]; });
    assert.equal(bandeau, "Livraison offerte 🎁"); ok("panier : « Livraison offerte 🎁 »");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
