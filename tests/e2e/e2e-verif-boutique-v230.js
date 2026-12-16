"use strict";
/* Test NAVIGATEUR V230 : vérification d'identité DANS la boutique.
   1. Client (première commande) : 2 tuiles « Photo de votre pièce » / « Selfie vidéo », envoi direct, « Bien reçu », sans WhatsApp ni Telegram.
   2. Envoi en échec : message clair + boutons WhatsApp de secours.
   3. Commerçant : « Voir la pièce et le selfie » sur la commande, puis décision → documents effacés. */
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
  livraison: { frais: 0, gratuiteAPartirDe: 0 }, accueil: { actif: false }, contact: [{ cle: "whatsapp", valeur: "0612345678" }], verification_clients: { actif: true, texte: "Je suis {nom}, commande {ref}", canaux: ["whatsapp"] } };
let VERIF_KO = false; const VERIF = [];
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
    if (u.includes("/functions/v1/verif-api")) { const c = JSON.parse(r.request().postData() || "{}"); VERIF.push(c);
      if (c.action === "etat") return rep({ ok: true, a_faire: true, recus: [] });
      if (c.action === "deposer") return rep({ ok: true, upload: { url: CENTRAL + "/storage/v1/object/upload/sign/corner69-verif/" + c.kind + "?token=t" } });
      if (c.action === "fini") return rep({ ok: true, recus: ["piece", "selfie"] }); return rep({ ok: true }); }
    if (u.includes("/storage/v1/object/upload/sign/")) { VERIF.push({ put: u.split("corner69-verif/")[1].split("?")[0], methode: r.request().method() });
      return VERIF_KO ? r.fulfill({ status: 500, body: "{}" }) : r.fulfill({ status: 200, contentType: "application/json", body: "{}" }); }
    if (u.includes("tenant-storefront-api")) {
      const c = JSON.parse(r.request().postData() || "{}"); envois.push(c);
      if (c.action === "catalogue") return rep({ ok: true, produits: [{ id: "p2", nom: "Casquette", rayon: "r", prix: 15, stock: "disponible", contenu: { options: [] } }], categories: [{ id: "r", nom: "Tout" }], reglages: REGLAGES });
      if (c.action === "create-order") return rep({ ok: true, ref: "PUSH000001", jeton: "jeton-1234567890abcdef", statut: "en_cours", etape: 0, total: 15, frais: 0, sous_total: 15, verification: "a_faire" });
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
  const IMG = PNG, VID = Buffer.from("0000001866747970", "hex");
  try {
    let s = await ouvrir(b, U, "iPhone 13", { dsf: process.env.SHOT ? 2 : 1 });
    const avis = await s.p.evaluate(() => { location.hash = "#/commander"; return true; });
    await commander(s, "whatsapp", "inactif");
    await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); if (z) z.remove(); });
    await s.p.waitForSelector(".verif-boutique", { timeout: 6000 });
    const t = (await s.p.textContent(".verif-boutique")).replace(/\s+/g, " ");
    assert.match(t, /Photo de votre pièce d’identité/); assert.match(t, /Selfie vidéo de 3 à 5 secondes/); assert.match(t, /Je suis Léa Test, commande PUSH000001/);
    assert.match(t, /Seule la boutique voit ces documents/);
    assert.equal(await s.p.isVisible("[data-verif-secours]"), false); assert.equal(await s.p.$$eval(".verif-boutique [data-verif-canal]:not([hidden])", x => x.filter(e => e.offsetParent).length), 0);
    assert.equal(await s.p.getAttribute('[data-verif-fichier="piece"]', "accept"), "image/*"); assert.equal(await s.p.getAttribute('[data-verif-fichier="selfie"]', "capture"), "user");
    ok("première commande : 2 tuiles dans la page (photo de la pièce, selfie vidéo avec le texte), aucun canal à ouvrir");
    if (process.env.SHOT) { await s.p.evaluate(() => document.querySelector(".verif-boutique").scrollIntoView()); await s.p.waitForTimeout(200); await s.p.screenshot({ path: process.env.SHOT }); }
    await s.p.setInputFiles('[data-verif-fichier="piece"]', { name: "piece.png", mimeType: "image/png", buffer: IMG }); await s.p.waitForTimeout(600);
    assert.match(await s.p.textContent("[data-verif-msg]"), /Il reste le selfie vidéo/);
    assert.equal(await s.p.getAttribute('[data-verif-tuile="piece"]', "class"), "verif-tuile fait");
    const dep = VERIF.find(x => x.action === "deposer"); assert.deepEqual([dep.kind, dep.mime, dep.ref, dep.token, dep.slug], ["piece", "image/png", "PUSH000001", "jeton-1234567890abcdef", "mon-haz"]);
    assert.ok(VERIF.some(x => x.put === "piece" && x.methode === "PUT"));
    ok("photo de la pièce : déposée avec la référence et le jeton de la commande, tuile cochée, « il reste le selfie »");
    await s.p.setInputFiles('[data-verif-fichier="selfie"]', { name: "selfie.mp4", mimeType: "video/mp4", buffer: VID }); await s.p.waitForTimeout(800);
    assert.ok(VERIF.some(x => x.action === "fini"));
    assert.match(await s.p.textContent("[data-verif-msg]"), /Bien reçu ! La boutique vérifie et confirme votre commande/);
    ok("selfie envoyé : « Bien reçu », la boutique est prévenue, plus rien à faire");
    if (process.env.SHOT2) { await s.p.evaluate(() => document.querySelector(".verif-boutique").scrollIntoView()); await s.p.waitForTimeout(200); await s.p.screenshot({ path: process.env.SHOT2 }); }
    assert.deepEqual(s.erreurs, []); await s.ctx.close();
    /* 2. Échec */
    VERIF_KO = true; VERIF.length = 0;
    s = await ouvrir(b, U, "iPhone 13"); await commander(s, "whatsapp", "inactif");
    await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); if (z) z.remove(); });
    await s.p.waitForSelector(".verif-boutique", { timeout: 6000 });
    await s.p.setInputFiles('[data-verif-fichier="piece"]', { name: "piece.png", mimeType: "image/png", buffer: IMG }); await s.p.waitForTimeout(600);
    assert.match(await s.p.textContent("[data-verif-msg]"), /Envoi interrompu/); assert.equal(await s.p.isVisible("[data-verif-secours]"), true);
    assert.match(await s.p.getAttribute('[data-verif-secours] [data-verif-canal="whatsapp"]', "href"), /^https:\/\/wa\.me\/33612345678/);
    ok("envoi en échec : message clair et WhatsApp proposé en secours seulement à ce moment");
    await s.ctx.close(); VERIF_KO = false;
    /* 3. Commerçant */
    for (const role of ["proprietaire", "assistance"]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const errs = [], appels = [];
      p.on("pageerror", e => errs.push(e.message));
      await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
      let commandes = [{ id: "11111111-1111-4111-8111-111111111111", ref: "PUSH000001", statut: "en_cours", cree_le: "2026-12-16T21:00:00Z", client: { nom: "Léa Test", tel: "0612345678", mode: "livraison", verification: "a_faire" }, lignes: [], totaux: { total: 15 } }];
      await p.route(CENTRAL + "/**", async r => {
        const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
        if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "mon-haz", nom: "Royal King", secteur: "cafe" }, runtime_ready: true });
        if (u.includes("platform-billing")) return rep({ ok: true, offre: "complete", historique: true, prix: {} });
        if (u.includes("verif-api")) { const c = JSON.parse(r.request().postData() || "{}"); appels.push(c);
          if (c.action === "voir") return rep({ ok: true, fichiers: [{ kind: "piece", mime: "image/png", url: LOGO }, { kind: "selfie", mime: "video/mp4", url: CENTRAL + "/storage/v1/object/sign/x.mp4" }] });
          return rep({ ok: true }); }
        if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
          if (c.resource === "orders" && c.action === "verif-client") { commandes[0] = { ...commandes[0], client: { ...commandes[0].client, verification: "verifiee" } }; return rep({ verification: "verifiee" }); }
          if (c.resource === "orders") return rep({ items: commandes });
          if (c.resource === "settings") return rep({ settings: { donnees: { nom: "Royal King" } } });
          if (c.resource === "assistance") return rep({ assistance: { role, fin: role === "assistance" ? "2027-01-01T00:00:00Z" : null, journal: [] } });
          if (c.resource === "telegram") return rep({ telegram: { mode: "off" } });
          return rep({ items: [] }); }
        if (u === LOGO) return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
        return rep({ ok: true, items: [] });
      });
      await p.goto(U + "gestion.html?boutique=mon-haz"); await p.waitForTimeout(1800);
      await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(500);
      await p.evaluate(() => { const b = document.querySelector('[data-c46="toggle-order-detail"]'); if (b) b.click(); }); await p.waitForTimeout(500);
      if (role === "assistance") {
        assert.equal(await p.$('[data-c46="verif-voir"]'), null); assert.match(await p.textContent(".c46-verif"), /visibles que par le commerçant/);
        ok("assistance ShopTavitrine : aucun accès aux documents d'identité");
        await ctx.close(); continue;
      }
      await p.click('[data-c46="verif-voir"]'); await p.waitForTimeout(600);
      assert.deepEqual(appels[0], { action: "voir", slug: "mon-haz", ref: "PUSH000001" });
      assert.equal(await p.getAttribute(".c46-verif-medias img", "src"), LOGO); assert.equal(await p.$$eval(".c46-verif-medias video", x => x.length), 1);
      ok("commerçant : « Voir la pièce et le selfie » affiche la photo et la vidéo sur la commande");
      if (process.env.SHOT3) await p.screenshot({ path: process.env.SHOT3 });
      await p.click('[data-c46="verif-client"][data-v="1"]'); await p.waitForTimeout(700);
      assert.ok(appels.some(c => c.action === "effacer" && c.ref === "PUSH000001"));
      ok("« Identité vérifiée » : les documents sont effacés tout de suite");
      assert.deepEqual(errs, []); await ctx.close();
    }
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
