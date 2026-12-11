"use strict";
/* V171 — rendez-vous, partie gestion (démo locale, téléphone simulé) :
   prestation « sur rendez-vous » dans le catalogue, rubrique Réglages → Rendez-vous (horaires, contrôles),
   onglet agenda (demandes à valider, confirmer, terminé, annuler, message prêt à envoyer). */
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
    const Q = "?mode=local&boutique=salon-v171&secteur=services";
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const toast = () => p.evaluate(() => (document.getElementById("c46-toast") || {}).textContent || "");

    /* 1. Réglages → Rendez-vous */
    await connexionDemo(p, U, Q, "reglages");
    assert.equal(await p.$('[data-tab="bookings"]'), null); ok("sans rendez-vous activés ni prestation, pas d'onglet Rendez-vous");
    assert.equal(await p.isChecked("#c46-r-rdv-j1-on"), true); assert.equal(await p.inputValue("#c46-r-rdv-j1-d1"), "09:00"); assert.equal(await p.isChecked("#c46-r-rdv-j7-on"), false);
    ok("horaires proposés par défaut : du lundi au samedi avec pause, dimanche fermé");
    await p.check("#c46-r-rdv-actif"); await p.selectOption("#c46-r-rdv-confirmation", "manuelle"); await p.selectOption("#c46-r-rdv-capacite", "2");
    await p.fill("#c46-r-rdv-j2-f1", "08:00"); await enregistrerReglages(p);
    assert.match(await toast(), /Mardi : l’heure de fin doit suivre l’heure de début/); assert.equal(((await lireCle("corner69.reglages.demo")) || {}).rendez_vous, undefined);
    ok("une plage incohérente (fin avant début) est refusée avec le jour concerné, rien n'est enregistré");
    await p.fill("#c46-r-rdv-j2-f1", "12:00"); await p.uncheck("#c46-r-rdv-j6-on"); await enregistrerReglages(p);
    const rv = (await lireCle("corner69.reglages.demo")).rendez_vous;
    assert.equal(rv.actif, true); assert.equal(rv.confirmation, "manuelle"); assert.equal(rv.capacite, 2); assert.equal(rv.pas, 30);
    assert.deepEqual(rv.horaires["1"], [{ debut: "09:00", fin: "12:00" }, { debut: "14:00", fin: "19:00" }]); assert.deepEqual(rv.horaires["6"], []); assert.deepEqual(rv.horaires["7"], []);
    assert.equal(rv.annulation_client, true); assert.equal(rv.annulation_heures, 24); assert.equal(rv.delai_max_jours, 30);
    ok("réglages enregistrés : confirmation manuelle, capacité 2, horaires par jour, délais par défaut (30 jours, annulation 24 h)");

    /* 2. Catalogue : prestation sur rendez-vous */
    await p.evaluate(() => document.querySelector('[data-tab="products"]').click()); await p.waitForTimeout(800);
    await p.evaluate(() => { const x = document.querySelector('[data-c46="new-product"]'); if (x) x.click(); }); await p.waitForTimeout(500);
    await p.fill("#c46-pname", "Coupe femme"); await p.fill("#c46-price", "35");
    await p.check("#c46-rdv-on"); await p.selectOption("#c46-rdv-duree", "45");
    await p.evaluate(() => document.querySelector('#c46-product button[type=submit]').click()); await p.waitForTimeout(1000);
    const prods = await lireCle("corner69.produits.perso");
    const coupe = (Array.isArray(prods) ? prods : Object.values(prods || {})).find(x => x.nom === "Coupe femme");
    assert.ok(coupe, "prestation enregistrée"); assert.deepEqual(coupe.rdv, { actif: true, duree: 45 });
    assert.match(await p.evaluate(() => document.body.innerText), /35,00 € · 📅 45 min/); ok("la prestation est enregistrée avec sa durée (45 min) et signalée dans le catalogue");

    /* 3. Agenda */
    const demain = new Date(Date.now() + 86400000), j = demain.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
    await p.evaluate(([j]) => localStorage.setItem("corner69.rdv.demo", JSON.stringify([
      { id: "r1", ref: "RDVDEMO001", statut: "demande", debut: j + "T09:00:00+01:00", fin: j + "T09:45:00+01:00", prestation: { nom: "Coupe femme", duree: 45, prix: 35 }, client: { nom: "Léa", tel: "0611223344", contact_canal: "whatsapp" } },
      { id: "r2", ref: "RDVDEMO002", statut: "confirmee", debut: j + "T10:00:00+01:00", fin: j + "T10:45:00+01:00", prestation: { nom: "Coupe femme", duree: 45, prix: 35 }, client: { nom: "Paul", tel: "0622334455", contact_canal: "sms" } }
    ])), [j]);
    await connexionDemo(p, U, Q);
    assert.match(await p.evaluate(() => document.querySelector('[data-tab="bookings"]').textContent), /Rendez-vous \(1\)/); ok("onglet « Rendez-vous (1) » : une demande à valider");
    await p.evaluate(() => document.querySelector('[data-tab="bookings"]').click()); await p.waitForTimeout(700);
    let txt = await p.evaluate(() => document.querySelector("#c46-content").innerText);
    assert.ok(txt.includes("À valider (1)") && txt.includes("Léa") && !txt.includes("Paul"), txt.slice(0, 300)); ok("l'agenda s'ouvre sur les demandes à valider");
    await p.click('[data-c46="rdv-status"][data-statut="confirmee"]'); await p.waitForTimeout(700);
    assert.equal((await lireCle("corner69.rdv.demo")).find(x => x.id === "r1").statut, "confirmee"); ok("confirmer une demande");
    await p.click('[data-c46="rdv-jour"][data-jour="' + j + '"]'); await p.waitForTimeout(400);
    txt = await p.evaluate(() => document.querySelector("#c46-content").innerText);
    assert.ok(/09:00 → 09:45/.test(txt) && /10:00 → 10:45/.test(txt), txt.slice(0, 400)); ok("vue du jour : les deux rendez-vous avec heures de début et de fin");
    const wa = await p.getAttribute('[data-rdv="RDVDEMO001"] a.c46-obtn', "href");
    assert.ok(wa.startsWith("https://wa.me/33611223344?text=") && decodeURIComponent(wa).includes("est confirmé"), wa); ok("message WhatsApp prêt : « votre rendez-vous … est confirmé »");
    const sms = await p.getAttribute('[data-rdv="RDVDEMO002"] a.c46-obtn', "href"); assert.ok(sms.startsWith("sms:+33622334455?&body="), sms); ok("client qui a choisi le SMS : lien SMS");
    await p.click('[data-rdv="RDVDEMO002"] [data-c46="rdv-status"][data-statut="terminee"]'); await p.waitForTimeout(600);
    await p.click('[data-rdv="RDVDEMO001"] [data-c46="rdv-status"][data-statut="annulee"]'); await p.waitForTimeout(600);
    const fin = await lireCle("corner69.rdv.demo");
    assert.deepEqual(fin.map(x => x.statut), ["annulee", "terminee"]); assert.equal(fin[0].client.annule_par, "boutique"); ok("terminé et annulation (après confirmation) enregistrés");
    assert.equal(await p.$('[data-rdv="RDVDEMO002"] [data-c46="rdv-status"]'), null); ok("un rendez-vous terminé n'a plus d'action");

    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
