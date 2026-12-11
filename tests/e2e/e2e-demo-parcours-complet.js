"use strict";
/* Chantier n°1 — synchronisation de la démo : parcours complet de bout en bout sur la démo locale,
   tel qu'un visiteur le fait depuis lancer.html (téléphone simulé, aucun appel réseau extérieur).
   Commande client → console du produit (serveur simulé) → étapes + « Prévenir » → affectation →
   page livreur → avis en attente puis publié → simulation Telegram clairement annoncée. */
const assert = require("assert");
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const { connexionDemo } = require("./demo-console");
const DOCS = path.join(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  const appelsExterieurs = [];
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"] });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { appelsExterieurs.push(r.request().url()); return r.abort(); });
    const p = await ctx.newPage(); const erreurs = [];
    p.on("pageerror", e => erreurs.push(p.url().split("/").pop().split("?")[0] + " : " + e.message)); p.on("dialog", d => d.accept());
    const Q = "?mode=local&boutique=parcours-e2e";
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const toast = () => p.evaluate(() => (document.getElementById("c46-toast") || {}).textContent || "");

    /* 0. lancer.html mène à la démo */
    await p.goto(U + "lancer.html"); await p.waitForTimeout(800);
    assert.ok(await p.$('a[href*="mode=local"], [data-demo], a[href*="index.html"]'), "lancer.html doit proposer l'entrée de la démo"); ok("lancer.html propose l'entrée de la démonstration");

    /* 1. commande client en livraison, contact WhatsApp */
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(2500); await fermerAccueil(); await p.waitForTimeout(300);
    for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(200); }
    await p.evaluate(() => { location.hash = "#/commander"; }); await p.waitForTimeout(1200); await fermerAccueil();
    await p.evaluate(() => { const m = document.querySelector('[data-mode="livraison"]'); if (m) m.click(); }); await p.waitForTimeout(400);
    await p.fill("#cNom", "Ami Test"); await p.fill("#cTel", "0612345678");
    for (const [s, v] of [["#cAdr", "1 rue du Port"], ["#cCp", "44000"], ["#cVille", "Nantes"]]) { if (await p.$(s + ":visible")) await p.fill(s, v); }
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); });
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(2000);
    const cmds = (await lireCle("corner69.commandes.demo")) || {};
    const ref = Object.keys(cmds)[0];
    assert.match(ref || "", /^STV-/, "la référence locale suit le préfixe ShopTavitrine"); ok("commande créée en démo avec une référence " + ref.slice(0, 4) + "…");
    assert.equal(cmds[ref].mode, "livraison"); assert.ok(cmds[ref].articles.length >= 1); ok("la commande garde le mode et les articles");

    /* 2. console du produit : la commande apparaît, les étapes suivent le mode, « Prévenir » sur WhatsApp */
    await connexionDemo(p, U, Q);
    assert.ok(await p.$('[data-tab="orders"]')); ok("connexion à la gestion de démo avec le mot de passe de démonstration");
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(800);
    assert.ok((await p.evaluate(() => document.body.innerText)).includes(ref), "la commande doit être listée"); ok("la commande du client apparaît dans la gestion");
    const etapes = [];
    for (let k = 0; k < 3; k++) {
      const qs = await p.$('[data-c46="quick-status"]'); if (!qs) break;
      etapes.push((await qs.textContent()).trim()); await qs.click(); await p.waitForTimeout(1200);
      const pv = await p.$(".c46-prevenir-go");
      assert.ok(pv, "un bouton Prévenir doit suivre le changement d'étape « " + etapes[k] + " »");
      const href = await pv.getAttribute("href");
      assert.match(href || "", /^https:\/\/wa\.me\/33612345678\?text=/, "Prévenir ouvre WhatsApp vers le numéro du client : " + href);
    }
    assert.equal(etapes.length, 3); ok("trois étapes franchies (" + etapes.join(" → ") + "), chacune avec « Prévenir » sur WhatsApp vers le client");
    const apres = (await lireCle("corner69.commandes.demo"))[ref];
    assert.equal(apres.etape, 3); ok("l'étape enregistrée suit la console (étape " + apres.etape + ")");

    /* 3. affectation au livreur de démo, puis page livreur */
    await p.evaluate(() => document.querySelector('[data-tab="couriers"]').click()); await p.waitForTimeout(1000);
    const sel = await p.$("select[data-assign]"); assert.ok(sel, "le sélecteur d'affectation doit exister");
    const code = await p.evaluate(s => [...s.options].map(o => o.value).filter(Boolean)[0], sel); await sel.selectOption(code); await p.waitForTimeout(1500);
    assert.equal((await lireCle("corner69.assignations"))[ref], "1234"); ok("commande affectée au livreur de démonstration");
    await p.goto(U + "livreur.html" + Q); await p.waitForTimeout(1500);
    if (await p.$("#lMdp")) { await p.fill("#lMdp", "1234"); await p.evaluate(() => document.getElementById("lEntrer").click()); await p.waitForTimeout(1800); }
    const tournee = await p.evaluate(() => document.body.innerText);
    assert.ok(/À livrer\s*\(1\)/.test(tournee) && tournee.includes("Ami Test"), "le livreur voit la commande"); ok("le livreur (code 1234) voit la commande à livrer");

    /* 4. avis : envoyé par le client, en attente, publié par la boutique, visible en vitrine */
    await p.goto(U + "index.html" + Q + "#/avis"); await p.waitForTimeout(2000); await fermerAccueil();
    await p.evaluate(() => { document.querySelector('.etoile[data-note="5"]').click(); }); await p.fill("#avisTexte", "Parcours de démonstration très clair.");
    await p.evaluate(() => document.querySelector("[data-envoyer-avis]").click()); await p.waitForTimeout(600);
    assert.equal(((await lireCle("corner69.avis.attente")) || []).length, 1); ok("l'avis du client attend la relecture de la boutique");
    await connexionDemo(p, U, Q);
    await p.evaluate(() => document.querySelector('[data-tab="business"]').click()); await p.waitForTimeout(900);
    await p.click('[data-c46="toggle-review"]'); await p.waitForTimeout(900);
    assert.equal(((await lireCle("corner69.avis.attente")) || []).length, 0); assert.equal(((await lireCle("corner69.avis.demo")) || []).filter(a => /Parcours de démonstration/.test(a.texte)).length, 1);
    ok("la boutique publie l'avis depuis la gestion");
    await p.goto(U + "index.html" + Q + "#/avis"); await p.waitForTimeout(2000); await fermerAccueil();
    assert.ok((await p.evaluate(() => document.body.innerText)).includes("Parcours de démonstration très clair."), "l'avis publié doit être visible"); ok("l'avis publié apparaît dans la vitrine");

    /* 5. Telegram : simulation annoncée, rien n'est présenté comme envoyé */
    await connexionDemo(p, U, Q, "reglages");
    assert.match(await p.evaluate(() => document.body.innerText), /Démonstration : aucun message Telegram n.est envoyé/); ok("l'encart Telegram annonce clairement la simulation");
    await p.evaluate(() => { const m = document.getElementById("c46-tg-mode"); m.value = "shared"; m.dispatchEvent(new Event("change", { bubbles: true })); }); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('[data-c46="tg-test"]').click()); await p.waitForTimeout(600);
    const t = await toast();
    assert.match(t, /Simulation : rien n.a été envoyé/); assert.ok(!/test envoyé/i.test(t)); ok("le message de test Telegram est une simulation annoncée, jamais « envoyé »");
    assert.match(await p.evaluate(() => document.body.innerText), /rien n.est envoyé/i); ok("le pied de la gestion rappelle que rien n'est envoyé en démonstration");

    /* 6. réglages : la page historique ouvre les réglages de la console */
    await p.goto(U + "reglages.html" + Q); await p.waitForTimeout(2500);
    assert.match(p.url(), /gestion\.html\?mode=local&boutique=parcours-e2e#reglages$/); ok("reglages.html ouvre les réglages de la console de démo");

    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript sur tout le parcours");
    assert.deepEqual(appelsExterieurs.filter(u => /supabase\.co|api\.telegram\.org|wa\.me|graph\.facebook/.test(u)), [], "aucun appel vers un vrai service : " + appelsExterieurs.join(", ")); ok("aucun appel vers un vrai service (serveur, Telegram, WhatsApp)");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
