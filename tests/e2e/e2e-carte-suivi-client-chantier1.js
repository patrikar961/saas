"use strict";
/* Test NAVIGATEUR — Chantier 1 : carte du suivi client (démo + connecté), écran mobile.
   Faux serveur central ; Leaflet est remplacé par un double de test qui enregistre les appels
   (cdnjs n'est pas joignable dans l'environnement de test). Le rendu réel des tuiles
   OpenStreetMap n'est donc PAS vérifié ici.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-carte-suivi-client-chantier1.js */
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
/* Double de Leaflet : mêmes méthodes que celles utilisées par app.js, appels journalisés. */
const FAUX_LEAFLET = `window.__carte = { maps: 0, removes: 0, markers: 0, opacity: [], latlng: [] };
(function(){ function chain(o){ return o; }
  window.L = {
    map: function(){ window.__carte.maps++; var m = { setView: function(){ return m; }, panTo: function(ll){ window.__carte.latlng.push(ll); return m; },
      invalidateSize: function(){}, remove: function(){ window.__carte.removes++; } }; return m; },
    tileLayer: function(){ var t = { addTo: function(){ return t; }, once: function(ev, cb){ if (window.__tuilesKo) setTimeout(cb, 10); return t; } }; return t; },
    marker: function(ll){ window.__carte.markers++; window.__carte.latlng.push(ll); var k = { addTo: function(){ return k; }, bindPopup: function(){ return k; },
      setLatLng: function(x){ window.__carte.latlng.push(x); return k; }, setOpacity: function(o){ window.__carte.opacity.push(o); return k; } }; return k; }
  }; })();`;

function commande(statut, etape) {
  return { ref: "LIVR000001", statut: statut, etape: etape,
    client: { mode: "livraison", paiement: "especes", paye_etat: "attendu", nom: "Test", tel: "0612345678", adresse: "12 rue des Fleurs", ville: "Lorient" },
    lignes: [{ id: "pa", nom: "Produit A", option_nom: "", prix: 10, qte: 1 }], totaux: { sous_total: 10, frais: 0, total: 10 },
    cree_le: new Date().toISOString(), maj_le: new Date().toISOString() };
}

