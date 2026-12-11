"use strict";
/* Test NAVIGATEUR V162 : préchargeur personnalisé du commerçant.
   1) Gestion : interrupteur, dépôt d'image, 18 styles, curseurs +/−, couleurs, plein écran, enregistrement.
   2) Vitrine : le préchargeur du commerçant s'affiche (résolveur), puis dès le début de la visite suivante (mémoire).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-prechargeur-v162.js */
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
const PNG = fs.readFileSync(path.join(DOCS, "logo", "icon-192.png"));
const IMG_URL = CENTRAL + "/storage/v1/object/public/corner69-tenant-media/b1/catalog/11111111-2222-3333-4444-555555555555.png";
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    /* ---------- 1) Gestion ---------- */
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    let stocke = { nom: "Mon Haz", theme: "cyan-glace", modes: { meetup: true } }; const envois = []; const uploads = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("/storage/")) return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Mon Haz", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-media-api")) { uploads.push(r.request().postData() || ""); return rep({ media: { type: "image", url: IMG_URL, path: "b1/catalog/11111111-2222-3333-4444-555555555555.png", name: "logo.png" } }); }
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message + " @ " + (e.stack || "").split("\n").slice(0,3).join(" | ")));
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const actif = await p.$("#c46-r-pl-actif"); assert.ok(actif); assert.equal(await actif.isChecked(), false); ok("rubrique « Préchargeur » avec interrupteur, désactivée par défaut");
    const tuiles = await p.$$eval("[data-pl-pick]", xs => xs.map(x => x.getAttribute("data-pl-pick")));
    assert.ok(tuiles.length >= 18, "styles : " + tuiles.length); ok(tuiles.length + " styles proposés, chacun avec son aperçu animé");
    assert.match(await p.evaluate(() => document.querySelector('[data-live="prechargeur"]').innerText), /désactivé/i); ok("aperçu : indique que le préchargeur est désactivé");
    await p.setInputFiles("#c46-pl-file", { name: "logo.png", mimeType: "image/png", buffer: PNG }); await p.waitForTimeout(800);
    assert.equal(uploads.length, 1); assert.ok(await actif.isChecked()); ok("déposer un logo l'envoie et active le préchargeur");
    assert.ok(await p.evaluate((u) => !!document.querySelector('[data-live="prechargeur"] img[src="' + u + '"]'), IMG_URL)); ok("l'aperçu affiche le logo déposé");
    await p.click('[data-pl-pick="orbite"]'); await p.waitForTimeout(100);
    assert.ok(await p.$('[data-live="prechargeur"] .stv-pl--orbite')); ok("toucher un style l'applique à l'aperçu (Orbite)");
    const tl0 = Number(await p.inputValue("#c46-r-pl-tl"));
    await p.click('[data-pas="c46-r-pl-tl"][data-d="1"]'); await p.click('[data-pas="c46-r-pl-tl"][data-d="1"]'); await p.waitForTimeout(80);
    assert.equal(Number(await p.inputValue("#c46-r-pl-tl")), tl0 + 8);
    assert.match(await p.getAttribute('[data-live="prechargeur"] .stv-pl', "style"), new RegExp("--pl-logo:" + (tl0 + 8) + "px")); ok("bouton + : taille du logo augmentée et visible dans l'aperçu");
    await p.click('[data-pas="c46-r-pl-ta"][data-d="-1"]'); await p.waitForTimeout(80);
    assert.equal(await p.inputValue("#c46-r-pl-ta"), "95"); ok("bouton − : taille de l'animation diminuée (95 %)");
    await p.evaluate(() => { const r = document.getElementById("c46-r-pl-ta"); r.value = "200"; r.dispatchEvent(new Event("input", { bubbles: true })); }); await p.waitForTimeout(80);
    assert.match(await p.getAttribute('[data-live="prechargeur"] .stv-pl', "style"), /--pl-s:2/); ok("le curseur règle aussi la taille (200 %)");
    await p.click('[data-pl-cible="couleur"][data-pl-val="#ec4899"]'); await p.click('[data-pl-cible="fond"][data-pl-val="#ffffff"]'); await p.waitForTimeout(80);
    assert.match(await p.getAttribute('[data-live="prechargeur"] .stv-pl', "style"), /--pl-c:#ec4899/); ok("couleur de l'animation choisie dans la palette");
    await p.selectOption("#c46-r-pl-forme", "cercle"); await p.waitForTimeout(80);
    assert.ok(await p.$('[data-live="prechargeur"] .stv-pl--f-cercle')); ok("forme du logo : rond");
    await p.click('[data-c46="pl-plein"]'); await p.waitForTimeout(150);
    assert.ok(await p.$(".c46-pl-plein .stv-pl--orbite")); await p.click(".c46-pl-plein"); assert.equal(await p.$(".c46-pl-plein"), null); ok("« Voir en plein écran » montre le vrai rendu, un toucher le ferme");
    await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700);
    const pl = envois.pop().prechargeur;
    assert.deepEqual({ ...pl, image: pl.image && pl.image.path }, { actif: true, style: "orbite", forme: "cercle", image: "b1/catalog/11111111-2222-3333-4444-555555555555.png", taille_logo: tl0 + 8, taille: 200, couleur: "#ec4899", fond: "#ffffff", nom: true });
    ok("tout est enregistré : style, forme, image, tailles, couleurs, nom");
    await p.reload(); await p.waitForTimeout(2200); await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.equal(await p.inputValue("#c46-r-pl-style"), "orbite"); assert.equal(await p.inputValue("#c46-r-pl-ta"), "200"); ok("après rechargement, les choix sont relus");
    await p.click('[data-c46="pl-retirer"]'); await p.waitForTimeout(80);
    assert.equal(await p.evaluate(() => !!document.querySelector('[data-live="prechargeur"] img')), false); ok("« Retirer l'image » revient à l'initiale de la boutique");
    assert.doesNotMatch(await p.evaluate(() => document.body.innerText), /supabase|json/i); ok("aucun jargon technique");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript dans la gestion");
    await ctx.close();

    /* ---------- 2) Vitrine ---------- */
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }); const err2 = [];
    let PL = { actif: true, style: "points", forme: "cercle", image: { url: IMG_URL }, taille_logo: 120, taille: 100, couleur: "#22d3ee", fond: "#000000", nom: true, titre: "Mon Haz" };
    let lent = 0;
    await c2.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("/storage/")) return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
      if (u.includes("boutique-resolve")) { if (lent) await new Promise(ok => setTimeout(ok, lent)); return rep({ boutique: { id: "b1", slug: "gazier", nom: "Mon Haz", secteur: "cafe", template_id: "", prechargeur: PL }, runtime_ready: true }); }
      if (u.includes("tenant-storefront-api")) { await new Promise(ok => setTimeout(ok, 500)); return rep({ ok: true, produits: [], categories: [], reglages: { modes: { meetup: true } }, avis: [] }); }
      return rep({});
    });
    const v = await c2.newPage(); v.on("pageerror", e => err2.push(e.message));
    await v.goto(U + "index.html?boutique=gazier", { waitUntil: "domcontentloaded" });
    await v.waitForSelector("#chargeEcran .stv-pl", { timeout: 4000 });
    const r1 = await v.evaluate(() => { const e = document.querySelector("#chargeEcran .stv-pl"); return { cls: e.className, img: !!e.querySelector("img"), nom: (e.querySelector(".stv-pl__nom") || {}).textContent, fond: document.getElementById("chargeEcran").style.getPropertyValue("--pl-fond") }; });
    assert.match(r1.cls, /stv-pl--points/); assert.ok(r1.img); assert.equal(r1.nom, "Mon Haz"); assert.equal(r1.fond, "#000000");
    ok("vitrine : le préchargeur du commerçant s'affiche (style, logo, nom, fond)");
    await v.waitForSelector("#chargeEcran", { state: "detached", timeout: 6000 }); ok("il disparaît une fois la boutique chargée");
    lent = 1500; const v2 = await c2.newPage(); v2.on("pageerror", e => err2.push(e.message));
    await v2.goto(U + "index.html?boutique=gazier", { waitUntil: "domcontentloaded" });
    assert.ok(await v2.evaluate(() => !!document.querySelector("#chargeEcran .stv-pl--points")), "pas affiché avant la réponse du serveur"); ok("visite suivante : affiché tout de suite, avant même la réponse du serveur");
    await v2.waitForSelector("#chargeEcran", { state: "detached", timeout: 8000 });
    PL = null; lent = 0; const v3 = await c2.newPage(); v3.on("pageerror", e => err2.push(e.message));
    await v3.goto(U + "index.html?boutique=gazier"); await v3.waitForTimeout(2500);
    assert.equal(await v3.evaluate(() => localStorage.getItem("stv.prechargeur.gazier")), null); ok("désactivé par le commerçant : la mémoire est effacée");
    const v4 = await c2.newPage(); await v4.goto(U + "index.html?boutique=gazier", { waitUntil: "domcontentloaded" });
    assert.equal(await v4.evaluate(() => !!document.querySelector("#chargeEcran .stv-pl")), false); ok("et la barre de chargement neutre revient");
    assert.deepEqual(err2, [], err2.join(" | ")); ok("aucune erreur JavaScript dans la vitrine");
    await c2.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
