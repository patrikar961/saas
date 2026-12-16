"use strict";
/* Test NAVIGATEUR V220 :
   1. Icône de l'application = logo de la boutique (apple-touch-icon sur iPhone, manifeste sur Android), gardée en mémoire.
   2. Fenêtre d'installation repensée : logo, avantages (notifications de suivi), 2 étapes illustrées sur iPhone, bouton visible.
   3. « Dernière étape » après la commande : bouton « Activer les notifications » qui relie CETTE commande à ce téléphone ;
      téléphone déjà autorisé → relié tout seul, sans fenêtre. */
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
      if (c.action === "catalogue") return rep({ ok: true, produits: [{ id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: "disponible", contenu: { options: [] } }], categories: [{ id: "r", nom: "Tout" }], reglages: REGLAGES });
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
    /* 1 + 2 : iPhone */
    let s = await ouvrir(b, U, "iPhone 13", { dsf: process.env.SHOT ? 2 : 1 });
    const ic = await s.p.evaluate(() => [...document.querySelectorAll('link[rel="apple-touch-icon"]')].map(l => l.getAttribute("href")));
    assert.ok(ic.length >= 1 && ic.every(h => h === LOGO), "apple-touch-icon : " + ic.join(","));
    assert.equal(await s.p.evaluate(() => localStorage.getItem("stv.icone.mon-haz")), LOGO);
    ok("iPhone : l'icône ajoutée à l'écran d'accueil est le logo de la boutique (gardé pour la visite suivante)");
    const f = await s.p.evaluate(() => {
      const z = document.getElementById("accueilInvite"); if (!z) return null;
      const btn = z.querySelector(".accueil-invite__ok").getBoundingClientRect();
      return { logo: (z.querySelector("img.ai-logo") || {}).src || "", txt: z.innerText, etapes: z.querySelectorAll(".ai-etapes li svg").length, btnVisible: btn.bottom <= innerHeight && btn.top >= 0 };
    });
    if (process.env.SHOT) await s.p.screenshot({ path: process.env.SHOT });
    assert.ok(f, "fenêtre d'installation affichée");
    assert.equal(f.logo, LOGO); assert.match(f.txt, /Royal King/); assert.match(f.txt, /suivi de vos commandes en notification/);
    assert.equal(f.etapes, 2); assert.match(f.txt, /Partager/); assert.match(f.txt, /Sur l’écran d’accueil/);
    ok("fenêtre d'installation : logo et nom de la boutique, avantage « notifications de suivi », 2 étapes illustrées");
    assert.ok(f.btnVisible, "le bouton est visible sans faire défiler"); ok("le bouton est visible sans faire défiler (iPhone 13)");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();
    /* Visite suivante : icône déjà en place avant même la réponse du serveur. */
    s = await ouvrir(b, U, "iPhone 13", { init: () => localStorage.setItem("stv.icone.mon-haz", "https://wsvhjliujvgsarjcnuzt.supabase.co/storage/v1/object/public/corner69-tenant-media/b1/catalog/logo.png"), attente: 50 });
    assert.equal(await s.p.evaluate(() => (document.querySelector('link[rel="apple-touch-icon"]') || {}).getAttribute && document.querySelector('link[rel="apple-touch-icon"]').getAttribute("href")), LOGO);
    ok("visite suivante : le logo est en place dès le chargement"); await s.ctx.close();
    /* Android : manifeste avec le logo. */
    s = await ouvrir(b, U, "Pixel 5");
    const man = await s.p.evaluate(() => { const l = document.querySelector('link[rel="manifest"]'); return l ? decodeURIComponent(l.getAttribute("href").split(",").slice(1).join(",")) : ""; });
    const m = JSON.parse(man || "{}"); assert.equal((m.icons || [])[0] && m.icons[0].src, LOGO); assert.equal(m.name, "Royal King");
    ok("Android : le manifeste de l'application utilise le logo et le nom de la boutique");
    await s.ctx.close();
    /* 3 : « Dernière étape » avec notifications. */
    s = await ouvrir(b, U, "Pixel 5");
    await commander(s, "whatsapp", "inactif");
    const fe = await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); return z ? { push: !!z.querySelector("[data-push-feuille]"), tg: !!z.querySelector("[data-tg-feuille-ok]"), txt: z.innerText } : null; });
    assert.ok(fe && fe.push && !fe.tg, JSON.stringify(fe)); assert.match(fe.txt, /PUSH000001/);
    await s.p.click("[data-push-feuille]"); await s.p.waitForTimeout(400);
    assert.deepEqual(await s.p.evaluate(() => window.__push), [["mon-haz", "PUSH000001", "jeton-1234567890abcdef"]]);
    assert.equal(await s.p.$("#tgFeuille"), null);
    ok("après la commande : « Activer les notifications » relie CETTE commande à ce téléphone en un appui");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();
    s = await ouvrir(b, U, "Pixel 5");
    await commander(s, "telegram", "inactif");
    const fe2 = await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); return z ? { push: !!z.querySelector("[data-push-feuille]"), tg: (z.querySelector("[data-tg-feuille-ok]") || {}).href || "" } : null; });
    assert.ok(fe2 && fe2.push && /start=s_PUSH000001_mon-haz/.test(fe2.tg), JSON.stringify(fe2));
    ok("client Telegram : notifications proposées, avec « Plutôt sur Telegram » en second choix"); await s.ctx.close();
    s = await ouvrir(b, U, "Pixel 5");
    await commander(s, "whatsapp", "actif");
    await s.p.waitForTimeout(300);
    assert.equal(await s.p.$("#tgFeuille"), null);
    assert.deepEqual(await s.p.evaluate(() => window.__push), [["mon-haz", "PUSH000001", "jeton-1234567890abcdef"]]);
    ok("téléphone déjà autorisé : la nouvelle commande est suivie toute seule, sans fenêtre");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close(); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
