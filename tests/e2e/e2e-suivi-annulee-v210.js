"use strict";
/* Test NAVIGATEUR V210 : une commande annulée (depuis le bot ou le tableau de bord) s'affiche « Commande annulée »
   dans le suivi du client, et plus « Commande reçue ». Une commande en cours garde sa frise. */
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
async function essai(b, U, statut, etape) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const erreurs = [];
  p.on("pageerror", e => erreurs.push(e.message));
  await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
    const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Boutique Centrale", secteur: "cafe", template_id: "" }, runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}");
      if (c.action === "catalogue") return rep({ ok: true, produits: [], categories: [], reglages: REGLAGES });
      if (c.action === "track-by-phone") return rep({ ok: true, commande: { ref: "ANNUL00001", statut, etape,
        client: { mode: "livraison", paiement: "especes", paye_etat: "attendu", nom: "Test", tel: "0612345678", adresse: "1 rue Test" },
        lignes: [{ id: "pa", nom: "Produit A", option_nom: "", prix: 50, qte: 1 }], totaux: { sous_total: 50, frais: 0, total: 50 },
        cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
    }
    return rep({});
  });
  await p.goto(U + "index.html?boutique=demo#/suivi"); await p.waitForTimeout(1500);
  await p.fill("#rtRef", "ANNUL00001"); await p.fill("#rtTel", "0612345678");
  await p.evaluate(() => document.querySelector("#formRetrouver").requestSubmit()); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({ etat: (document.querySelector(".suivi-tete__etat") || {}).innerText || "",
    frise: !!document.querySelector("#suiviContenu .frise"), bandeau: (document.querySelector(".suivi-annulee") || {}).innerText || "",
    position: !!document.querySelector("#positionLivreurClient"), push: !!document.querySelector("#pushSuivi"), texte: document.querySelector("#suiviContenu").innerText }));
  await ctx.close(); return Object.assign(r, { erreurs });
}
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  let r = await essai(b, U, "annulee", 0);
  assert.match(r.etat, /Commande annulée/); assert.doesNotMatch(r.etat, /reçue/i); ok("commande annulée : l'en-tête dit « Commande annulée », plus « Commande reçue »");
  assert.equal(r.frise, false); assert.match(r.bandeau, /annulée par la boutique/); ok("la frise des étapes est remplacée par un bandeau d'annulation");
  assert.equal(r.position, false); assert.equal(r.push, false); ok("ni position du livreur ni « Me prévenir » pour une commande annulée");
  assert.match(r.texte, /Produit A/); ok("les articles restent visibles");
  assert.equal(r.erreurs.length, 0, r.erreurs.join("|"));
  r = await essai(b, U, "preparee", 2);
  assert.equal(r.frise, true); assert.equal(r.bandeau, ""); assert.doesNotMatch(r.etat, /annulée/); ok("commande en cours : la frise habituelle est inchangée");
  assert.equal(r.erreurs.length, 0, r.erreurs.join("|")); ok("aucune erreur JavaScript");
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
