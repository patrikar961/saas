"use strict";
/* V175 — pages légales : le commerçant remplit ses informations légales dans les Réglages ;
   la vitrine affiche Mentions légales, CGV et Confidentialité (liens en bas de page et à la commande). */
const assert = require("assert");
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const { connexionDemo, enregistrerReglages } = require("./demo-console");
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
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"] });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const p = await ctx.newPage(); const erreurs = [];
    p.on("pageerror", e => erreurs.push(e.message)); p.on("dialog", d => d.accept());
    const Q = "?mode=local&boutique=legal-v175";
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const toast = () => p.evaluate(() => (document.getElementById("c46-toast") || {}).textContent || "");
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const texteLegal = () => p.evaluate(() => document.getElementById("legalContenu").innerText);

    /* 1. Réglages */
    await connexionDemo(p, U, Q, "reglages");
    assert.match(await p.evaluate(() => document.querySelector("[data-legal-manque]").textContent), /À compléter : nom et prénom, SIRET, adresse, e-mail/);
    ok("réglages : la section « Informations légales » liste ce qui manque");
    await p.fill("#c46-r-l-nom", "Léa Martin"); await p.fill("#c46-r-l-siret", "123 456"); await enregistrerReglages(p);
    assert.match(await toast(), /SIRET compte 14 chiffres/); ok("SIRET incomplet : refus clair");
    await p.fill("#c46-r-l-siret", "123 456 789 00012"); await p.fill("#c46-r-l-adresse", "12 rue du Port, 56100 Lorient");
    await p.fill("#c46-r-l-email", "lea@cafe-lorient.fr"); await p.check("#c46-r-l-franchise");
    await p.fill("#c46-r-l-mediateur", "CM2C"); await p.fill("#c46-r-l-mediateur-site", "https://www.cm2c.net");
    await enregistrerReglages(p);
    const ml = (await lireCle("corner69.reglages.demo")).mentions_legales;
    assert.equal(ml.nom, "Léa Martin"); assert.equal(ml.siret, "123 456 789 00012"); assert.equal(ml.franchise_tva, true); assert.equal(ml.mediateur_nom, "CM2C");
    ok("informations légales enregistrées");
    await connexionDemo(p, U, Q, "reglages");
    assert.match(await p.evaluate(() => document.querySelector("[data-legal-manque]").textContent), /complètes/);
    assert.equal(await p.inputValue("#c46-r-l-adresse"), "12 rue du Port, 56100 Lorient"); ok("rechargées à l'identique, marquées complètes");

    /* 2. Vitrine */
    await p.goto(U + "index.html" + Q); await p.reload(); await p.waitForTimeout(1800); await fermerAccueil();
    await p.evaluate(() => document.querySelector('.liens [data-legal="mentions"]').click()); await p.waitForTimeout(500);
    let t = await texteLegal();
    assert.ok(t.includes("Léa Martin") && t.includes("123 456 789 00012") && t.includes("293 B") && t.includes("ShopTavitrine"), t);
    assert.ok(!/supabase/i.test(t)); ok("vitrine : « Mentions légales » en bas de page, avec l'identité du vendeur et l'hébergement ShopTavitrine");
    await p.evaluate(() => document.querySelector('#legalContenu [data-legal="cgv"]').click()); await p.waitForTimeout(400);
    t = await texteLegal();
    assert.ok(t.includes("Conditions générales de vente") && t.includes("14 jours") && t.includes("CM2C"), t);
    assert.equal(await p.evaluate(() => document.querySelector('#legalContenu [data-legal="cgv"]').getAttribute("aria-pressed")), "true");
    ok("onglet CGV : rétractation, médiateur ; onglet allumé");
    await p.evaluate(() => document.querySelector('#legalContenu [data-legal="confidentialite"]').click()); await p.waitForTimeout(400);
    t = await texteLegal(); assert.ok(t.includes("Vos droits") && t.includes("lea@cafe-lorient.fr"), t); ok("onglet Confidentialité : droits et contact du vendeur");
    assert.equal(await p.evaluate(() => document.querySelectorAll("#legalContenu .bandeau").length), 0); ok("informations complètes : aucun avertissement");

    /* 3. À la commande */
    for (let k = 0; k < 4; k++) { await p.evaluate(() => { location.hash = "#/"; }); await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(120); }
    await p.evaluate(() => { location.hash = "#/commander"; }); await p.waitForTimeout(900); await fermerAccueil();
    assert.match(await p.evaluate(() => document.getElementById("commandeContenu").innerText), /En confirmant, vous acceptez les conditions générales de vente/);
    await p.evaluate(() => document.querySelector('#commandeContenu [data-legal="cgv"]').click()); await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => document.querySelector(".vue.actif").dataset.vue), "legal");
    assert.ok((await texteLegal()).includes("Conditions générales de vente")); ok("à la commande : lien direct vers les CGV et la confidentialité");
    await p.goto(U + "index.html" + Q + "#/legal"); await p.waitForTimeout(1500);
    assert.equal(await p.evaluate(() => document.querySelector(".vue.actif").dataset.vue), "legal"); ok("adresse directe #/legal");

    /* 4. Boutique sans informations : pages lisibles + avertissement */
    await p.goto(U + "index.html?mode=local&boutique=legal-vide-v175#/legal"); await p.waitForTimeout(1500);
    t = await texteLegal();
    assert.match(t, /ne sont pas encore renseignées/); assert.ok(!/undefined|null|NaN/.test(t)); ok("boutique sans informations : avertissement, pas de « undefined »");
    assert.deepEqual(erreurs, []);
  } finally { await b.close(); serveur.close(); }
  console.log(n + " vérifications pages légales V175 réussies.");
})().catch(e => { console.error(e); process.exit(1); });
