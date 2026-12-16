"use strict";
/* Test NAVIGATEUR V224 : accès assistance.
   1. Commerçant : Réglages → Ma boutique → « Assistance ShopTavitrine » : autoriser 7 jours, voir le journal, arrêter.
   2. Assistance (administrateur autorisé) : bandeau « Mode assistance », Telegram / notifications / paiements réservés au commerçant. */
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
async function ouvrir(b, U, role, etat) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 }), p = await ctx.newPage(); const envois = [], erreurs = [];
  p.on("pageerror", e => erreurs.push(e.message));
  await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
  await p.route(CENTRAL + "/**", async r => {
    const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Mon Café", secteur: "cafe", template_id: "" }, runtime_ready: true });
    if (u.includes("platform-billing")) return role === "assistance" ? rep({ ok: false, error: "Aucune boutique active pour ce compte." }, 403) : rep({ ok: true, offre: "complete", historique: true, prix: {} });
    if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}"); envois.push(c);
      if (c.resource === "assistance") {
        if (c.action === "autoriser") etat.fin = new Date(Date.now() + c.data.heures * 3600e3).toISOString();
        if (c.action === "arreter") etat.fin = null;
        return rep({ assistance: { role, fin: etat.fin, journal: etat.journal } }); }
      if (c.resource === "settings") return rep({ settings: { donnees: { nom: "Mon Café" } } });
      if (c.resource === "telegram") return rep({ telegram: { mode: "off", partage_disponible: true } });
      return rep({ items: [] }); }
    return rep({});
  });
  await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
  return { ctx, p, envois, erreurs };
}
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    /* 1. Commerçant */
    const etat = { fin: null, journal: [{ ressource: "products", action: "save", cree_le: "2026-12-16T10:00:00Z" }] };
    let s = await ouvrir(b, U, "proprietaire", etat);
    await s.p.evaluate(() => { const t = [...document.querySelectorAll("[data-tab]")].find(x => x.getAttribute("data-tab") === "settings"); if (t) t.click(); }); await s.p.waitForTimeout(500);
    await s.p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const sect = () => s.p.evaluate(() => { const h = [...document.querySelectorAll("details.c46-acc>summary")].find(x => /Assistance ShopTavitrine/.test(x.textContent)); return h ? h.parentElement.querySelector(".c46-acc-body").innerText : ""; });
    let txt = await sect(); assert.match(txt, /sans donner vos identifiants/); assert.match(txt, /Aucun accès autorisé/);
    const groupe = await s.p.evaluate(() => { const h = [...document.querySelectorAll("details.c46-acc>summary")].find(x => /Assistance ShopTavitrine/.test(x.textContent)); return h.closest("details.c46-groupe").getAttribute("data-groupe"); });
    assert.equal(groupe, "boutique"); ok("Réglages → Ma boutique → « Assistance ShopTavitrine » : aucun accès au départ, sans identifiants");
    await s.p.click('[data-c46="assist-on"][data-heures="168"]'); await s.p.waitForTimeout(600);
    const dem = s.envois.find(e => e.resource === "assistance" && e.action === "autoriser"); assert.deepEqual(dem.data, { heures: 168 });
    await s.p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    txt = await sect(); assert.match(txt, /Assistance autorisée jusqu’au/); assert.match(txt, /Dernières interventions/); assert.match(txt, /produits/);
    ok("« 7 jours » : accès autorisé, date de fin et journal des interventions affichés");
    if (process.env.SHOT) { await s.p.evaluate(() => { const h = [...document.querySelectorAll("details.c46-acc>summary")].find(x => /Assistance ShopTavitrine/.test(x.textContent)); h.scrollIntoView({ block: "start" }); scrollBy(0, -80); }); await s.p.waitForTimeout(300); await s.p.screenshot({ path: process.env.SHOT }); }
    await s.p.click('[data-c46="assist-off"]'); await s.p.waitForTimeout(500);
    assert.ok(s.envois.some(e => e.resource === "assistance" && e.action === "arreter")); ok("« Arrêter l’accès maintenant » coupe l'accès");
    assert.equal(await s.p.$(".c46-assistance-bandeau"), null); assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close();
    /* 2. Assistance */
    s = await ouvrir(b, U, "assistance", { fin: new Date(Date.now() + 86400e3).toISOString(), journal: [] });
    const band = await s.p.textContent(".c46-assistance-bandeau"); assert.match(band, /Mode assistance ShopTavitrine/); assert.match(band, /journal/);
    ok("administrateur autorisé : bandeau « Mode assistance » avec la date de fin");
    await s.p.evaluate(() => { const t = [...document.querySelectorAll("[data-tab]")].find(x => x.getAttribute("data-tab") === "settings"); if (t) t.click(); }); await s.p.waitForTimeout(500);
    const r2 = await s.p.evaluate(() => document.querySelector("#c46-root, body").innerText);
    assert.doesNotMatch(r2, /Assistance ShopTavitrine\n/); assert.equal(await s.p.$('[data-c46="tg-link"]'), null); assert.equal(await s.p.$('[data-c46="push-on"]'), null);
    assert.equal(await s.p.$(".c46-alertes-etat"), null);
    ok("en assistance : ni liaison Telegram, ni notifications, ni gestion des autorisations (réservés au commerçant)");
    assert.equal(s.erreurs.length, 0, s.erreurs.join("|")); await s.ctx.close(); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
