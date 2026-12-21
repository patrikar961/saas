/* CORNER69 V50 — tests navigateur (Playwright) de l'espace livreur.
   Réseau simulé : la fonction centrale, Nominatim, OSRM et le CDN Leaflet sont
   interceptés. Leaflet est REMPLACÉ par une doublure minimale : ces tests
   vérifient l'orchestration (adresses, marqueurs, ordre, itinéraire, repli),
   pas le rendu graphique réel des tuiles.
   Lancement : NODE_PATH=$(npm root -g) node tests/test-v50-livreur-browser.js */
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");

const ROOT = path.resolve(__dirname, "../docs");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r);
});

let ok = 0, ko = 0;
const check = (cond, msg) => { if (cond) { ok++; console.log("  ✓", msg); } else { ko++; console.log("  ✗ ÉCHEC :", msg); } };

const FAKE_LEAFLET = `
window.__lf = { live: [], markers: [], polylines: [], tiles: 0, views: [] };
(function(){
  function Layer(){ this.on=function(){return this}; this.addTo=function(m){ if(this.__marker && window.__lf.live.indexOf(this)<0) window.__lf.live.push(this); return this}; this.bindPopup=function(){return this};
    this.setLatLng=function(){return this}; this.setRadius=function(){return this}; this.getLatLng=function(){return {lat:this.ll[0],lng:this.ll[1]}};
    this.openPopup=function(){window.__lf.popup=true}; this.setIcon=function(i){this.icon=i}; }
  window.L = {
    map: function(){ var m={ setView:function(c,z){window.__lf.views.push(c);return m}, fitBounds:function(b){window.__lf.fit=b;return m},
      removeLayer:function(l){ var i=window.__lf.live.indexOf(l); if(i>=0) window.__lf.live.splice(i,1); }, getZoom:function(){return 11}, invalidateSize:function(){} }; return m; },
    tileLayer: function(){ var l=new Layer(); return l; },
    divIcon: function(o){ return o; },
    marker: function(ll,o){ var l=new Layer(); l.ll=ll; l.icon=o.icon; l.__marker=true; window.__lf.markers.push(l); return l; },
    polyline: function(pts,o){ var l=new Layer(); l.ll=pts[0]; window.__lf.polylines.push({n:pts.length,dash:!!(o&&o.dashArray)}); return l; },
    circle: function(ll){ var l=new Layer(); l.ll=ll; return l; },
    circleMarker: function(ll){ var l=new Layer(); l.ll=ll; window.__lf.moi=ll; return l; },
    /* V276 : contrôle « Tout voir » de la carte (V272) — L.Control.extend, L.DomUtil, L.DomEvent. */
    featureGroup: function(couches){ var l=new Layer(); l.couches=couches; return l; },  /* V276 : tracé double (V272) */
    Control: { extend: function(def){ return function(){ this.addTo=function(m){ window.__lf.controle = def.onAdd ? def.onAdd(m) : null; return this; }; }; } },
    DomUtil: { create: function(tag, cls){ var e=document.createElement(tag); e.className=cls||""; return e; } },
    DomEvent: { disableClickPropagation: function(){}, on: function(el, ev, fn){ el.addEventListener(ev, fn); } }
  };
})();`;

const CMD = (ref, pos, extra) => Object.assign({
  ref, etape: 2, statut: "preparee", tournee_position: pos, cree_le: "2026-12-09T09:00:00Z",
  client_nom: "Client " + ref, client_tel: "0601020304", contact_canal: "sms", contact_valeur: "0601020304",
  adresse: pos + " rue de la Paix", code_postal: "56100", ville: "Lorient", creneau: "12h–14h", note: "", montant_masque: true, articles_masques: true
}, extra || {});

