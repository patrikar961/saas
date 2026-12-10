"use strict";
/* Test NAVIGATEUR V120 : envoi de colis + paiement déclaratif (crypto) en mode central (faux serveur).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-central-envoi-v120.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const ADR = "TXyzAdresseCryptoDeTest1234567890abcd";
const REGLAGES = { nom: "Boutique Centrale", livraison: { frais: 4, gratuiteAPartirDe: 0 }, crypto_adresse: ADR, crypto_reseau: "USDT TRC20",
  modes: { meetup: true, livraison: true, envoi: true }, modes_publics: { meetup: true, livraison: true, envoi: true }, infos: { canaux_client: ["whatsapp"] } };
const PA = { id: "pa", nom: "Produit Central A", rayon: "cafes", prix: 12.5, stock: "disponible", contenu: { options: [] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage();
  p.on("pageerror", e => erreurs.push(e.message));
  const appels = []; let paye = "attendu";
  const HASH = "0x" + "ab".repeat(32);
  await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
    const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Boutique Centrale", secteur: "cafe", template_id: "" }, runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); appels.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: [PA], categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages: REGLAGES });
      if (c.action === "create-order") return rep({ ok: true, ref: "ENV0000001", jeton: "j".repeat(64), statut: "en_cours", etape: 0, total: 29, frais: 4, sous_total: 25 });
      if (c.action === "declare-payment") { paye = "declare"; return rep({ ok: true, etat: "declare", message: "Paiement déclaré. La boutique vérifie et vous confirme." }); }
      if (c.action === "track") return rep({ ok: true, commande: { ref: "ENV0000001", statut: "en_cours", etape: 0,
        client: { mode: "envoi", paiement: "crypto", paye_etat: paye, nom: "Test Client", tel: "0612345678", adresse: "1 rue du Port", ville: "Lorient", code_postal: "56100", contact_canal: "whatsapp", contact_valeur: "0612345678", hash_crypto: paye === "declare" ? HASH : "" },
        lignes: [{ id: "pa", nom: "Produit Central A", option_nom: "", prix: 12.5, qte: 2 }], totaux: { sous_total: 25, frais: 4, total: 29 }, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
    }
    return rep({});
  });
  const Q = "index.html?boutique=demo";
  await p.goto(U + Q); await p.waitForTimeout(1500);
  for (let k = 0; k < 2; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(150); }
  await p.goto(U + Q + "&v=2#/commander"); await p.waitForTimeout(1500);
  const modes = await p.evaluate(() => [...document.querySelectorAll("[data-mode]")].map(x => x.getAttribute("data-mode")));
  assert.ok(modes.includes("envoi"), "mode envoi absent : " + modes); ok("le mode « envoi de colis » est proposé quand le commerçant l'ouvre");
  await p.evaluate(() => document.querySelector('[data-mode="envoi"]').click()); await p.waitForTimeout(400);
  const moyens = await p.evaluate(() => [...document.querySelectorAll("[data-moyen]")].map(x => x.getAttribute("data-moyen")));
  assert.deepEqual(moyens.sort(), ["crypto", "pcs", "virement"]); ok("envoi : crypto, PCS et virement proposés, jamais les espèces");
  await p.evaluate(() => document.querySelector('[data-moyen="crypto"]').click());
  await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678");
  const adr = await p.$("#cAdr"); if (adr) await p.fill("#cAdr", "1 rue du Port");
  const cp = await p.$("#cCp"); if (cp) await p.fill("#cCp", "56100");
  const vi = await p.$("#cVille"); if (vi) await p.fill("#cVille", "Lorient");
  await p.evaluate(() => { const bt = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (bt) bt.click(); });
  await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1500);
  const cmd = appels.find(a => a.action === "create-order"); assert.ok(cmd, "pas de création de commande");
  assert.equal(cmd.mode, "envoi"); assert.equal(cmd.paiement, "crypto"); ok("la commande part avec mode envoi et paiement crypto");
  const page = await p.evaluate(() => document.body.innerText);
  assert.ok(page.includes(ADR)); assert.match(page, /USDT TRC20/); ok("l'adresse crypto publiée par le commerçant est affichée au client");
  assert.match(page, /colis partira dès que la boutique/i); ok("le client est prévenu que rien ne part avant confirmation");
  await p.fill("#decHash", "abc"); await p.evaluate(() => document.querySelector("[data-declarer]").requestSubmit ? document.querySelector("[data-declarer]").requestSubmit() : document.querySelector("[data-declarer]").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })));
  await p.waitForTimeout(500);
  assert.ok(!appels.some(a => a.action === "declare-payment")); ok("un hash invalide est refusé côté navigateur sans appel serveur");
  await p.fill("#decHash", HASH);
  await p.evaluate(() => { const f = document.querySelector("[data-declarer]"); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })); });
  await p.waitForTimeout(1200);
  const dec = appels.find(a => a.action === "declare-payment"); assert.ok(dec, "déclaration non envoyée");
  assert.equal(dec.ref, "ENV0000001"); assert.equal(dec.token, "j".repeat(64)); assert.equal(dec.moyen, "crypto"); assert.equal(dec.valeur, HASH);
  ok("la déclaration est envoyée au serveur avec la référence, le jeton et le hash");
  await p.goto(U + Q + "&v=3#/suivi"); await p.waitForTimeout(2000);
  const suivi = await p.evaluate(() => document.body.innerText);
  assert.match(suivi, /déclaré|à vérifier/i); ok("le suivi affiche le paiement déclaré à vérifier");
  assert.equal(erreurs.length, 0, erreurs.join("|")); ok("aucune erreur JavaScript");
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
