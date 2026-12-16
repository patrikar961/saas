"use strict";
/* Test NAVIGATEUR V221 : le client qui revient n'a plus rien à retaper.
   1. Première commande : formulaire complet ; coordonnées, moyen de contact et mode gardés sur CE téléphone.
   2. Commande suivante : carte « Re-bonjour », formulaire replié, et « Confirmer » suffit (mêmes données envoyées).
   3. « Modifier » rouvre le formulaire ; « Ce n'est pas moi » efface tout. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const REGLAGES = { nom: "Mon Haz", infos: { secteur: "cafe", canaux_client: ["whatsapp", "telegram", "phone"] }, modes: { meetup: true, livraison: true },
  modes_publics: { meetup: true, livraison: true }, livraison: { frais: 3, gratuiteAPartirDe: 0, minimum: 0 } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); const erreurs = [], envois = [];
  p.on("pageerror", e => erreurs.push(e.message));
  await p.addInitScript(() => { window.open = () => null; });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => {
    const u = r.request().url(), rep = x => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "mon-haz", nom: "Mon Haz", secteur: "cafe", template_id: "c69-06", fonctions: { bot: true, notifications: true } }, runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); envois.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: [{ id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: "disponible", contenu: { options: [] } }], categories: [{ id: "r", nom: "Tout" }], reglages: REGLAGES });
      if (c.action === "create-order") return rep({ ok: true, ref: "HAB00000" + envois.filter(e => e.action === "create-order").length, jeton: "jeton-1234567890abcdef", statut: "en_cours", etape: 0, total: 18, frais: 3, sous_total: 15 });
      return rep({ ok: true });
    }
    return rep({});
  });
  const versCommande = async () => {
    await p.evaluate(() => { localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "p2", qte: 1 }])); localStorage.setItem("corner69.accueil.v3.vu", "true"); });
    await p.goto(U + "index.html?boutique=mon-haz#/commander"); await p.reload(); await p.waitForTimeout(1800);
    await p.evaluate(() => document.querySelectorAll("#accueilInvite,#tgFeuille").forEach(x => x.remove()));
  };
  const confirmer = async () => {
    await p.evaluate(() => { const bt = [...document.querySelectorAll("button")].find(x => /Confirmer la commande/.test(x.textContent)); if (bt) bt.click(); });
    await p.waitForTimeout(1300);
  };
  try {
    await p.goto(U + "index.html?boutique=mon-haz"); await p.waitForTimeout(800);
    /* 1. Première commande, en livraison. */
    await versCommande();
    assert.equal(await p.$(".carte-habitue"), null); ok("première visite : formulaire complet, pas de carte");
    await p.evaluate(() => { const m = document.querySelector('[data-mode="livraison"]'); if (m) m.click(); }); await p.waitForTimeout(300);
    await p.fill("#cNom", "Léa Martin"); await p.fill("#cTel", "06 12 34 56 78");
    await p.fill("#cAdr", "8 rue Cade"); await p.fill("#cCp", "13014"); await p.fill("#cVille", "Marseille");
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); }); await p.waitForTimeout(200);
    await confirmer();
    const c1 = envois.filter(e => e.action === "create-order")[0];
    assert.ok(c1, "première commande envoyée"); assert.equal(c1.mode, "livraison");
    ok("première commande passée (livraison, WhatsApp)");
    /* 2. Commande suivante : rien à retaper. */
    await versCommande();
    const carte = await p.evaluate(() => { const c = document.querySelector(".carte-habitue"); const f = document.getElementById("coordsForm"); return c ? { txt: c.innerText, cache: !!(f && f.hidden) } : null; });
    assert.ok(carte && carte.cache, "carte affichée et formulaire replié"); assert.match(carte.txt, /Re-bonjour Léa/); assert.match(carte.txt, /8 rue Cade, 13014 Marseille/);
    if (process.env.SHOT) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: process.env.SHOT }); }
    ok("client qui revient : carte « Re-bonjour Léa » avec ses coordonnées, formulaire replié");
    await confirmer();
    const c2 = envois.filter(e => e.action === "create-order")[1];
    assert.ok(c2, "deuxième commande envoyée en un seul appui");
    for (const k of ["nom", "telephone", "adresse", "codePostal", "ville", "mode", "contact"]) assert.equal(c2[k], c1[k], k);
    ok("un seul appui sur « Confirmer » : mêmes coordonnées, même mode (livraison), même moyen de contact");
    /* 3. Modifier / Ce n'est pas moi. */
    await versCommande();
    await p.click("[data-coords-modifier]"); await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => document.getElementById("coordsForm").hidden), false);
    assert.equal(await p.inputValue("#cNom"), "Léa Martin"); ok("« Modifier » rouvre le formulaire, déjà rempli");
    await versCommande();
    await p.click("[data-coords-pasmoi]"); await p.waitForTimeout(300);
    assert.equal(await p.inputValue("#cNom"), ""); assert.equal(await p.$(".carte-habitue"), null);
    const prof = await p.evaluate(() => JSON.parse(localStorage.getItem("corner69.profil.v1") || "{}"));
    assert.equal(prof.nom, ""); assert.equal(prof.telephone, ""); ok("« Ce n'est pas moi » efface les coordonnées de ce téléphone");
    assert.equal(erreurs.length, 0, erreurs.join("|")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
