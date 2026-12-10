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
const REGLAGES = { nom: "Boutique Centrale", livraison: { frais: 0, gratuiteAPartirDe: 0 }, modes: { meetup: true }, modes_publics: { meetup: true },
  parrainage: { actif: true, type: "pct", filleul: 10, parrain: 5, minimum: 0, max_remise: 0 }, infos: { canaux_client: ["whatsapp"] } };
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
      if (c.action === "catalogue") return rep({ ok: true, produits: [PA], categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages: REGLAGES });
      if (c.action === "verify-referral") return c.code === "C69-ABCDE" ? rep({ ok: true, remise: 5 }) : rep({ ok: false, error: "Code parrainage inconnu.", reason: "code_unknown" }, 404);
      if (c.action === "create-order") return rep({ ok: true, ref: "PAR0000001", jeton: "j".repeat(64), statut: "en_cours", etape: 0, total: 45, frais: 0, sous_total: 50, remise: 5 });
      if (c.action === "my-referral") return rep({ ok: true, code: "C69-MINE1", filleuls: 2, en_attente: 0, gains: 5 });
      if (c.action === "track") return rep({ ok: true, commande: { ref: "PAR0000001", statut: "en_cours", etape: 0,
        client: { mode: "meetup", paiement: "especes", paye_etat: "attendu", nom: "Test Client", tel: "0612345678", adresse: "Retrait sur place", contact_canal: "whatsapp", contact_valeur: "0612345678" },
        lignes: [{ id: "pa", nom: "Produit Central A", option_nom: "", prix: 50, qte: 1 }], totaux: { sous_total: 50, frais: 0, remise_parrainage: 5, total: 45 }, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
    }
    return rep({});
  });
  const Q = "index.html?boutique=demo";
  await p.goto(U + Q); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(200);
  await p.goto(U + Q + "&v=2#/commander"); await p.waitForTimeout(1500);
  assert.ok(await p.$("#cParrain"), "champ code parrainage absent"); ok("le champ code parrainage s'affiche quand le commerçant l'active");
  await p.fill("#cTel", "0612345678"); await p.fill("#cParrain", "c69-zzzzz"); await p.evaluate(() => document.querySelector("#cParrain").blur()); await p.waitForTimeout(800);
  assert.match(await p.evaluate(() => document.body.innerText), /inconnu/i); ok("un code inconnu est refusé avec le message du serveur");
  await p.fill("#cParrain", "c69-abcde"); await p.evaluate(() => document.querySelector("#cParrain").blur()); await p.waitForTimeout(800);
  const ver = appels.filter(a => a.action === "verify-referral").pop(); assert.equal(ver.code, "C69-ABCDE"); assert.equal(ver.sous_total, 50); ok("la vérification part au serveur avec le code et le sous-total");
  assert.match(await p.evaluate(() => document.body.innerText), /remise de 5/i); ok("la remise confirmée par le serveur s'affiche");
  const tel = await p.inputValue("#cTel"); console.log("tel conservé après vérification :", JSON.stringify(tel));
  await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678");
  await p.evaluate(() => { const bt = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (bt) bt.click(); });
  await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1500);
  const cmd = appels.find(a => a.action === "create-order"); assert.ok(cmd, "pas de création de commande");
  assert.equal(cmd.codeParrain, "C69-ABCDE"); ok("la commande transmet le code parrainage (le serveur recalcule la remise)");
  await p.goto(U + Q + "&v=3#/compte"); await p.waitForTimeout(2000);
  assert.match(await p.evaluate(() => document.body.innerText), /C69-MINE1/); ok("« Mon code parrainage » affiche le code créé par le serveur après la première commande");
  assert.ok(appels.some(a => a.action === "my-referral" && a.token.length === 64)); ok("le code est demandé avec la référence et le jeton de suivi de cet appareil");
  assert.equal(erreurs.length, 0, erreurs.join("|")); ok("aucune erreur JavaScript");
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