(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); };

  /* ---------- 1-3 : mode démonstration ---------- */
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await ctx.newPage();
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    let appelsCarte = 0;
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { if (/leaflet|openstreetmap/.test(r.request().url())) appelsCarte++; return r.abort(); });
    await p.addInitScript(() => {
      /* tenant-loader range les données de chaque boutique sous « corner69.local.<slug>. » */
      const P = "corner69.local.prospect-demo.";
      localStorage.setItem(P + "corner69.mesRefs.v1", JSON.stringify(["DEMO000001"]));
      localStorage.setItem(P + "corner69.commandes.demo", JSON.stringify({ DEMO000001: { ref: "DEMO000001", etape: 3, statut: "expediee", mode: "livraison",
        adresse: "1 rue de la Démo", articles: [{ id: "x", nom: "Article démo", prix: 5, qte: 1 }], total: 5, cree_le: new Date().toISOString() } }));
    });
    await p.goto(U + "index.html?mode=local&boutique=prospect-demo"); await p.waitForTimeout(1500);
    await p.evaluate(() => { const a = document.querySelector('[data-aller="suivi"]'); if (a) a.click(); }); await p.waitForTimeout(1200);
    const zone = await p.$("#positionLivreurClient");
    assert.ok(zone, "zone absente en démo"); ok("1. démo : la zone « Position du livreur » est créée");
    assert.equal(await zone.getAttribute("data-mode-carte"), "demo");
    assert.ok(await p.$("#positionLivreurClient .carte-attente"), "zone cartographique absente");
    assert.match(await p.locator("#positionLivreurClient .carte-attente__badge").innerText(), /Démonstration/);
    ok("2. démo : une zone cartographique clairement marquée « Démonstration » apparaît");
    const txt = await p.locator("#positionLivreurClient").innerText();
    assert.match(txt, /Aucune position simulée/); assert.match(txt, /commerçant a activé le suivi GPS/);
    assert.equal(await p.$("#positionLivreurClient [data-carte-position-livreur]"), null, "une carte de position ne doit pas exister en démo");
    assert.equal(appelsCarte, 0, "aucune carte réelle ni tuile ne doit être chargée en démo");
    ok("3. démo : le message explique l'absence de position réelle ; aucune position n'est fabriquée");
    assert.equal(erreurs.length, 0, erreurs.join("|")); ok("démo : aucune erreur JavaScript");
    await zone.scrollIntoViewIfNeeded(); await zone.screenshot({ path: path.join(require("node:os").tmpdir(), "chantier1-demo.png") });
    await ctx.close();
  }

  /* ---------- 4-10 : mode connecté ---------- */
  async function contexteConnecte(scenario) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await ctx.newPage();
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    const etat = { gps: scenario.gps || [], lectures: 0, statut: scenario.statut || "expediee", etape: scenario.etape == null ? 3 : scenario.etape };
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (/leaflet\.min\.css/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
      if (/leaflet\.min\.js/.test(u)) return scenario.leafletKo ? r.abort() : r.fulfill({ status: 200, contentType: "application/javascript", body: FAUX_LEAFLET });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Boutique Centrale", secteur: "cafe", template_id: "" }, runtime_ready: true });
      const c = JSON.parse(r.request().postData() || "{}");
      if (u.includes("tenant-storefront-api")) {
        if (c.action === "catalogue") return rep({ ok: true, produits: [], categories: [], reglages: { nom: "Boutique Centrale", livraison: { frais: 0 }, modes: { livraison: true }, modes_publics: { livraison: true } } });
        if (c.action === "track") return rep({ ok: true, commande: commande(etat.statut, etat.etape) });
        return rep({ ok: true });
      }
      if (u.includes("tenant-courier-api")) {
        if (c.action === "tracking-notes") return rep({ ok: true, notes: [] });
        if (c.action === "tracking-gps") {
          etat.lectures++;
          const next = etat.gps.length > 1 ? etat.gps.shift() : etat.gps[0];
          if (next === "reseau") return r.abort();
          if (next === "attente") return; /* requête qui ne répond jamais */
          return rep(typeof next === "function" ? next() : next);
        }
        return rep({ ok: true });
      }
      return rep({});
    });
    await p.addInitScript(() => {
      const P = "corner69.local.demo.";
      for (const pre of ["", P]) localStorage.setItem(pre + "corner69.mesRefs.v1", JSON.stringify(["LIVR000001"]));
      for (const pre of ["", P]) localStorage.setItem(pre + "corner69.central.suivi.demo", JSON.stringify({ LIVR000001: "jeton-de-suivi-0123456789abcdef" }));
      window.__tuilesKo = false;
    });
    if (scenario.horloge) await p.clock.install();
    await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(1500);
    await p.evaluate(() => { const a = document.querySelector('[data-aller="suivi"]'); if (a) a.click(); }); await p.waitForTimeout(1500);
    return { ctx, p, erreurs, etat };
  }
  const maintenant = () => new Date().toISOString();
  const POS = () => ({ ok: true, active: true, poll: true, position: { lat: 47.75, lng: -3.37, precision_m: 12, maj_le: maintenant() } });
  const SANS = { ok: true, active: false, poll: true, position: null };
  const COUPE = { ok: true, active: false, poll: false, reason: "merchant_disabled", position: null };

  /* 4 : connecté, pas encore de position */
  {
    const { ctx, p, erreurs } = await contexteConnecte({ gps: [SANS] });
    assert.equal(await p.getAttribute("#positionLivreurClient", "data-mode-carte"), "reel");
    assert.match(await p.locator("#positionLivreurClient").innerText(), /pas encore partagé sa position/);
    assert.equal(await p.$("#positionLivreurClient [data-carte-position-livreur]"), null);
    assert.equal(erreurs.length, 0, erreurs.join("|"));
    ok("4. connecté sans position : état d'attente clair, pas de carte, aucune erreur JavaScript");
    await ctx.close();
  }
  /* 5-7 : position reçue puis GPS coupé par le commerçant */
  {
    const { ctx, p, erreurs, etat } = await contexteConnecte({ gps: [POS, POS, COUPE] });
    await p.waitForTimeout(400);
    assert.ok(await p.$("#positionLivreurClient [data-carte-position-livreur]"), "carte absente");
    assert.match(await p.locator("[data-position-horodatage]").innerText(), /Dernière position reçue/);
    assert.equal(await p.evaluate(() => window.__carte.maps), 1);
    ok("5. connecté : la position réelle s'affiche sur la carte dès qu'elle est reçue");
    await p.click("[data-actualiser-position]"); await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => window.__carte.maps), 1, "la carte ne doit pas être recréée à l'actualisation");
    ok("5b. l'actualisation déplace le repère sans recréer la carte (pas d'initialisation multiple)");
    await p.click("[data-actualiser-position]"); await p.waitForTimeout(500);
    const t = await p.locator("#positionLivreurClient").innerText();
    assert.match(t, /désactivé le partage GPS/);
    assert.equal(await p.$("#positionLivreurClient [data-carte-position-livreur]"), null);
    assert.ok(await p.evaluate(() => window.__carte.removes) >= 1, "la carte doit être détruite");
    ok("6-7. GPS désactivé par le commerçant : la position disparaît et la carte est détruite");
    const avant = etat.lectures; await p.waitForTimeout(16000);
    assert.equal(etat.lectures, avant, "plus aucune lecture après la désactivation");
    ok("7b. après désactivation, plus aucune interrogation du serveur");
    assert.equal(erreurs.length, 0, erreurs.join("|"));
    await p.screenshot({ path: path.join(require("node:os").tmpdir(), "chantier1-coupe.png") });
    await ctx.close();
  }
  /* 8 : erreur réseau */
  {
    const { ctx, p, erreurs } = await contexteConnecte({ gps: [POS, "reseau"] });
    await p.waitForTimeout(300);
    assert.ok(await p.$("#positionLivreurClient [data-carte-position-livreur]"));
    await p.click("[data-actualiser-position]"); await p.waitForTimeout(2500);
    assert.match(await p.locator("#positionLivreurClient").innerText(), /Vérifiez votre connexion/);
    assert.equal(await p.$("#positionLivreurClient [data-carte-position-livreur]"), null, "pas de vieille position après une erreur réseau");
    assert.equal(erreurs.length, 0, erreurs.join("|"));
    ok("8. erreur réseau : message clair, la dernière position n'est pas laissée affichée");
    await ctx.close();
  }
  /* 9 : Leaflet ne peut pas être chargé */
  {
    const { ctx, p, erreurs } = await contexteConnecte({ gps: [POS], leafletKo: true });
    await p.waitForTimeout(800);
    const t = await p.locator("#positionLivreurClient").innerText();
    assert.match(t, /La carte ne peut pas être chargée/);
    assert.match(await p.getAttribute("#positionLivreurClient a[href*='google.com/maps']", "href"), /47\.75/);
    assert.equal(erreurs.length, 0, erreurs.join("|"));
    ok("9. Leaflet indisponible : affichage de secours avec lien vers la position");
    await ctx.close();
  }
  /* 9b : fond de carte (tuiles) bloqué */
  {
    const { ctx, p } = await contexteConnecte({ gps: [POS] });
    await p.evaluate(() => { window.__tuilesKo = true; });
    /* recharge la vue pour recréer la carte avec tuiles en erreur */
    await p.evaluate(() => { const a = document.querySelector('[data-aller="boutique"]'); if (a) a.click(); }); await p.waitForTimeout(300);
    await p.evaluate(() => { const a = document.querySelector('[data-aller="suivi"]'); if (a) a.click(); }); await p.waitForTimeout(1200);
    assert.equal(await p.isVisible("[data-tuiles-ko]"), true, "message tuiles bloquées absent");
    assert.match(await p.getAttribute("[data-lien-position]", "href"), /47\.75/);
    ok("9b. tuiles OpenStreetMap bloquées : message + lien Google Maps vers la position");
    await ctx.close();
  }
  /* 10 : aucune ancienne position présentée comme actuelle */
  {
    const { ctx, p, erreurs } = await contexteConnecte({ gps: [POS, "attente"], horloge: true });
    await p.clock.runFor(1000);
    assert.ok(await p.$("#positionLivreurClient [data-carte-position-livreur]"));
    await p.clock.runFor(61000);
    const h = await p.locator("[data-position-horodatage]").innerText();
    assert.match(h, /non actualisée/);
    assert.ok((await p.evaluate(() => window.__carte.opacity)).includes(0.35), "repère non atténué");
    ok("10. sans confirmation récente du serveur, la position est signalée « non actualisée » et le repère atténué");
    assert.equal(erreurs.length, 0, erreurs.join("|"));
    await ctx.close();
  }
  /* nettoyage : quitter le suivi arrête les lectures */
  {
    const { ctx, p, etat } = await contexteConnecte({ gps: [SANS] });
    await p.evaluate(() => { const a = document.querySelector('[data-aller="boutique"]'); if (a) a.click(); }); await p.waitForTimeout(300);
    const avant = etat.lectures; await p.waitForTimeout(31000);
    assert.ok(etat.lectures - avant <= 1, "les lectures continuent après avoir quitté le suivi (" + (etat.lectures - avant) + ")");
    ok("nettoyage : après avoir quitté le suivi, les lectures s'arrêtent");
    await ctx.close();
  }
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
