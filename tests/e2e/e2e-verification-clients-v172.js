"use strict";
/* V172 — vérification d'identité des nouveaux clients (démo locale, téléphone simulé) :
   réglage du commerçant → encart à la commande → instructions dans le suivi (texte personnalisé, boutons WhatsApp/Telegram
   vers la boutique) → « Identité vérifiée » dans la gestion → client mémorisé → refus = commande annulée. */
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
    const Q = "?mode=local&boutique=verif-v172";
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const toast = () => p.evaluate(() => (document.getElementById("c46-toast") || {}).textContent || "");
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const commander = async (nom, tel) => {
      await p.goto(U + "index.html" + Q); await p.reload(); await p.waitForTimeout(2000); await fermerAccueil(); await p.waitForTimeout(300);
      for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(120); }
      await p.evaluate(() => { location.hash = "#/commander"; }); await p.waitForTimeout(1000); await fermerAccueil();
      await p.evaluate(() => { const m = document.querySelector('[data-mode="meetup"]'); if (m) m.click(); }); await p.waitForTimeout(300);
      const notice = await p.evaluate(() => document.getElementById("commandeContenu").innerText);
      /* V221 : client déjà venu sur ce téléphone → carte « Re-bonjour » ; on change de client avec « Modifier ». */
      await p.evaluate(() => { const m = document.querySelector("[data-coords-modifier]"); if (m) m.click(); });
      await p.fill("#cNom", nom); await p.fill("#cTel", tel);
      await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); });
      await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1600);
      const cmds = (await lireCle("corner69.commandes.demo")) || {};
      const ref = Object.keys(cmds).sort((a, c) => String(cmds[c].cree_le).localeCompare(String(cmds[a].cree_le)))[0];
      return { ref, notice, cmd: cmds[ref] };
    };

    /* 1. Réglage du commerçant */
    await connexionDemo(p, U, Q, "reglages");
    assert.equal(await p.isChecked("#c46-r-vc-actif"), false); ok("désactivée par défaut");
    await p.fill("#c46-r-c-whatsapp", "+33 6 12 34 56 78"); await p.fill("#c46-r-c-telegram", "@boutiquedemo");
    await p.check("#c46-r-vc-actif"); await p.uncheck("#c46-r-vc-whatsapp"); await enregistrerReglages(p);
    assert.match(await toast(), /choisissez votre bot, WhatsApp et\/ou Telegram/); ok("activée sans canal : refus clair, rien d'enregistré");
    await p.check("#c46-r-vc-whatsapp"); await p.check("#c46-r-vc-telegram");
    await p.fill("#c46-r-vc-texte", "Je m'appelle {nom}, commande {ref} chez {boutique}");
    await enregistrerReglages(p);
    assert.deepEqual((await lireCle("corner69.reglages.demo")).verification_clients, { actif: true, texte: "Je m'appelle {nom}, commande {ref} chez {boutique}", canaux: ["whatsapp", "telegram"] });
    ok("réglage enregistré : texte personnalisé, WhatsApp et Telegram");

    /* 2. Nouveau client */
    let c1 = await commander("Léa Nouvelle", "0611223344");
    assert.match(c1.notice, /Première commande dans cette boutique \?/); ok("à la commande, un encart prévient de la vérification pour une première commande");
    assert.equal(c1.cmd.verification, "a_faire"); ok("commande d'un nouveau client marquée « à vérifier »");
    await p.waitForSelector("#blocVerification", { timeout: 5000 });
    const bloc = await p.evaluate(() => document.getElementById("blocVerification").innerText);
    assert.ok(bloc.includes("« Je m'appelle Léa Nouvelle, commande " + c1.ref + " chez "), bloc); ok("juste après la commande, le client voit le texte exact à dire (nom, référence et boutique remplacés)");
    const wa = await p.getAttribute('[data-verif-canal="whatsapp"]', "href"), tg = await p.getAttribute('[data-verif-canal="telegram"]', "href");
    assert.ok(wa.startsWith("https://wa.me/33612345678?text=") && decodeURIComponent(wa).includes(c1.ref), wa); assert.equal(tg, "https://t.me/boutiquedemo");
    ok("boutons vers le WhatsApp et le Telegram de la boutique (message pré-rempli avec la référence)");

    /* 3. Gestion : vérifier */
    await connexionDemo(p, U, Q);
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(700);
    assert.match(await p.evaluate(() => document.querySelector(".c46-omid small").textContent), /🪪 à vérifier/);
    assert.equal(await p.evaluate(() => document.querySelector('[data-c46="quick-status"]')), null);
    assert.match(await p.evaluate(() => document.querySelector('.c46-oact [data-c46="verif-client"]').textContent), /Identité vérifiée/);
    ok("gestion : « 🪪 à vérifier », le bouton Confirmer est remplacé par « Identité vérifiée »");
    await p.click('.c46-oact [data-c46="verif-client"]'); await p.waitForTimeout(800);
    assert.equal((await lireCle("corner69.commandes.demo"))[c1.ref].verification, "verifiee"); assert.deepEqual(await lireCle("corner69.clients.verifies"), ["611223344"]);
    assert.match(await p.evaluate(() => (document.querySelector('[data-c46="quick-status"]') || {}).textContent || ""), /^(Confirmer|Accepter la commande)$/); ok("après vérification : client mémorisé, le bouton de confirmation redevient disponible");

    /* 4. Même client : plus de vérification */
    const c2 = await commander("Léa Nouvelle", "+33 6 11 22 33 44");
    assert.equal(c2.cmd.verification, undefined); assert.equal(await p.$("#blocVerification"), null); ok("client déjà vérifié (même numéro, autre format) : aucune nouvelle demande");

    /* 5. Refus */
    const c3 = await commander("Inconnu", "0699887766");
    await connexionDemo(p, U, Q);
    await p.evaluate(() => document.querySelector('[data-tab="orders"]').click()); await p.waitForTimeout(700);
    await p.evaluate((ref) => { const carte = [...document.querySelectorAll(".c46-order")].find(x => x.innerText.includes(ref)); carte.querySelector('[data-c46="toggle-order-detail"]').click(); }, c3.ref); await p.waitForTimeout(400);
    assert.match(await p.evaluate(() => document.querySelector(".c46-verif").innerText), /Nouveau client : vérification à faire/);
    await p.click('.c46-verif [data-c46="verif-client"][data-v="0"]'); await p.waitForTimeout(800);
    const c3b = (await lireCle("corner69.commandes.demo"))[c3.ref];
    assert.equal(c3b.verification, "refusee"); assert.equal(c3b.statut, "annulee"); assert.equal((await lireCle("corner69.clients.verifies")).length, 1);
    ok("refus : la commande est annulée et le client n'est pas mémorisé");

    /* 6. Désactivée */
    await p.goto(U + "index.html" + Q); await connexionDemo(p, U, Q, "reglages"); await p.uncheck("#c46-r-vc-actif"); await enregistrerReglages(p);
    const c4 = await commander("Autre", "0655443322");
    assert.doesNotMatch(c4.notice, /Première commande/); assert.equal(c4.cmd.verification, undefined); ok("vérification coupée : ni encart, ni demande");

    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
