"use strict";
/* Test NAVIGATEUR V298 : vérification — la photo / vidéo prise arrive même si la page a été redessinée pendant que la caméra
   était ouverte ; choix possible dans la galerie ; pas de rechargement automatique pendant la prise. Base : test V230 : vérification d'identité DANS la boutique.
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
    const s = await ouvrir(b, U, "iPhone 13");
    await commander(s, "whatsapp", "inactif");
    await s.p.evaluate(() => { const z = document.getElementById("tgFeuille"); if (z) z.remove(); });
    await s.p.waitForSelector(".verif-boutique", { timeout: 6000 });
    /* 1. deux façons par élément : caméra (capture) et galerie (sans capture) */
    const champs = await s.p.$$eval("[data-verif-fichier]", x => x.map(i => [i.getAttribute("data-verif-fichier"), i.getAttribute("capture") || "", i.getAttribute("accept")]));
    assert.deepEqual(champs, [["piece", "environment", "image/*"], ["piece", "", "image/*"], ["selfie", "user", "video/*"], ["selfie", "", "video/*"]]);
    const t = (await s.p.textContent(".verif-boutique")).replace(/\s+/g, " ");
    assert.match(t, /ou choisir une photo dans ma galerie/); assert.match(t, /ou choisir une vidéo déjà filmée/);
    ok("chaque élément : « appareil photo » ou « choisir dans ma galerie »");
    /* 2. caméra ouverte, la page est redessinée pendant ce temps, puis la photo est validée → elle part quand même */
    VERIF.length = 0;
    const [fc] = await Promise.all([s.p.waitForEvent("filechooser"), s.p.click('[data-verif-tuile="piece"]')]);
    const occ = await s.p.evaluate(() => window.STV_OCCUPE_JUSQUA - Date.now());
    assert.ok(occ > 60000, "délai " + occ); ok("caméra ouverte : aucun rechargement automatique de la page pendant la prise");
    await s.p.evaluate(() => { const bl = document.querySelector(".verif-boutique"); bl.outerHTML = bl.outerHTML; });
    await fc.setFiles({ name: "piece.jpg", mimeType: "image/jpeg", buffer: IMG }); await s.p.waitForTimeout(900);
    const dep = VERIF.filter(v => v.action === "deposer"), puts = VERIF.filter(v => v.put);
    assert.equal(dep.length, 1, JSON.stringify(VERIF)); assert.equal(dep[0].kind, "piece"); assert.equal(puts.length, 1);
    assert.match(await s.p.textContent('[data-verif-etat="piece"]'), /Envoyé/);
    assert.equal(await s.p.evaluate(() => window.STV_OCCUPE_JUSQUA), 0);
    ok("page redessinée pendant la prise : la photo est bien envoyée (une seule fois) et la tuile passe à « ✓ Envoyé »");
    /* 3. selfie choisi dans la galerie → envoyé, vérification terminée */
    await s.p.setInputFiles('[data-verif-galerie="selfie"] input', { name: "selfie.mov", mimeType: "video/quicktime", buffer: VID }); await s.p.waitForTimeout(900);
    const d2 = VERIF.filter(v => v.action === "deposer" && v.kind === "selfie");
    assert.equal(d2.length, 1); assert.equal(d2[0].mime, "video/quicktime");
    assert.match(await s.p.textContent("[data-verif-msg]"), /Bien reçu/);
    assert.equal(await s.p.isVisible('[data-verif-galerie="selfie"]'), false);
    ok("selfie choisi dans la galerie (vidéo iPhone .mov) : envoyé, « Bien reçu »");
    assert.deepEqual(s.erreurs, [], s.erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await s.ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
