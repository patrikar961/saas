"use strict";
/* Test NAVIGATEUR V115 : page livreur en mode central (faux serveur) avec fausse géolocalisation.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-livreur-gps-v115.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co", CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 }, geolocation: { latitude: 47.748, longitude: -3.366, accuracy: 12 }, permissions: ["geolocation"] });
    const appels = []; let gpsAutorise = true, etapeServeur = 2;
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
      if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-courier-api")) {
        const c = JSON.parse(r.request().postData() || "{}"); appels.push(c);
        if (c.action === "login") return rep({ ok: true, session: "sess1" });
        if (c.action === "tour") return rep({ ok: true, livreur: "Léo", suivi_gps_client: gpsAutorise, commandes: [{ ref: "C69-T1", client_nom: "Client", client_tel: "0612345678", adresse: "1 rue du Port", code_postal: "56100", ville: "Lorient", etape: etapeServeur, statut: "en_cours", paiement: "especes", total: 20, cree_le: new Date().toISOString(), articles: [] }] });
        if (c.action === "mark") { etapeServeur = c.etape; return rep({ ok: true, etape: c.etape, statut: "en_cours" }); }
        return rep({ ok: true });
      }
      return rep({});
    });
    const p = await ctx.newPage(), erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    const nb = (a) => appels.filter(c => c.action === a).length;
    await p.goto(U + "livreur.html?boutique=demo"); await p.waitForTimeout(2200);
    await p.fill("#lMdp", "secret"); await p.click("#lEntrer"); await p.waitForTimeout(1800);
    /* 1. le partage autorisé par le commerçant est proposé dès la connexion (sans attendre un rafraîchissement) */
    let txt = await p.evaluate(() => document.querySelector("[data-carte-moi]").textContent);
    assert.match(txt, /Partager ma position avec les clients/, txt); ok("dès la connexion, le bouton propose « Partager ma position avec les clients »");
    assert.match(await p.evaluate(() => document.querySelector("[data-gps-info]").textContent), /Le commerçant a activé le suivi GPS/); ok("le texte d'information confirme l'activation par le commerçant");
    assert.equal(nb("geo-live"), 0); ok("aucune position envoyée avant le consentement du livreur");
    /* 2. « Partir » (étape 3, en route), puis partage : la position ne part que pour une livraison en route */
    await p.evaluate(() => document.querySelector("[data-livre][data-etape]").click()); await p.waitForTimeout(1200);
    assert.equal(nb("mark"), 1); assert.equal(appels.find(c => c.action === "mark").etape, 3); ok("« Partir » marque la commande en route (étape 3) côté serveur");
    await p.evaluate(() => document.querySelector("[data-carte-moi]").click()); await p.waitForTimeout(2000);
    assert.ok(nb("geo-live") >= 1, "geo-live attendu : " + appels.map(c => c.action)); ok("après consentement, la position est envoyée (geo-live)");
    const live = appels.find(c => c.action === "geo-live"); assert.equal(live.ref, "C69-T1"); assert.ok(Math.abs(live.lat - 47.748) < 0.001); ok("la position envoyée correspond à la commande en cours");
    /* 3. arrêt volontaire */
    await p.evaluate(() => document.querySelector("[data-carte-moi]").click()); await p.waitForTimeout(1500);
    assert.ok(nb("geo-stop") >= 1); ok("l'arrêt volontaire purge la position côté serveur (geo-stop)");
    /* 4. partage puis Quitter : purge avant fermeture de session */
    await p.evaluate(() => document.querySelector("[data-carte-moi]").click()); await p.waitForTimeout(1500);
    const avant = nb("geo-stop"); await p.click("#lQuitter"); await p.waitForTimeout(2500);
    assert.ok(nb("geo-stop") > avant); assert.ok(await p.$("#lEntrer")); ok("« Quitter » purge la position puis revient à l'écran de connexion");
    /* 5. commerçant qui retire l'autorisation : le bouton redevient local */
    gpsAutorise = false; await p.fill("#lMdp", "secret"); await p.click("#lEntrer"); await p.waitForTimeout(1800);
    txt = await p.evaluate(() => document.querySelector("[data-carte-moi]").textContent);
    assert.match(txt, /Voir ma position sur la carte/); assert.ok(!/Partager ma position avec les clients/.test(txt)); ok("si le commerçant n'autorise pas le suivi, la position reste locale");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
