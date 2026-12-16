"use strict";
/* V219 : juste après « Confirmer la commande » (Telegram choisi, identifiant laissé vide),
   la fenêtre « Dernière étape » s'ouvre d'elle-même avec le lien du bot (s_<REF>_<boutique>). Une seule fois par commande. */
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
async function passerCommande(b, U, bot, canal) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const erreurs = [], envois = [];
  p.on("pageerror", e => erreurs.push(e.message));
  await p.addInitScript(() => { window.open = () => null; localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "p2", qte: 1 }])); });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => {
    const u = r.request().url(), rep = x => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: Object.assign({ slug: "mon-haz", nom: "Mon Haz", secteur: "cafe", template_id: "c69-06", fonctions: { bot: true, notifications: true } }, bot ? { telegram_bot: bot } : {}), runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); envois.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: [{ id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: "disponible", contenu: { options: [] } }], categories: [{ id: "r", nom: "Tout" }], reglages: REGLAGES });
      if (c.action === "create-order") return rep({ ok: true, ref: "TGAUTO0001", jeton: "jeton-1234567890abcdef", statut: "en_cours", etape: 0, total: 15, frais: 0, sous_total: 15 });
      return rep({ ok: true });
    }
    return rep({});
  });
  await p.goto(U + "index.html?boutique=mon-haz#/commander"); await p.waitForTimeout(1800);
  await p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
  await p.waitForTimeout(300);
  await p.fill("#cNom", "Léa Test").catch(() => {});
  await p.fill("#cTel", "0612345678").catch(() => {});
  await p.evaluate((canal) => { const c = document.querySelector('#blocContact [data-contact="' + canal + '"]'); if (c) c.click(); }, canal);
  await p.waitForTimeout(300);
  await p.evaluate(() => { const cases = document.querySelectorAll('#vueCommander input[type="checkbox"], input[type="checkbox"][required]'); cases.forEach(x => { if (!x.checked) x.click(); }); });
  await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => /Confirmer la commande/.test(x.textContent)); if (b) b.click(); });
  await p.waitForTimeout(1500);
  return { ctx, p, erreurs, envois };
}
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  try {
    let s = await passerCommande(b, U, "Shopetavitrinebot", "telegram");
    const cree = s.envois.find(e => e.action === "create-order");
    assert.ok(cree, "la commande est envoyée (" + s.envois.map(e => e.action).join(",") + ")");
    assert.equal(cree.contact, "telegram"); assert.equal(cree.contactValeur || "", "");
    ok("commande passée avec Telegram, sans identifiant");
    if (process.env.SHOT) await s.p.screenshot({ path: process.env.SHOT });
    const f = await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); const a = z && z.querySelector("[data-tg-feuille-ok]"); return z ? { ouverte: z.classList.contains("ouverte"), href: a && a.getAttribute("href"), txt: z.innerText } : null; });
    assert.ok(f && f.ouverte, "la fenêtre s'ouvre d'elle-même");
    assert.equal(f.href, "https://t.me/Shopetavitrinebot?start=s_TGAUTO0001_mon-haz"); assert.match(f.txt, /Dernière étape/);
    ok("juste après la commande, « Dernière étape » s'ouvre avec le lien du bot qui relie la commande");
    await s.p.click("#tgFeuille [data-tg-plus-tard] >> nth=1"); await s.p.waitForTimeout(400);
    assert.equal(await s.p.$("#tgFeuille"), null); ok("« Plus tard » ferme la fenêtre");
    await s.p.evaluate(() => (window.location.hash = "#/suivi")); await s.p.waitForTimeout(400);
    assert.equal(await s.p.$("#tgFeuille"), null); ok("proposée une seule fois par commande");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();

    s = await passerCommande(b, U, "Shopetavitrinebot", "whatsapp");
    assert.ok(s.envois.find(e => e.action === "create-order"));
    assert.equal(await s.p.$("#tgFeuille"), null); ok("client WhatsApp : pas de fenêtre Telegram");
    await s.ctx.close();
    s = await passerCommande(b, U, "", "telegram");
    assert.equal(await s.p.$("#tgFeuille"), null); ok("boutique sans bot : pas de fenêtre");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close(); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
