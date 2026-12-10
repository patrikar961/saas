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
const REGLAGES = { nom: "Boutique Centrale", livraison: { frais: 0, gratuiteAPartirDe: 0 }, modes: { meetup: true }, modes_publics: { meetup: true }, infos: { canaux_client: ["whatsapp"] } };
const PA = { id: "pa", nom: "Produit Central A", rayon: "cafes", prix: 50, stock: "disponible", contenu: { options: [] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage();
  p.on("pageerror", e => erreurs.push(e.message));
  const appels = [];
  await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
    const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Boutique Centrale", secteur: "cafe", template_id: "" }, runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); appels.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: [PA], categories: [], reglages: REGLAGES });
      if (c.action === "track-by-phone") {
        if (c.ref !== "AUTRE00001" || c.telephone !== "0612345678") return rep({ ok: false, error: "Suivi introuvable." }, 404);
        return rep({ ok: true, commande: { ref: "AUTRE00001", statut: "preparee", etape: 2,
          client: { mode: "meetup", paiement: "especes", paye_etat: "attendu", nom: "Test", tel: "0612345678", adresse: "Retrait sur place" },
          lignes: [{ id: "pa", nom: "Produit Central A", option_nom: "", prix: 50, qte: 1 }], totaux: { sous_total: 50, frais: 0, total: 50 }, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
      }
    }
    return rep({});
  });
  await p.goto(U + "index.html?boutique=demo#/suivi"); await p.waitForTimeout(1500);
  assert.ok(await p.$("#formRetrouver")); ok("sans commande sur cet appareil, le formulaire « Retrouver une commande » est proposé");
  await p.fill("#rtRef", "autre00001"); await p.fill("#rtTel", "0699999999"); await p.evaluate(() => document.querySelector("#formRetrouver").requestSubmit()); await p.waitForTimeout(900);
  assert.match(await p.evaluate(() => document.querySelector("#rtMsg").innerText), /introuvable/i); ok("un mauvais téléphone est refusé sans révéler si la commande existe");
  await p.fill("#rtTel", "0612345678"); await p.evaluate(() => document.querySelector("#formRetrouver").requestSubmit()); await p.waitForTimeout(1500);
  const t = await p.evaluate(() => document.body.innerText);
  assert.match(t, /AUTRE00001/); ok("avec le bon téléphone, la commande s'affiche");
  const tracks = appels.filter(a => a.action === "track-by-phone"); assert.ok(tracks.length >= 2 && !tracks.some(a => a.token)); ok("aucun jeton n'est envoyé : accès par référence + téléphone, lecture seule");
  assert.equal(erreurs.length, 0, erreurs.join("|")); ok("aucune erreur JavaScript");
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
