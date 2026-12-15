"use strict";
/* Test NAVIGATEUR V213 : expérience client facile.
   1. Commande avec Telegram : plus d'identifiant à recopier quand la boutique a un bot (champ facultatif, replié).
   2. Suivi : encadré « Activer le suivi Telegram » qui ouvre le bot avec s_<REF>_<boutique>.
   3. « Recommander la même chose » : même produit ET même variante ; un article épuisé est signalé. */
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
const REGLAGES = { nom: "Mon Haz", infos: { secteur: "cafe", canaux_client: ["whatsapp", "telegram"] }, modes: { meetup: true }, modes_publics: { meetup: true, livraison: false }, livraison: { frais: 0, gratuiteAPartirDe: 0 } };
const PRODUITS = (epuise) => [
  { id: "p1", nom: "T-shirt", rayon: "r", prix: 20, stock: "disponible", contenu: { options: [{ id: "o1", nom: "S" }, { id: "o2", nom: "XL" }] } },
  { id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: epuise ? "rupture" : "disponible", contenu: { options: [] } }];
async function page(b, U, o) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const erreurs = [], envois = [];
  p.on("pageerror", e => erreurs.push(e.message));
  await p.addInitScript(() => { window.open = () => null; });
  if (o.suivi) await p.addInitScript(() => {
    localStorage.setItem("corner69.mesRefs.v1", JSON.stringify(["TGREF00001"]));
    localStorage.setItem("corner69.central.suivi.mon-haz", JSON.stringify({ TGREF00001: "jeton-de-suivi-1234" }));
  });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => {
    const u = r.request().url(), rep = x => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: Object.assign({ slug: "mon-haz", nom: "Mon Haz", secteur: "cafe", template_id: "c69-06", fonctions: { bot: true, notifications: true } }, o.bot ? { telegram_bot: o.bot } : {}), runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); envois.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: PRODUITS(o.epuise), categories: [{ id: "r", nom: "Tout" }], reglages: REGLAGES });
      if (c.action === "track") return rep({ ok: true, commande: { ref: "TGREF00001", statut: o.statut || "recue", etape: 0,
        client: { mode: "meetup", paiement: "especes", paye_etat: "attendu", nom: "Léa", tel: "0612345678", contact_canal: "telegram", contact_valeur: o.valeur || "" },
        lignes: [{ id: "p1", nom: "T-shirt", option: "o2", option_nom: "XL", prix: 20, qte: 2 }, { id: "p2", nom: "Casquette", option: "", option_nom: "", prix: 15, qte: 1 }],
        totaux: { sous_total: 55, frais: 0, total: 55 }, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
      return rep({ ok: true });
    }
    return rep({});
  });
  return { ctx, p, erreurs, envois };
}
async function ouvrirSuivi(p, U) {
  await p.goto(U + "index.html?boutique=mon-haz#/suivi"); await p.waitForTimeout(1800);
  await p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
  const v = await p.$("[data-voir-ref]"); if (v) { await v.click(); await p.waitForTimeout(1200); }
}
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  try {
    /* 1. Formulaire de commande */
    let s = await page(b, U, { bot: "Shopetavitrinebot" });
    await s.p.goto(U + "index.html?boutique=mon-haz"); await s.p.waitForTimeout(1800);
    await s.p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    await s.p.evaluate(() => { localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "p2", option: undefined, qte: 1 }])); location.hash = "#/commander"; });
    await s.p.reload(); await s.p.waitForTimeout(1500);
    await s.p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="telegram"]'); if (c) c.click(); }); await s.p.waitForTimeout(400);
    const bloc = await s.p.evaluate(() => { const e = document.querySelector("[data-tg-sans-id]"); return e ? { texte: e.innerText, ouvert: e.querySelector("details").open } : null; });
    assert.ok(bloc, "encadré « Rien à recopier » présent"); assert.match(bloc.texte, /Rien à recopier/); assert.equal(bloc.ouvert, false);
    ok("avec le bot de la boutique : « Rien à recopier », l'identifiant est replié et facultatif");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();

    s = await page(b, U, {});
    await s.p.goto(U + "index.html?boutique=mon-haz#/commander"); await s.p.waitForTimeout(1800);
    await s.p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    await s.p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="telegram"]'); if (c) c.click(); }); await s.p.waitForTimeout(400);
    assert.equal(await s.p.$("[data-tg-sans-id]"), null); assert.ok(await s.p.$("#cTelegram")); ok("sans bot connu : l'ancien champ d'identifiant reste en place");
    await s.ctx.close();

    /* 2. Suivi : activation Telegram */
    s = await page(b, U, { bot: "Shopetavitrinebot", suivi: true }); await ouvrirSuivi(s.p, U);
    const lien = await s.p.evaluate(() => { const a = document.querySelector("[data-activer-tg]"); return a ? a.getAttribute("href") : ""; });
    assert.equal(lien, "https://t.me/Shopetavitrinebot?start=s_TGREF00001_mon-haz"); ok("suivi : « Activer le suivi Telegram » ouvre le bot avec s_<REF>_<boutique>");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();

    s = await page(b, U, { bot: "Shopetavitrinebot", suivi: true, valeur: "123456789" }); await ouvrirSuivi(s.p, U);
    assert.equal(await s.p.$("[data-activer-tg]"), null); ok("déjà relié (identifiant connu) : pas d'encadré d'activation");
    await s.ctx.close();
    s = await page(b, U, { bot: "Shopetavitrinebot", suivi: true, statut: "annulee" }); await ouvrirSuivi(s.p, U);
    assert.equal(await s.p.$("[data-activer-tg]"), null); ok("commande annulée : pas d'encadré d'activation");
    await s.ctx.close();

    /* 3. Recommander */
    s = await page(b, U, { bot: "Shopetavitrinebot", suivi: true }); await ouvrirSuivi(s.p, U);
    assert.match(await s.p.innerText("[data-ajouter-panier]"), /Recommander la même chose/);
    await s.p.click("[data-ajouter-panier]"); await s.p.waitForTimeout(600);
    let panier = await s.p.evaluate(() => JSON.parse(localStorage.getItem("corner69.panier.v1") || "[]"));
    assert.deepEqual([panier[0].id, panier[0].option, panier[0].qte], ["p1", "o2", 2]);
    assert.deepEqual([panier[1].id, panier[1].qte], ["p2", 1]); ok("Recommander : même produit, même variante (XL) et même quantité");
    assert.match(await s.p.evaluate(() => location.hash), /commander/); ok("tout est disponible : direction la validation de commande");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();

    s = await page(b, U, { bot: "Shopetavitrinebot", suivi: true, epuise: true }); await ouvrirSuivi(s.p, U);
    await s.p.click("[data-ajouter-panier]"); await s.p.waitForTimeout(600);
    panier = await s.p.evaluate(() => JSON.parse(localStorage.getItem("corner69.panier.v1") || "[]"));
    assert.deepEqual(panier.map(l => l.id), ["p1"]); assert.match(await s.p.evaluate(() => location.hash), /panier/);
    assert.match(await s.p.evaluate(() => document.body.innerText), /plus disponible/); ok("article épuisé : non ajouté, signalé, et on reste sur le panier");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close(); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
