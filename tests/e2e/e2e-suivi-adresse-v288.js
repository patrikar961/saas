"use strict";
/* Test NAVIGATEUR V288 — page de suivi côté client : l'adresse affiche aussi le code postal et la ville.
   (Base reprise du test V283.) Ancien en-tête : Test NAVIGATEUR V283 — correctifs signalés sur la vitrine Streetwear (c69-51) d'une vraie boutique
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
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    let commande = null;
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep(RESOLVE);
      if (u.includes("tenant-storefront-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.action === "catalogue") return rep(CAT);
        if (c.action === "create-order") { commande = c; return rep({ ok: true, ref: "TEST123456", jeton: "j".repeat(32), statut: "nouvelle", total: 70 }); }
        if (c.action === "track") return rep({ ok: true, commande: { ref: "TEST123456", statut: "nouvelle", etape: 0, cree_le: new Date().toISOString(),
          client: { nom: commande.nom, tel: commande.telephone, mode: commande.mode, adresse: commande.adresse, code_postal: commande.codePostal, ville: commande.ville, paiement: "especes" },
          articles: [{ id: "asics", nom: "Asics", option: "42", qte: 1, prix: 70 }], totaux: { sous_total: 70, frais: 0, total: 70 } } });
        return rep({ ok: true }); }
      return r.abort(); });
    const page = U + "index.html?boutique=boutique-test-69";
    await p.goto(page); await p.waitForTimeout(1500);
    await p.evaluate(() => localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "asics", option: "42", qte: 1 }])));
    await p.goto("about:blank"); await p.goto(page + "#/commander"); await p.waitForTimeout(2000);
    await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678"); await p.fill("#cAdr", "12 rue de la Paix"); await p.fill("#cCp", "69001"); await p.fill("#cVille", "Lyon");
    await p.evaluate(() => { const s = [...document.querySelectorAll("#blocContact [data-contact], #blocContact button, #blocContact label")].find(x => /SMS|WhatsApp|Appel/.test(x.textContent)); s && s.click(); });
    await p.click("[data-envoyer-commande]"); await p.waitForTimeout(1200);
    assert.ok(commande, "commande non envoyée"); assert.equal(commande.codePostal, "69001"); assert.equal(commande.ville, "Lyon"); ok("la commande part avec le code postal et la ville");
    await p.evaluate(() => { location.hash = "#/suivi"; }); await p.waitForTimeout(1500);
    const txt = await p.evaluate(() => document.querySelector('.vue[data-vue="suivi"]').innerText);
    assert.match(txt, /Adresse : 12 rue de la Paix, 69001 Lyon/, txt.slice(0, 600)); ok("page de suivi : « Adresse : 12 rue de la Paix, 69001 Lyon »");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
