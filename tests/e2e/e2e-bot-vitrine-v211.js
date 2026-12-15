"use strict";
/* Test NAVIGATEUR V211 : réglages du bot de la boutique (Réglages → Messages du bot).
   Lien de la boutique, image d'accueil, message d'accueil, boutons du menu, relais, annuaire, aperçu en direct, enregistrement. */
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
const IMG_URL = CENTRAL + "/storage/v1/object/public/corner69-tenant-media/b1/catalog/aaaaaaaa-2222-3333-4444-555555555555.png";
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: U.replace(/\/$/, "") });
    let stocke = { nom: "Mon Café", bot: { accueil: "Salut !", signature: "— Le Café" } }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("/storage/")) return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Mon Café", secteur: "cafe", template_id: "", telegram_bot: "Shopetavitrinebot" }, runtime_ready: true });
      if (u.includes("tenant-media-api")) return rep({ media: { type: "image", url: IMG_URL, path: "b1/catalog/aaaaaaaa-2222-3333-4444-555555555555.png", name: "accueil.png" } });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const lien = await p.textContent("[data-bot-lien]");
    assert.equal(lien, "https://t.me/Shopetavitrinebot?start=b_demo"); ok("lien de la boutique dans le bot affiché : " + lien);
    await p.click('[data-c46="bot-copier"]'); await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), lien); ok("« Copier le lien » copie le lien");
    const apercu = () => p.evaluate(() => document.querySelector('[data-live="botvitrine"]').innerText);
    assert.match(await apercu(), /Mon Café/); assert.match(await apercu(), /Salut !/); ok("aperçu : nom de la boutique et message d'accueil");
    assert.deepEqual(await p.$$eval('[data-live="botvitrine"] .c46-tgclavier span', x => x.map(s => s.textContent)), ["🛍️ Voir la boutique", "📦 Suivre ma commande"]);
    ok("menu par défaut : « Voir la boutique » et « Suivre ma commande »");
    await p.fill("#c46-bot-accueil", "Bonjour 👋 Commandez ici !"); await p.waitForTimeout(80);
    assert.match(await apercu(), /Commandez ici/); ok("le message d'accueil se met à jour en direct");
    await p.setInputFiles("#c46-bot-file", { name: "accueil.png", mimeType: "image/png", buffer: PNG }); await p.waitForTimeout(800);
    assert.ok(await p.$('[data-live="botvitrine"] img[src="' + IMG_URL + '"]')); ok("image d'accueil déposée et visible dans l'aperçu");
    await p.click('[data-c46="bm-ajouter"]'); await p.waitForTimeout(80);
    const lignes = await p.$$("[data-bm]"); assert.equal(lignes.length, 3);
    const der = lignes[2];
    assert.equal(await der.$eval(".c46-bm-type", s => s.value), "texte"); assert.equal(await der.$eval(".c46-bm-texte", t => t.hidden), false);
    await (await der.$(".c46-bm-lib")).fill("🕘 Horaires"); await (await der.$(".c46-bm-texte")).fill("Du mardi au samedi, 10 h – 19 h"); await p.waitForTimeout(80);
    assert.match(await apercu(), /🕘 Horaires/); ok("bouton « texte » ajouté : son nom apparaît dans l'aperçu");
    await p.click('[data-c46="bm-ajouter"]'); const l4 = (await p.$$("[data-bm]"))[3];
    await (await l4.$(".c46-bm-type")).selectOption("whatsapp"); await p.waitForTimeout(80);
    assert.equal(await l4.$eval(".c46-bm-texte", t => t.hidden), true); ok("bouton WhatsApp : pas de zone de texte");
    for (let i = 0; i < 4; i++) await p.click('[data-c46="bm-ajouter"]');
    assert.equal((await p.$$("[data-bm]")).length, 6); ok("6 boutons au maximum");
    const l6 = await p.$$("[data-bm]"); await (await l6[5].$('[data-c46="bm-retirer"]')).click(); await (await l6[4].$('[data-c46="bm-retirer"]')).click();
    assert.equal((await p.$$("[data-bm]")).length, 4); ok("« ✕ » retire un bouton");
    assert.equal(await p.isChecked("#c46-bot-relais"), true); assert.equal(await p.isChecked("#c46-bot-annuaire"), false);
    await p.check("#c46-bot-annuaire"); await p.uncheck("#c46-bot-relais"); await p.waitForTimeout(80);
    assert.doesNotMatch(await apercu(), /transmis directement/); ok("relais (activé par défaut) et annuaire (désactivé par défaut) réglables");
    await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(800);
    const d = envois.at(-1); assert.ok(d && d.bot, "réglages envoyés");
    assert.equal(d.bot.accueil, "Bonjour 👋 Commandez ici !"); assert.equal(d.bot.signature, "— Le Café");
    assert.deepEqual(d.bot.image, { path: "b1/catalog/aaaaaaaa-2222-3333-4444-555555555555.png", url: IMG_URL });
    assert.deepEqual(d.bot.menu.map(m => m.type), ["boutique", "suivi", "texte", "whatsapp"]);
    assert.deepEqual(d.bot.menu[2], { type: "texte", libelle: "🕘 Horaires", texte: "Du mardi au samedi, 10 h – 19 h" });
    assert.equal(d.bot.relais, false); assert.equal(d.bot.annuaire, true); ok("tout est enregistré : accueil, image, menu, relais, annuaire (signature conservée)");
    await p.reload(); await p.waitForTimeout(2200); await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.equal((await p.$$("[data-bm]")).length, 4); assert.equal(await p.isChecked("#c46-bot-annuaire"), true);
    assert.ok(await p.$('[data-live="botvitrine"] img')); ok("après rechargement : menu, image et cases retrouvés");
    await p.click('[data-c46="bot-img-retirer"]'); await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(800);
    assert.equal(envois.at(-1).bot.image, null); ok("« Retirer l'image » l'enlève à l'enregistrement");
    assert.equal(erreurs.length, 0, erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
