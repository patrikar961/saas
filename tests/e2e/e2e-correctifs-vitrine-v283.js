"use strict";
/* Test NAVIGATEUR V283 — correctifs signalés sur la vitrine Streetwear (c69-51) d'une vraie boutique
   (catalogue au format réel, anonymisé : tests/e2e/donnees/catalogue-streetwear-v283.json).
   1. Panier mémorisé avec un article retiré du catalogue : avant, « Confirmer la commande » ne faisait rien.
   2. Menu du haut depuis les mentions légales (et page ouverte directement) : Accueil, Catalogue, Suivi.
   3. Démarrage : jamais « ShopTavitrine » dans l'en-tête ni l'onglet d'une boutique.
   4. Formulaire : plus de « € » isolé sous le code parrainage, créneau jamais vide. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
let lent = false;
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, "donnees", "catalogue-streetwear-v283.json"), "utf8"));
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const RESOLVE = { boutique: { slug: "boutique-test-69", nom: "Boutique Test 69", secteur: "mode", template_id: "c69-51", theme: "nuit-cafe", bouton_ajout: "plein" }, runtime_ready: true };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [], appels = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    let commande = null;
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) { if (lent) await new Promise(x => setTimeout(x, 1500)); return rep(RESOLVE); }
      if (u.includes("tenant-storefront-api")) { const c = JSON.parse(r.request().postData() || "{}"); appels.push(c.action);
        if (c.action === "catalogue") return rep(CAT);
        if (c.action === "create-order") { commande = c; return rep({ ok: true, ref: "TEST123456", jeton: "j".repeat(32), total: 70 }); }
        return rep({ ok: true }); }
      return r.abort(); });
    const page = "index.html?boutique=boutique-test-69";
    const vue = () => p.evaluate(() => document.querySelector(".vue.actif").getAttribute("data-vue"));

    /* 3. Démarrage lent : rien de « ShopTavitrine » visible pendant le chargement. */
    lent = true; await p.goto(U + page); await p.waitForTimeout(500);
    const debut = await p.evaluate(() => ({ titre: document.title, vis: getComputedStyle(document.getElementById("marqueNom")).visibility }));
    assert.doesNotMatch(debut.titre, /ShopTavitrine/i); assert.equal(debut.vis, "hidden");
    await p.waitForTimeout(2500); lent = false;
    const fin = await p.evaluate(() => ({ titre: document.title, vis: getComputedStyle(document.getElementById("marqueNom")).visibility, txt: document.getElementById("marqueNom").textContent }));
    assert.equal(fin.vis, "visible"); assert.match(fin.titre, /Boutique Test 69/); assert.doesNotMatch(fin.txt, /ShopTavitrine/i);
    ok("démarrage : pas de « ShopTavitrine » (en-tête masqué puis nom de la boutique, onglet sans le nom de la plateforme)");
    lent = true; await p.goto(U + page); await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => document.title), "Boutique Test 69"); lent = false; await p.waitForTimeout(2500);
    ok("visite suivante : l'onglet porte tout de suite le nom de la boutique");

    /* 1. Panier avec un article qui n'existe plus. */
    await p.evaluate(() => localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "asics", option: "42", qte: 1 }, { id: "produit-retire", option: "m", qte: 2 }, { id: "qc", option: "39", qte: 1 }])));
    await p.goto(U + page); await p.waitForTimeout(2200);
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("corner69.panier.v1"))), [{ id: "asics", option: "42", qte: 1 }]);
    assert.equal(await p.textContent("#pastillePanier"), "1");
    await p.waitForTimeout(400); assert.match(await p.evaluate(() => document.getElementById("messages").innerText), /Des articles de votre panier ne sont plus disponibles/); ok("panier mémorisé : l'article retiré et la variante disparue sont enlevés, le compteur est juste");
    await p.evaluate(() => { location.hash = "#/commander"; }); await p.waitForTimeout(800);
    const aide = await p.textContent("#commandeContenu .choix .form__aide");
    assert.match(aide, /\(10,00 € de remise dès 100,00 € d'achat\)\.$/); assert.doesNotMatch(aide, /panier\.€/); ok("parrainage : « (10,00 € de remise dès 100,00 € d'achat) » au lieu d'un « € » isolé");
    assert.deepEqual(await p.$$eval("#cCreneau option", o => o.map(x => x.textContent)), ["Dès que possible"]); ok("créneau : « Dès que possible » quand la boutique n'en a défini aucun (plus de menu vide)");
    await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678"); await p.fill("#cAdr", "12 rue de la Paix"); await p.fill("#cCp", "69001"); await p.fill("#cVille", "Lyon");
    await p.evaluate(() => { const s = [...document.querySelectorAll("#blocContact [data-contact], #blocContact button, #blocContact label")].find(x => /SMS/.test(x.textContent)); s && s.click(); });
    await p.click("[data-envoyer-commande]"); await p.waitForTimeout(1200);
    assert.equal(await vue(), "paiement"); assert.ok(commande && commande.articles.length === 1 && commande.articles[0].id === "asics");
    ok("« Confirmer la commande » envoie la commande (un seul article valide)");

    /* 1 bis. Erreur imprévue pendant l'envoi : message clair, bouton réutilisable (avant : rien ne se passait). */
    await p.evaluate(() => localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "asics", option: "42", qte: 1 }])));
    await p.goto("about:blank"); await p.goto(U + page + "#/commander"); await p.waitForTimeout(2200);
    assert.equal(await vue(), "commander");
    await p.evaluate(() => { window.fetch = function () { throw new Error("panne simulée"); }; });
    await p.click("[data-envoyer-commande]"); await p.waitForTimeout(400);
    const msg = await p.evaluate(() => document.getElementById("messages").innerText);
    assert.match(msg, /n'a pas pu partir/, msg); assert.equal(await p.isDisabled("[data-envoyer-commande]"), false);
    ok("une erreur imprévue n'est plus muette : « La commande n'a pas pu partir… », bouton à nouveau utilisable");

    /* 2. Menu du haut depuis les mentions légales, ouvertes directement. */
    for (const [lien, attendu] of [["Catalogue", "boutique"], ["Accueil", "boutique"], ["Suivi", "suivi"], ["Compte", "compte"]]) {
      await p.goto("about:blank"); await p.goto(U + page + "#/legal"); await p.waitForTimeout(1800);
      assert.equal(await vue(), "legal", "départ " + lien + " " + await p.evaluate(() => location.href));
      await p.click('.mode-nav a:has-text("' + lien + '")'); await p.waitForTimeout(700);
      assert.equal(await vue(), attendu, lien);
    }
    ok("mentions légales ouvertes directement : Catalogue, Accueil, Suivi et Compte fonctionnent");
    await p.goto("about:blank"); await p.goto(U + page + "#/legal"); await p.waitForTimeout(1800);
    assert.deepEqual(await p.$$eval(".mode-nav a", l => l.filter(a => a.offsetParent).map(a => a.textContent)), ["Accueil", "Catalogue", "Suivi", "Compte"]);
    ok("page ouverte directement : le menu ne montre que les liens utiles (pas d'« Arrivages » ni « La maison » vides)");
    await p.goto("about:blank"); await p.goto(U + page + "#/legal"); await p.waitForTimeout(1800);
    await p.evaluate(() => { const a = document.querySelector('.mode-nav a[href="#arrivages"]'); a.style.display = ""; });
    await p.click('.mode-nav a[href="#arrivages"]'); await p.waitForTimeout(700);
    assert.equal(await vue(), "boutique"); ok("un lien vers une section absente ramène à la boutique au lieu de ne rien faire");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
