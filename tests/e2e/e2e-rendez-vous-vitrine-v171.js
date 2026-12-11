"use strict";
/* V171 — rendez-vous, partie vitrine (démo locale, téléphone simulé) :
   prestation « 📅 » dans le catalogue → jours (jour fermé grisé) → créneaux libres → coordonnées → confirmation + agenda,
   créneau pris qui disparaît, agenda de la gestion, « Mes rendez-vous » avec annulation dans le délai, confirmation manuelle. */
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
const isoJ = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const dow = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return String(d.getDay() || 7); };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ ...devices["iPhone 13"], timezoneId: "Europe/Paris" });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const p = await ctx.newPage(); const erreurs = [];
    p.on("pageerror", e => erreurs.push(e.message)); p.on("dialog", d => d.accept());
    const Q = "?mode=local&boutique=salon-vit-v171&secteur=services";
    const lireCle = (k) => p.evaluate(c => JSON.parse(localStorage.getItem(c) || "null"), k);
    const fermerAccueil = () => p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const dernierMessage = () => p.evaluate(() => { const l = document.querySelectorAll("#messages .msg"); return l.length ? l[l.length - 1].textContent : ""; });
    const ferme = dow(2);
    const horaires = {}; for (const j of ["1", "2", "3", "4", "5", "6", "7"]) horaires[j] = j === ferme ? [] : [{ debut: "09:00", fin: "12:00" }, { debut: "14:00", fin: "18:00" }];
    const reglages = (extra) => ({ nom: "Salon Démo", infos: { secteur: "services" }, accueil: { actif: false }, rendez_vous: Object.assign({ actif: true, confirmation: "auto", capacite: 1, pas: 30, delai_max_jours: 14, delai_min_heures: 0, annulation_client: true, annulation_heures: 24, horaires }, extra || {}) });
    /* préparation (comme si le commerçant l'avait fait dans sa gestion) */
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(800);
    await p.evaluate(([r]) => {
      localStorage.setItem("corner69.reglages.demo", JSON.stringify(r));
      localStorage.setItem("corner69.produits.perso", JSON.stringify([
        { id: "coupe", nom: "Coupe femme", prix: 35, rayon: "divers", emoji: "✂️", stock: "disponible", rdv: { actif: true, duree: 45 } },
        { id: "shampoing", nom: "Shampoing doux", prix: 9, rayon: "divers", emoji: "🧴", stock: "disponible" }]));
    }, [reglages()]);
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(2200); await fermerAccueil(); await p.waitForTimeout(300);

    /* 1. Catalogue mixte */
    assert.ok(await p.$('[data-reserver="coupe"]') && await p.$('[data-ajout="shampoing"]') && !(await p.$('[data-ajout="coupe"]')));
    ok("catalogue mixte : la prestation a un bouton 📅 Réserver, le produit garde « + » (panier)");
    await p.evaluate(() => document.querySelector('[data-reserver="coupe"]').click()); await p.waitForTimeout(600);
    assert.equal(await p.evaluate(() => document.querySelector(".vue.actif").dataset.vue), "rdv");
    assert.match(await p.evaluate(() => document.getElementById("rdvContenu").innerText), /Coupe femme[\s\S]*45 min[\s\S]*35,00 €/); ok("vue réservation : prestation, durée et prix");
    const jourFerme = await p.evaluate((j) => { const x = document.querySelector('[data-rdv-jour="' + j + '"]'); return x && x.disabled && /fermé/.test(x.textContent); }, isoJ(2));
    assert.ok(jourFerme); ok("un jour fermé est grisé et indiqué « fermé »");

    /* 2. Jour + créneaux */
    const J1 = isoJ(1) === isoJ(2) ? isoJ(3) : (dow(1) === ferme ? isoJ(3) : isoJ(1));
    await p.click('[data-rdv-jour="' + J1 + '"]'); await p.waitForTimeout(500);
    let heures = await p.evaluate(() => [...document.querySelectorAll("[data-rdv-heure]")].map(x => x.dataset.rdvHeure));
    assert.deepEqual(heures, ["09:00", "09:30", "10:00", "10:30", "11:00", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"]);
    ok("créneaux de 45 min toutes les 30 min dans les deux plages (pause respectée, rien ne déborde)");
    await p.click('[data-rdv-heure="10:00"]'); await p.waitForTimeout(400);
    await p.fill("#rNom", "Léa Client"); await p.fill("#rTel", "0611223344"); await p.fill("#rNote", "Première visite");
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); }); await p.waitForTimeout(300);
    assert.equal(await p.inputValue("#rNom"), "Léa Client"); ok("les coordonnées sont conservées quand on choisit le canal de contact");
    await p.click("[data-rdv-confirmer]"); await p.waitForTimeout(900);
    const res = await p.evaluate(() => document.getElementById("rdvContenu").innerText);
    assert.match(res, /Rendez-vous confirmé/); assert.match(res, /10:00/); assert.match(res, /Référence/);
    const ics = await p.getAttribute("[data-rdv-ics]", "href"); assert.ok(decodeURIComponent(ics).includes("BEGIN:VEVENT") && decodeURIComponent(ics).includes("Coupe femme"));
    ok("confirmation automatique : récapitulatif, référence et « Ajouter à mon agenda » (.ics)");
    let rdvs = await lireCle("corner69.rdv.demo");
    assert.equal(rdvs.length, 1); assert.equal(rdvs[0].statut, "confirmee"); assert.deepEqual(rdvs[0].client, { nom: "Léa Client", tel: "0611223344", contact_canal: "whatsapp", contact_valeur: "0611223344", note: "Première visite" });
    assert.equal((await lireCle("corner69.rdv.mes")).length, 1); ok("rendez-vous enregistré (client, canal, précision) et gardé dans « Mes rendez-vous »");

    /* 3. Créneau pris */
    await p.click("[data-rdv-autre]"); await p.waitForTimeout(300); await p.click('#rdvContenu [data-reserver="coupe"]'); await p.waitForTimeout(400);
    await p.click('[data-rdv-jour="' + J1 + '"]'); await p.waitForTimeout(500);
    heures = await p.evaluate(() => [...document.querySelectorAll("[data-rdv-heure]")].map(x => x.dataset.rdvHeure));
    assert.ok(!heures.includes("09:30") && !heures.includes("10:00") && !heures.includes("10:30") && heures.includes("09:00") && heures.includes("11:00"), heures.join(","));
    ok("capacité 1 : les créneaux qui chevauchent 10:00–10:45 disparaissent, les autres restent");

    /* 4. Gestion : le rendez-vous apparaît dans l'agenda */
    await connexionDemo(p, U, Q);
    await p.evaluate(() => document.querySelector('[data-tab="bookings"]').click()); await p.waitForTimeout(600);
    await p.evaluate((j) => { const x = document.querySelector('[data-c46="rdv-jour"][data-jour="' + j + '"]'); if (x) x.click(); else document.querySelector('[data-c46="rdv-jour"][data-jour="tous"]').click(); }, J1); await p.waitForTimeout(400);
    assert.match(await p.evaluate(() => document.querySelector("#c46-content").innerText), /10:00 → 10:45[\s\S]*Coupe femme[\s\S]*Léa Client/); ok("la boutique voit le rendez-vous dans son agenda (heure, prestation, client)");

    /* 5. Annulation par le client (rendez-vous à J+5) */
    await p.goto(U + "index.html" + Q + "#/rdv"); await p.waitForTimeout(1800); await fermerAccueil();
    await p.evaluate(() => document.querySelector('[data-reserver="coupe"]').click()); await p.waitForTimeout(400);
    const J5 = dow(5) === ferme ? isoJ(6) : isoJ(5);
    await p.click('[data-rdv-jour="' + J5 + '"]'); await p.waitForTimeout(400); await p.click('[data-rdv-heure="14:00"]'); await p.waitForTimeout(300);
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); }); await p.waitForTimeout(200);
    await p.click("[data-rdv-confirmer]"); await p.waitForTimeout(900);
    const mes = await lireCle("corner69.rdv.mes"); const refJ5 = mes[0].ref;
    await p.waitForSelector('[data-rdv-annuler="' + refJ5 + '"]', { timeout: 4000 });
    await p.click('[data-rdv-annuler="' + refJ5 + '"]'); await p.waitForTimeout(700);
    assert.equal((await lireCle("corner69.rdv.demo")).find(x => x.ref === refJ5).statut, "annulee"); assert.match(await dernierMessage(), /Rendez-vous annulé/);
    ok("« Mes rendez-vous » : annulation en ligne dans le délai, le créneau est libéré");
    await p.evaluate(() => { location.hash = "#/suivi"; }); await p.reload(); await p.waitForTimeout(1800); await fermerAccueil();
    assert.equal(await p.evaluate(() => document.getElementById("lienMesRdv").hidden), false); ok("la page Suivi propose « 📅 Mes rendez-vous »");

    /* 6. Confirmation manuelle + délai d'annulation dépassé */
    await p.evaluate(([r]) => localStorage.setItem("corner69.reglages.demo", JSON.stringify(r)), [reglages({ confirmation: "manuelle", annulation_heures: 168 })]);
    await p.goto(U + "index.html" + Q); await p.waitForTimeout(1800); await fermerAccueil();
    await p.evaluate(() => document.querySelector('[data-reserver="coupe"]').click()); await p.waitForTimeout(400);
    await p.click('[data-rdv-jour="' + J5 + '"]'); await p.waitForTimeout(400); await p.click('[data-rdv-heure="15:00"]'); await p.waitForTimeout(300);
    await p.evaluate(() => { const c = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (c) c.click(); }); await p.waitForTimeout(200);
    assert.match(await p.evaluate(() => document.getElementById("rdvForm").innerText), /La boutique confirmera votre demande/);
    await p.click("[data-rdv-confirmer]"); await p.waitForTimeout(900);
    assert.match(await p.evaluate(() => document.getElementById("rdvContenu").innerText), /Demande envoyée/); ok("confirmation manuelle : « Demande envoyée », la boutique valide");
    await p.waitForTimeout(500);
    const derniere = (await lireCle("corner69.rdv.mes"))[0].ref;
    assert.equal(await p.$('[data-rdv-annuler="' + derniere + '"]'), null);
    assert.match(await p.evaluate((r) => document.querySelector('[data-mon-rdv="' + r + '"]').innerText, derniere), /délai d’annulation en ligne \(168 h avant\) est passé : contactez la boutique/);
    ok("délai d'annulation dépassé : pas de bouton, le client est invité à contacter la boutique");

    /* 7. Rendez-vous fermés */
    await p.evaluate(([r]) => localStorage.setItem("corner69.reglages.demo", JSON.stringify(r)), [reglages({ actif: false })]);
    await p.goto(U + "index.html" + Q + "#/rdv"); await p.reload(); await p.waitForTimeout(1800); await fermerAccueil();
    assert.match(await p.evaluate(() => document.getElementById("rdvContenu").innerText), /n’est pas ouverte/); ok("rendez-vous coupés par la boutique : message clair, aucun créneau proposé");

    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
