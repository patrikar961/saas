"use strict";
/* Test NAVIGATEUR V226 : fenêtre « Dernière étape » repensée.
   1. Emoji choisi par le commerçant en grand, nom de la boutique, « Commande … reçue », frise des 5 étapes, bouton visible, « Plus tard » discret.
   2. Sans emoji : le logo de la boutique.
   3. Gestion : le commerçant choisit son emoji (Réglages → Prévenir mes clients) ; il est enregistré dans les réglages publics. */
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
let REG = REGLAGES;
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
      if (c.action === "catalogue") return rep({ ok: true, produits: [{ id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: "disponible", contenu: { options: [] } }], categories: [{ id: "r", nom: "Tout" }], reglages: REG });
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
    REG = Object.assign({}, REGLAGES, { accueil: Object.assign({}, REGLAGES.accueil, { emoji_suivi: "👑" }) });
    let s = await ouvrir(b, U, "iPhone 13", { dsf: process.env.SHOT ? 2 : 1 });
    await s.ctx.route(/\/icones\/cloche\.svg$/, r => r.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#f5c542"/></svg>' }));
    await commander(s, "whatsapp", "inactif");
    const f = await s.p.evaluate(() => {
      const z = document.getElementById("tgFeuille"); if (!z) return null;
      const r = z.querySelector("[data-push-feuille]").getBoundingClientRect();
      return { emoji: (z.querySelector(".tg-emoji") || {}).textContent || "", img: !!z.querySelector("img.ai-logo"), txt: z.innerText,
        frise: z.querySelectorAll(".tg-frise li").length, fait: z.querySelectorAll(".tg-frise li.fait").length, visible: r.bottom <= innerHeight && r.top >= 0,
        plusTard: getComputedStyle(z.querySelector(".tg-plus-tard")).textDecorationLine };
    });
    assert.ok(f, "fenêtre affichée");
    assert.equal(f.emoji, "👑"); assert.equal(f.img, false);
    assert.match(f.txt, /Royal King/); assert.match(f.txt, /Commande PUSH000001 reçue/); assert.match(f.txt, /Dernière étape/i); assert.match(f.txt, /Suivez votre commande en direct/);
    ok("emoji du commerçant en grand, nom de la boutique et « Commande … reçue »");
    assert.equal(f.frise, 5); assert.equal(f.fait, 1); assert.match(f.txt, /Confirmée[\s\S]*Prête[\s\S]*En route[\s\S]*Livrée/);
    ok("frise des étapes : reçue → confirmée → prête → en route → livrée");
    assert.ok(f.visible); assert.equal(f.plusTard, "underline"); ok("« Activer les notifications » visible sans défiler, « Plus tard » discret");
    await s.p.waitForTimeout(400);
    assert.match(await s.p.getAttribute("[data-push-feuille] img.stv-ico-perso", "src"), /icones\/cloche\.svg$/);
    ok("icône personnelle docs/icones/cloche.svg utilisée dans le bouton quand elle existe");
    if (process.env.SHOT) await s.p.screenshot({ path: process.env.SHOT });
    await s.p.click(".tg-plus-tard"); await s.p.waitForTimeout(400); assert.equal(await s.p.$("#tgFeuille"), null); ok("« Plus tard » ferme la fenêtre");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();
    REG = REGLAGES;
    s = await ouvrir(b, U, "iPhone 13");
    await commander(s, "telegram", "inactif");
    const g = await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); return z ? { img: (z.querySelector("img.ai-logo") || {}).src || "", tg: !!z.querySelector(".tg-feuille__second svg, .tg-feuille__second img.stv-ico-perso")  /* V276 : icône dessinée, ou celle déposée dans docs/icones (telegram.png) */ } : null; });
    assert.equal(g.img, LOGO); assert.ok(g.tg); ok("sans emoji : le logo de la boutique ; « Plutôt sur Telegram » avec son icône");
    await s.ctx.close();
    /* 3. Gestion */
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const errs = [], saves = [];
    p.on("pageerror", e => errs.push(e.message));
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Mon Café", secteur: "cafe" }, runtime_ready: true });
      if (u.includes("platform-billing")) return rep({ ok: true, offre: "complete", historique: true, prix: {} });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "save") { saves.push(c.data); return rep({ settings: { donnees: c.data } }); }
        if (c.resource === "settings") return rep({ settings: { donnees: { nom: "Mon Café", livraison: { frais: 0, gratuiteAPartirDe: 0 } } } });
        if (c.resource === "assistance") return rep({ assistance: { role: "proprietaire", fin: null, journal: [] } });
        if (c.resource === "telegram") return rep({ telegram: { mode: "off" } });
        return rep({ items: [] }); }
      return rep({ ok: true, items: [] });
    });
    await p.goto(U + "gestion.html?boutique=demo"); await p.waitForTimeout(1800);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="settings"]'); if (t) t.click(); }); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.match(await p.textContent("body"), /Votre emoji sur la fenêtre de suivi/);
    const groupe = await p.evaluate(() => document.getElementById("c46-r-a-emoji").closest("details.c46-groupe").getAttribute("data-groupe"));
    assert.equal(groupe, "clients"); ok("gestion : « Votre emoji sur la fenêtre de suivi » dans Prévenir mes clients");
    await p.click('[data-c46="emoji-suivi"][data-emoji="🔥"]');
    assert.equal(await p.inputValue("#c46-r-a-emoji"), "🔥");
    await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700);
    assert.ok(saves.length && saves[saves.length - 1].accueil && saves[saves.length - 1].accueil.emoji_suivi === "🔥", JSON.stringify(saves.map(x => x.accueil)));
    ok("un appui sur 🔥 puis « Enregistrer » : l'emoji est enregistré");
    assert.equal(errs.length, 0, errs.join("|")); await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
