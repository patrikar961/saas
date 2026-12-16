"use strict";
/* Test NAVIGATEUR V228 : le son des vidéos s'arrête quand on quitte la fiche produit, qu'on change de page ou d'onglet. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium, devices; try { ({ chromium, devices } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const LOGO = CENTRAL + "/storage/v1/object/public/corner69-tenant-media/b1/catalog/logo.png";
const PNG = fs.readFileSync(path.join(DOCS, "logo", "icon-192.png"));
const REGLAGES = { nom: "Royal King", infos: { secteur: "cafe", canaux_client: ["whatsapp", "telegram"] }, modes: { meetup: true }, modes_publics: { meetup: true, livraison: false },
  livraison: { frais: 0, gratuiteAPartirDe: 0 }, accueil: { actif: true, delai: 0, titre: "Installer l’appli", telegram: true } };
async function ouvrir(b, U, appareil, o = {}) {
  const ctx = await b.newContext(Object.assign({}, devices[appareil], { deviceScaleFactor: o.dsf || 1 })), p = await ctx.newPage(); const erreurs = [], envois = [];
  p.on("pageerror", e => erreurs.push(e.message));
  await p.addInitScript(() => { window.open = () => null; });
  if (o.init) await p.addInitScript(o.init);
  await ctx.route(/^https?:\/\/(?!localhost)/, r => {
    const u = r.request().url(), rep = x => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
    if (u === LOGO) return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (!u.startsWith(CENTRAL)) return r.abort();
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "mon-haz", nom: "Royal King", secteur: "cafe", template_id: "c69-06", fonctions: { bot: true, notifications: true }, telegram_bot: "Shopetavitrinebot",
      prechargeur: { actif: true, style: "rebond", image: { url: LOGO }, titre: "Royal King" } }, runtime_ready: true });
    if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); envois.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: [{ id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: "disponible", video: "https://exemple.test/v.mp4", contenu: { options: [], media_gallery: [{ type: "video", url: "https://exemple.test/v.mp4" }] } }], categories: [{ id: "r", nom: "Tout" }], reglages: REGLAGES });
      if (c.action === "create-order") return rep({ ok: true, ref: "PUSH000001", jeton: "jeton-1234567890abcdef", statut: "en_cours", etape: 0, total: 15, frais: 0, sous_total: 15 });
      return rep({ ok: true });
    }
    return rep({});
  });
  await p.goto(U + "index.html?boutique=mon-haz" + (o.hash || "")); await p.waitForTimeout(o.attente || 2200);
  return { ctx, p, erreurs, envois };
}
async function commander(s, canal, stub) {
  await s.p.evaluate((st) => {
    document.querySelectorAll("#accueilInvite").forEach(x => x.remove());
    window.__push = [];
    window.STVPush = { enLigne: true, etat: () => Promise.resolve(st), activerClient: (sl, r, j) => { window.__push.push([sl, r, j]); return Promise.resolve({ ok: true }); } };
    localStorage.setItem("corner69.panier.v1", JSON.stringify([{ id: "p2", qte: 1 }])); location.hash = "#/commander";
  }, stub);
  await s.p.reload(); await s.p.waitForTimeout(1600);
  await s.p.evaluate((st) => { document.querySelectorAll("#accueilInvite").forEach(x => x.remove()); window.__push = []; window.STVPush = { enLigne: true, etat: () => Promise.resolve(st), activerClient: (sl, r, j) => { window.__push.push([sl, r, j]); return Promise.resolve({ ok: true }); } }; }, stub);
  await s.p.fill("#cNom", "Léa Test").catch(() => {}); await s.p.fill("#cTel", "0612345678").catch(() => {});
  await s.p.evaluate((canal) => { const c = document.querySelector('#blocContact [data-contact="' + canal + '"]'); if (c) c.click(); }, canal);
  await s.p.waitForTimeout(300);
  await s.p.evaluate(() => { document.querySelectorAll('input[type="checkbox"][required]').forEach(x => { if (!x.checked) x.click(); }); });
  await s.p.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => /Confirmer la commande/.test(x.textContent)); if (b) b.click(); });
  await s.p.waitForTimeout(1500);
}
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };
  try {
    const s = await ouvrir(b, U, "iPhone 13");
    await s.p.evaluate(() => {
      // Lecture simulée : le navigateur de test n'a pas de vraie vidéo à jouer.
      window.__pauses = 0;
      Object.defineProperty(HTMLMediaElement.prototype, "paused", { configurable: true, get() { return !this.__joue; } });
      HTMLMediaElement.prototype.pause = function () { this.__joue = false; window.__pauses++; };
    });
    await s.p.evaluate(() => { const x = document.querySelector(".accueil-invite"); if (x) x.remove(); });
    await s.p.evaluate(() => document.querySelector('[data-ouvrir="p2"]').click()); await s.p.waitForTimeout(500);
    const lance = () => s.p.evaluate(() => { const v = document.querySelector('[data-vue="fiche"] video'); if (!v) return false; v.__joue = true; return true; });
    assert.ok(await lance(), "vidéo présente sur la fiche");
    await s.p.evaluate(() => document.querySelector('[data-vue="fiche"] [data-retour]').click()); await s.p.waitForTimeout(400);
    assert.equal(await s.p.evaluate(() => { const v = document.querySelector('[data-vue="fiche"] video'); return v ? v.paused : true; }), true);
    ok("retour depuis la fiche produit : la vidéo s'arrête");
    await s.p.evaluate(() => document.querySelector('[data-ouvrir="p2"]').click()); await s.p.waitForTimeout(400);
    assert.ok(await lance());
    await s.p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    assert.equal(await s.p.evaluate(() => document.querySelector('[data-vue="fiche"] video').paused), true);
    ok("autre onglet ou application en arrière-plan : la vidéo s'arrête");
    await s.p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); });
    assert.ok(await lance());
    await s.p.evaluate(() => { const o = document.querySelector('.onglet[data-aller="panier"]') || document.querySelector('[data-aller="panier"]'); o.click(); }); await s.p.waitForTimeout(400);
    assert.equal(await s.p.evaluate(() => document.querySelector('[data-vue="fiche"] video').paused), true);
    ok("passage à une autre page de la boutique (panier) : la vidéo s'arrête");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
