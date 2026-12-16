"use strict";
/* V176 → V187 — inscription avec choix de l'offre, paiement, vitrine fermée et bloc « Mon offre » (faux serveur central, aucun vrai appel). */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium, devices; try { ({ chromium, devices } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const { connexionDemo } = require("./demo-console");
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  const erreurs = [];
  try {
    /* ---------------- 1. Inscription ---------------- */
    const ctx = await b.newContext({ ...devices["iPhone 13"] }), p = await ctx.newPage();
    p.on("pageerror", e => erreurs.push(e.message));
    const appels = [];
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      const corps = r.request().postData() ? JSON.parse(r.request().postData()) : null;
      appels.push({ u: u.slice(CENTRAL.length), corps, auth: r.request().headers().authorization || "" });
      if (u.includes("/functions/v1/platform-signup")) {
        if (corps.action === "disponible") return rep({ ok: true, disponible: corps.slug !== "gazier", raison: corps.slug === "gazier" ? "slug_taken" : undefined });
        if (corps.action === "creer") return rep({ ok: true, slug: corps.slug, offre: corps.offre });
      }
      if (u.includes("/functions/v1/platform-billing")) return rep({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_test" });
      if (u.includes("/auth/v1/signup")) return rep({ id: "u1", email: corps.email, confirmation_sent_at: "x" });
      if (u.includes("/auth/v1/user")) return rep({ id: "u1", email: "lea@cafe.fr", email_confirmed_at: "x", user_metadata: { stv_nom: "Café du Port", stv_slug: "cafe-du-port", stv_secteur: "cafe", stv_offre: "complete" } });
      return rep({}, 404);
    });
    await p.goto(U + "inscription.html?offre=essentielle"); await p.waitForTimeout(400);
    /* V223 : l'Essentielle n'est plus proposée ; un ancien lien « ?offre=essentielle » mène à la Complète. */
    assert.equal(await p.$('input[name="offre"][value="essentielle"]'), null);
    assert.equal(await p.isChecked('input[name="offre"][value="complete"]'), true); ok("offre Complète seule proposée (ancien lien Essentielle compris)");
    await p.fill("#iNom", "Café du Port"); await p.waitForTimeout(700);
    assert.equal(await p.inputValue("#iSlug"), "cafe-du-port");
    assert.match(await p.textContent("#slugEtat"), /disponible/); ok("l'adresse de la boutique se déduit du nom et sa disponibilité est vérifiée");
    assert.match(await p.textContent("#lienApercu"), /boutique=cafe-du-port/); assert.equal(await p.isVisible("#iSlug"), false);
    ok("V199 : le lien s'affiche tout seul, le champ d'adresse reste replié");
    await p.click("#modifierSlug"); await p.fill("#iSlug", "gazier"); await p.waitForTimeout(700);
    assert.match(await p.textContent("#slugEtat"), /déjà prise/); ok("adresse déjà prise : signalée tout de suite");
    await p.click('[data-pas="1"] [data-suivant]'); await p.waitForTimeout(200);
    assert.equal(await p.isVisible('[data-pas="2"]'), false); assert.match(await p.textContent("#erreur"), /déjà prise/);
    ok("V199 : étape suivante refusée tant que l'adresse est prise");
    await p.fill("#iSlug", "cafe-du-port"); await p.waitForTimeout(700); await p.click('.ins__tuile[data-secteur="cafe"]');
    assert.equal(await p.inputValue("#iSecteur"), "cafe"); assert.equal(await p.getAttribute('.ins__tuile[data-secteur="cafe"]', "aria-pressed"), "true");
    await p.click('[data-pas="1"] [data-suivant]'); await p.waitForTimeout(200);
    assert.equal(await p.isVisible('[data-pas="2"]'), true); assert.equal(await p.isChecked('input[name="offre"][value="complete"]'), true);
    await p.click('[data-pas="2"] [data-suivant]'); await p.waitForTimeout(200);
    assert.match(await p.textContent("#recap"), /Café du Port.*Café.*Complète/); assert.match(await p.textContent("#etapeNum"), /3 sur 3/);
    ok("V199 : 3 étapes (commerce → offre → compte), tuile d'activité et récapitulatif");
    await p.fill("#iEmail", "lea@cafe.fr"); await p.fill("#iMdp", "motdepasse1"); await p.waitForTimeout(600);
    await p.click("#btnCreer");
    assert.match(await p.textContent("#erreur"), /conditions d'utilisation/); assert.equal(appels.filter(a => a.u.includes("signup?")).length, 0);
    ok("sans accepter les conditions : refus clair, aucun compte créé");
    await p.click("#lienCgu"); assert.equal(await p.evaluate(() => document.getElementById("cgu").open), true);
    const cgu = await p.textContent("#texteCgu");
    assert.ok(cgu.includes("149 €") && cgu.includes("31 janvier 2027") && cgu.includes("350 €") && cgu.includes("450 €") && cgu.includes("50 €") && cgu.includes("100 €") && cgu.includes("8 rue Cade") && !/supabase/i.test(cgu));
    ok("conditions d'utilisation : prix des deux offres, maintenance, passage, résiliation et coordonnées de ShopTavitrine");
    await p.check("#iCgu"); await p.click("#btnCreer"); await p.waitForTimeout(600);
    const inscr = appels.find(a => a.u.startsWith("/auth/v1/signup"));
    assert.equal(inscr.corps.email, "lea@cafe.fr"); assert.deepEqual(inscr.corps.data, { stv_nom: "Café du Port", stv_slug: "cafe-du-port", stv_secteur: "cafe", stv_offre: "complete" });
    assert.ok(decodeURIComponent(inscr.u).includes("redirect_to=" + U + "inscription.html"));
    assert.equal(await p.isVisible("#etapeEmail"), true); assert.match(await p.textContent("#emailEnvoye"), /lea@cafe\.fr/);
    ok("compte créé : « Confirmez votre adresse e-mail », retour prévu sur cette page");
    /* Retour depuis le lien de confirmation */
    appels.length = 0;
    await p.goto("about:blank"); await p.goto(U + "inscription.html#access_token=jeton-confirme&type=signup&expires_in=3600"); await p.waitForTimeout(900);
    const creer = appels.find(a => a.u.includes("platform-signup") && a.corps.action === "creer");
    assert.equal(creer.auth, "Bearer jeton-confirme"); assert.deepEqual(creer.corps, { action: "creer", slug: "cafe-du-port", nom: "Café du Port", secteur: "cafe", offre: "complete", cgu: true });
    assert.equal(await p.isVisible("#etapeOk"), true);
    assert.equal(await p.getAttribute("#lienGestion", "href"), U + "gestion.html?boutique=cafe-du-port");
    assert.equal(await p.evaluate(() => location.hash), "");
    const sess = await p.evaluate(() => JSON.parse(sessionStorage.getItem("corner69.central.owner.session")));
    assert.equal(sess.access_token, "jeton-confirme"); assert.equal(sess.user.id, "u1");
    ok("lien de confirmation : boutique créée, jeton retiré de l'adresse, arrivée connectée dans l'espace commerçant");
    assert.match(await p.textContent("#btnPayer"), Date.now() < Date.parse("2027-02-01T00:00:00+01:00") ? /Payer 149 € \+ 50 €\/mois/ : /Payer 450 € \+ 50 €\/mois/);
    await p.click("#btnPayer"); await p.waitForTimeout(600);
    const payer = appels.find(a => a.u.includes("platform-billing") && a.corps.action === "payer"); // V229 : un appel « etat » part avant
    assert.equal(payer.auth, "Bearer jeton-confirme"); assert.equal(payer.corps.action, "payer"); assert.equal(payer.corps.offre, "complete");
    assert.equal(payer.corps.retour, U + "gestion.html?boutique=cafe-du-port");
    ok("dernière étape : paiement de l'offre choisie (page sécurisée), retour dans l'espace commerçant");
    await ctx.close();

    /* ---------------- 2. Vitrine fermée (fin d'essai) ---------------- */
    const c2 = await b.newContext({ ...devices["iPhone 13"] }), v = await c2.newPage();
    v.on("pageerror", e => erreurs.push(e.message));
    await c2.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "fermee", nom: "Boutique Fermée", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep({ ok: false, error: "Cette boutique est momentanément fermée.", reason: "store_closed" }, 403);
      return rep({});
    });
    await v.goto(U + "index.html?boutique=fermee"); await v.waitForTimeout(2200);
    assert.equal(await v.isVisible("#boutiqueFermee"), true); assert.match(await v.textContent("#boutiqueFermee"), /momentanément fermée/);
    assert.equal(await v.isVisible('.vue[data-vue="boutique"]'), false); assert.equal(await v.isVisible('.onglet[data-aller="panier"]'), false);
    ok("vitrine fermée : message clair, plus de catalogue ni de panier");
    await v.evaluate(() => document.querySelector('#boutiqueFermee [data-aller="suivi"]').click()); await v.waitForTimeout(400);
    assert.equal(await v.evaluate(() => document.querySelector(".vue.actif").dataset.vue), "suivi"); ok("le suivi d'une commande passée reste accessible");
    await c2.close();

    /* ---------------- 3. Espace commerçant : « Mon abonnement » (démo) ---------------- */
    const c3 = await b.newContext({ viewport: { width: 1280, height: 900 } }), g = await c3.newPage();
    g.on("pageerror", e => erreurs.push(e.message));
    await c3.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await connexionDemo(g, U, "?mode=local&boutique=abo-v176");
    await g.evaluate(() => document.querySelector('[data-tab="home"]').click()); await g.waitForTimeout(500);
    const bloc = await g.textContent("#c46-abonnement");
    assert.match(bloc, /Formule Complète active/); assert.match(bloc, /maintenance \(incluse\)/i);
    ok("tableau de bord : formule Complète et demande de maintenance incluse");
    await g.evaluate(() => { document.querySelector(".c46-maint").open = true; });
    await g.click('[data-c46="abo-maint"]'); await g.waitForTimeout(500);
    assert.match(await g.evaluate(() => (document.getElementById("c46-toast") || {}).textContent || ""), /aucun paiement/);
    assert.equal(g.url().includes("stripe.com"), false); ok("démo : le bouton répond sans aucun paiement");
    await c3.close();
    assert.deepEqual(erreurs, []);
  } finally { await b.close(); serveur.close(); }
  console.log(n + " vérifications abonnements V176 réussies.");
})().catch(e => { console.error(e); process.exit(1); });