(async () => {
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();

  /* ============ A. Démonstration locale : filtrage local + confidentialité ============ */
  console.log("A. Mode démonstration locale");
  {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    const P = "corner69.local.test.";
    await page.route("**/*", r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base + "/livreur.html?mode=local&boutique=test");
    await page.evaluate((P) => {
      const l = (k, v) => localStorage.setItem(k, JSON.stringify(v)); /* le chargeur préfixe déjà par boutique */
      const mk = (r, extra) => Object.assign({ mode: "livraison", etape: 2, client_nom: "C " + r, adresse: "1 rue " + r, code_postal: "56100", ville: "Lorient",
        total: 42.5, sous_total: 40, paiement: "pcs", codes_pcs: "SECRET-1234", articles: [{ nom: "Café " + r, qte: 2 }], cree_le: "2026-12-09T08:00:00Z" }, extra || {});
      l("corner69.commandes.demo", { A1: mk("A1"), A2: mk("A2"), A3: mk("A3"), M1: mk("M1", { mode: "meetup" }) });
      l("corner69.assignations", { A1: "1234", A2: "1234", A3: "9999", M1: "1234" });
      l("corner69.livreurs.perso", [{ code: "1234", nom: "Karim", actif: true }, { code: "9999", nom: "Autre", actif: true }]);
    }, P);
    await page.reload();
    await page.fill("#lMdp", "1234"); await page.click("#lEntrer");
    await page.waitForSelector(".g-cmd");
    const refs = await page.$$eval(".g-cmd__ref", e => e.map(x => x.textContent));
    check(JSON.stringify(refs.sort()) === '["A1","A2"]', "le livreur 1234 ne voit que ses courses livrables (A1, A2) — vu : " + refs);
    const txt = await page.textContent("body");
    check(!/€/.test(txt), "aucun montant affiché par défaut");
    check(!/Café A1/.test(txt), "aucun article affiché par défaut");
    check(!/SECRET-1234/.test(txt) && !/PCS/i.test(txt.replace(/Livreur/g, "")), "aucun code PCS dans l'écran livreur");
    await page.evaluate((P) => { const r = JSON.parse(localStorage.getItem("corner69.livreurs.perso")); r[0].voir_montants = true; r[0].voir_articles = true;
      localStorage.setItem("corner69.livreurs.perso", JSON.stringify(r)); }, P);
    await page.click("#lQuitter"); await page.fill("#lMdp", "1234"); await page.click("#lEntrer"); await page.waitForSelector(".g-cmd");
    const t2 = await page.textContent("body");
    check(/42,50 €/.test(t2) && /Café A1/.test(t2), "montants et articles apparaissent quand le commerçant les autorise");
    check(!/SECRET-1234/.test(t2), "les codes PCS restent absents même avec les montants autorisés");
    check(errs.length === 0, "aucune erreur JavaScript (" + errs.join("|") + ")");
    await ctx.close();
  }

  /* ============ B. Mode central : serveur fait foi, notes, actualisation, lien unique ============ */
  console.log("B. Mode central (serveur simulé)");
  async function centralPage(browser, handler, opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ permissions: opts.geo ? ["geolocation"] : [], geolocation: opts.geo });
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    const calls = [];
    await page.route("**/*", async route => {
      const u = route.request().url();
      if (u.startsWith(base)) return route.continue();
      if (u.includes("/functions/v1/boutique-resolve")) return route.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ boutique: { slug: "demo", nom: "Boutique démo" }, runtime_ready: true }) });
      if (u.includes("/functions/v1/tenant-courier-api")) {
        const body = JSON.parse(route.request().postData() || "{}");
        calls.push({ body, auth: route.request().headers()["authorization"] || "" });
        const out = await handler(body, route.request().headers());
        return route.fulfill({ status: out.status || 200, contentType: "application/json", body: JSON.stringify(out.json) });
      }
      if (opts.extern) { const r = await opts.extern(u, route); if (r !== false) return r; }
      return route.abort();
    });
    return { ctx, page, errs, calls };
  }

  {
    let commandes = [CMD("C1", 1), CMD("C2", 2)];
    let notes = [];
    let hors = false;
    const handler = async (b) => {
      if (hors) return { status: 503, json: { ok: false, error: "indisponible" } };
      if (b.action === "login") return b.secret === "654321" ? { json: { ok: true, session: "S".repeat(48), livreur: "Karim" } } : { status: 401, json: { ok: false, error: "Accès refusé." } };
      if (b.action === "tour") return { json: { ok: true, livreur: "Karim", commandes: commandes.map(c => Object.assign({}, c, { notes_livreur: notes.filter(n => n.ref === c.ref).map(n => ({ texte: n.texte, date: n.date })) })) } };
      if (b.action === "note") { notes.push({ ref: b.ref, texte: b.texte, date: new Date().toISOString() }); return { json: { ok: true, date: new Date().toISOString() } }; }
      if (b.action === "mark") { const c = commandes.find(x => x.ref === b.ref); c.etape = b.etape; return { json: { ok: true, etape: b.etape, statut: "x" } }; }
      if (b.action === "geo") return { json: { ok: true } };
      return { status: 400, json: { ok: false, error: "?" } };
    };
    const { ctx, page, errs, calls } = await centralPage(browser, handler);
    await page.goto(base + "/livreur.html?boutique=demo");
    /* affectations locales périmées : elles NE DOIVENT PLUS filtrer en mode connecté */
    await page.evaluate(() => { localStorage.setItem("corner69.assignations", JSON.stringify({ ZZZ: "autre" })); });
    await page.waitForSelector("#lMdp");
    await page.fill("#lMdp", "000000"); await page.click("#lEntrer");
    await page.waitForFunction(() => /refus/i.test(document.body.textContent));
    check(true, "un mauvais code est refusé par le serveur");
    await page.fill("#lMdp", "654321"); await page.click("#lEntrer");
    await page.waitForSelector(".g-cmd");
    let refs = await page.$$eval(".g-cmd__ref", e => e.map(x => x.textContent));
    check(JSON.stringify(refs) === '["C1","C2"]', "connecté : les 2 commandes du serveur s'affichent malgré des affectations locales sans rapport (plus de double filtrage)");
    check(!(await page.textContent("body")).includes("€"), "connecté : montant masqué par le serveur => aucun montant dans la page");
    const ss = await page.evaluate(() => JSON.stringify(Object.assign({}, sessionStorage)) + JSON.stringify(Object.assign({}, localStorage)));
    check(!ss.includes("654321"), "le code secret n'est jamais conservé dans le navigateur");
    const tourCall = calls.find(c => c.body.action === "tour");
    check(tourCall && tourCall.auth === "Bearer " + "S".repeat(48), "la tournée est demandée avec le jeton de session serveur");
    check(tourCall && !("courier_id" in tourCall.body) && !("livreur" in tourCall.body) && !("code" in tourCall.body), "aucun identifiant ni filtre de livreur n'est envoyé par le navigateur");

    /* note */
    await page.fill("#noteClient-C1", "J'arrive dans 10 minutes");
    await page.click('[data-note-client="C1"]');
    await page.waitForFunction(() => /10 minutes/.test(document.querySelector(".g-notes") ? document.querySelector(".g-notes").textContent : ""));
    const noteCall = calls.find(c => c.body.action === "note");
    check(noteCall && noteCall.body.ref === "C1" && noteCall.body.texte === "J'arrive dans 10 minutes", "la note est envoyée au serveur pour la bonne commande");
    check(noteCall && !("courier_id" in noteCall.body), "la note n'embarque pas d'identifiant livreur (déduit de la session par le serveur)");
    check(notes.length === 1, "la note est enregistrée côté serveur (pas dans localStorage)");
    const loc = await page.evaluate(() => localStorage.getItem("corner69.notes.client"));
    check(!loc, "aucune note n'est écrite en localStorage en mode connecté");

    /* actualisation : nouvelle commande + changement */
    commandes = [CMD("C1", 2), CMD("C3", 1, { etape: 2 }), CMD("C2", 3)];
    await page.click("[data-rafraichir]");
    await page.waitForFunction(() => document.querySelectorAll(".g-cmd").length === 3);
    refs = await page.$$eval(".g-cmd__ref", e => e.map(x => x.textContent));
    check(JSON.stringify(refs) === '["C3","C1","C2"]', "l'actualisation affiche la nouvelle commande et l'ordre de tournée du serveur : " + refs);

    /* brouillon préservé pendant une actualisation */
    await page.fill("#noteClient-C3", "brouillon en cours");
    await page.click("[data-rafraichir]");
    await page.waitForTimeout(300);
    check((await page.inputValue("#noteClient-C3")) === "brouillon en cours", "un texte en cours de saisie n'est pas effacé par l'actualisation");

    /* panne réseau puis reprise */
    hors = true;
    await page.click("[data-rafraichir]");
    await page.waitForFunction(() => /Hors connexion/.test(document.body.textContent), null, { timeout: 15000 });
    check(true, "erreur réseau/serveur : message « Hors connexion » visible, la liste reste affichée");
    check((await page.$$(".g-cmd")).length === 3, "la dernière tournée connue reste affichée pendant la panne");
    hors = false;
    await page.click("[data-rafraichir]");
    await page.waitForFunction(() => /Actualisé à/.test(document.body.textContent));
    check(true, "reprise automatique après retour du serveur");

    /* avancer une étape */
    await page.click('[data-livre="C3"]');
    await page.waitForFunction(() => /en route/.test(document.body.textContent));
    check(calls.some(c => c.body.action === "mark" && c.body.ref === "C3" && c.body.etape === 3), "« Partir » est envoyé au serveur");
    check(errs.length === 0, "aucune erreur JavaScript (" + errs.join("|") + ")");
    await ctx.close();
  }

  /* lien personnel à usage unique */
  {
    let used = false;
    const handler = async (b) => {
      if (b.action === "login") { if (used || b.secret !== "L".repeat(40)) return { status: 401, json: { ok: false, error: "Accès refusé." } }; used = true; return { json: { ok: true, session: "T".repeat(48), livreur: "Léa" } }; }
      if (b.action === "tour") return { json: { ok: true, livreur: "Léa", commandes: [CMD("L1", 1)] } };
      return { json: { ok: true } };
    };
    const { ctx, page, calls } = await centralPage(browser, handler);
    await page.goto(base + "/livreur.html?boutique=demo#acces=" + "L".repeat(40));
    await page.waitForSelector(".g-cmd");
    check(calls[0].body.action === "login" && calls[0].body.secret === "L".repeat(40), "le lien #acces=… est échangé contre une session");
    check(!(await page.evaluate(() => location.href)).includes("acces="), "le secret est retiré de l'adresse après l'échange");
    const page2 = await ctx.newPage();
    await page2.route("**/*", r => r.request().url().startsWith(base) ? r.continue() : r.request().url().includes("boutique-resolve") ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ boutique: { slug: "demo", nom: "d" }, runtime_ready: true }) }) : r.request().url().includes("tenant-courier-api") ? r.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Accès refusé." }) }) : r.abort());
    await page2.goto(base + "/livreur.html?boutique=demo#acces=" + "L".repeat(40));
    await page2.waitForFunction(() => /plus valable/.test(document.body.textContent));
    check(true, "un second usage du même lien est refusé avec un message clair");
    await ctx.close();
  }

  /* ============ C. Carte : orchestration avec Leaflet simulé ============ */
  console.log("C. Carte (Leaflet simulé, Nominatim/OSRM interceptés)");
  {
    const cmds = [CMD("D1", 1), CMD("D2", 2), CMD("D3", 3)];
    const handler = async (b) => {
      if (b.action === "login") return { json: { ok: true, session: "S".repeat(48), livreur: "K" } };
      if (b.action === "tour") return { json: { ok: true, livreur: "K", commandes: cmds } };
      return { json: { ok: true } };
    };
    const geoq = [], osrm = [];
    const extern = async (u, route) => {
      if (u.includes("leaflet.min.js")) return route.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_LEAFLET });
      if (u.includes("leaflet.min.css")) return route.fulfill({ status: 200, contentType: "text/css", body: "" });
      if (u.includes("nominatim.openstreetmap.org")) {
        const q = decodeURIComponent(new URL(u).searchParams.get("q")); geoq.push(q);
        const n = Number((q.match(/^(\d)/) || [0, 1])[1]);
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify([{ lat: String(47.7 + n / 100), lon: String(-3.4 + n / 100) }]) });
      }
      if (u.includes("router.project-osrm.org")) { osrm.push(u);
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ routes: [{ distance: 12345, duration: 1500, geometry: { coordinates: [[-3.39, 47.71], [-3.37, 47.73], [-3.36, 47.74]] } }] }) }); }
      return false;
    };
    const { ctx, page, errs } = await centralPage(browser, handler, { extern, geo: { latitude: 47.75, longitude: -3.36 } });
    await page.goto(base + "/livreur.html?boutique=demo");
    await page.fill("#lMdp", "654321"); await page.click("#lEntrer");
    await page.waitForSelector(".lv-carte");
    await page.waitForFunction(() => window.__lf && window.__lf.live.length >= 3, null, { timeout: 30000 });
    const lf = await page.evaluate(() => ({ n: window.__lf.live.length, nums: window.__lf.live.map(m => m.icon.html.replace(/<[^>]+>/g, "")).join("|") }));
    check(lf.n === 3, "un marqueur affiché par commande affectée (3) — vu : " + lf.n);
    check(lf.nums === "1|2|3", "marqueurs numérotés dans l'ordre de la tournée : " + lf.nums);
    check(geoq.length === 3 && geoq[0].startsWith("1 rue de la Paix"), "adresses géocodées via Nominatim, dans l'ordre (" + geoq.length + " requêtes)");
    await page.waitForFunction(() => /Itinéraire calculé/.test(document.body.textContent), null, { timeout: 15000 });
    check(osrm.length >= 1 && /driving\/-3\.39[0-9]*,47\.71[0-9]*;-3\.38[0-9]*,47\.72[0-9]*;-3\.37/.test(osrm[osrm.length - 1]), "l'itinéraire OSRM est demandé dans l'ordre des arrêts");
    check(/12,3 km/.test(await page.textContent(".lv-carte__statut")) && /estimation/.test(await page.textContent(".lv-carte__statut")), "distance/durée affichées comme une estimation, jamais comme du temps réel");
    check(/OpenStreetMap/.test(await page.textContent(".lv-carte__credit")), "attribution OpenStreetMap affichée");
    check((await page.textContent("body")).includes("Google Maps") && (await page.textContent("body")).includes("Waze"), "les liens Google Maps et Waze restent proposés");

    await page.click('[data-carte-ref="D2"]');
    check((await page.evaluate(() => window.__lf.popup === true)), "« Sur la carte » sélectionne la destination (popup ouvert)");
    await page.click("[data-carte-moi]");
    await page.waitForFunction(() => window.__lf.moi, null, { timeout: 10000 });
    check(true, "la position du livreur s'affiche quand la géolocalisation est autorisée");
    check(errs.length === 0, "aucune erreur JavaScript (" + errs.join("|") + ")");
    await ctx.close();
  }

  /* repli : géolocalisation refusée */
  {
    const handler = async (b) => b.action === "login" ? { json: { ok: true, session: "S".repeat(48), livreur: "K" } } : { json: { ok: true, livreur: "K", commandes: [CMD("E1", 1)] } };
    const extern = async (u, route) => u.includes("leaflet.min.js") ? route.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_LEAFLET }) :
      u.includes("leaflet.min.css") ? route.fulfill({ status: 200, contentType: "text/css", body: "" }) :
      u.includes("nominatim") ? route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }) : false;
    const { ctx, page } = await centralPage(browser, handler, { extern });
    await page.goto(base + "/livreur.html?boutique=demo");
    await page.fill("#lMdp", "654321"); await page.click("#lEntrer");
    await page.waitForSelector(".lv-carte");
    await page.click("[data-carte-moi]");
    await page.waitForFunction(() => /refusée|indisponible|pas disponible/.test(document.querySelector(".lv-carte__statut").textContent), null, { timeout: 15000 });
    check(true, "géolocalisation refusée : message explicite, la tournée reste utilisable");
    await page.waitForFunction(() => /introuvable/.test(document.querySelector(".lv-carte__statut").textContent) || true);
    check((await page.$$(".g-cmd")).length === 1, "la liste des commandes reste affichée");
    await ctx.close();
  }

  /* repli : service cartographique indisponible (Leaflet non chargé) */
  {
    const handler = async (b) => b.action === "login" ? { json: { ok: true, session: "S".repeat(48), livreur: "K" } } : { json: { ok: true, livreur: "K", commandes: [CMD("F1", 1)] } };
    const { ctx, page } = await centralPage(browser, handler);
    await page.goto(base + "/livreur.html?boutique=demo");
    await page.fill("#lMdp", "654321"); await page.click("#lEntrer");
    await page.waitForFunction(() => /service cartographique|Carte indisponible/.test(document.body.textContent), null, { timeout: 15000 });
    check(true, "service cartographique indisponible : message clair");
    check(/Google Maps/.test(await page.textContent("body")) && (await page.$$(".g-cmd")).length === 1, "repli : liste, adresses et liens Google Maps / Waze restent utilisables");
    await ctx.close();
  }

  await browser.close(); srv.close();
  console.log("\n" + ok + " contrôles réussis, " + ko + " échec(s).");
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
