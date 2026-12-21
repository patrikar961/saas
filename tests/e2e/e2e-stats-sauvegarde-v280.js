"use strict";
/* Test NAVIGATEUR V280 : Statistiques et sauvegarde des données (démo locale, même code que la gestion en ligne).
   Commandes d'exemple réparties sur 60 jours : chiffres de la période, comparaison, produits, moments forts, modes,
   puis téléchargement des tableaux (commandes, clients, produits) et de la sauvegarde complète. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const { connexionDemo } = require("./demo-console.js");
const jour = (n, h) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 10, 0, 0); return d.toISOString(); };
/* 30 derniers jours : 4 commandes (dont 1 annulée), 2 clients dont 1 revenu ; 30 jours d'avant : 1 commande. */
const CMDS = {
  "R1": { etape: 4, cree_le: jour(1, 19), client_nom: "Alice Martin", client_tel: "0612345678", mode: "livraison", adresse: "1 rue A", ville: "Lyon", articles: [{ nom: "Thé vert", qte: 2, prix: 10 }], total: 20 },
  "R2": { etape: 4, cree_le: jour(3, 19), client_nom: "Alice Martin", client_tel: "06 12 34 56 78", mode: "livraison", articles: [{ nom: "Thé vert", qte: 1, prix: 10 }, { nom: "=Tasse", qte: 1, prix: 20 }], total: 30 },
  "R3": { etape: 2, cree_le: jour(5, 12), client_nom: "Bob; \"le pro\"", client_tel: "0700000000", mode: "meetup", articles: [{ nom: "Café", qte: 1, prix: 50 }], total: 50 },
  "R4": { statut: "annulee", etape: 0, cree_le: jour(2, 9), client_nom: "=1+1 Zoé", client_tel: "0711111111", mode: "livraison", articles: [{ nom: "Café", qte: 9, prix: 50 }], total: 450 },
  "R0": { etape: 4, cree_le: jour(40, 19), client_nom: "Ancien", client_tel: "0799999999", mode: "livraison", articles: [{ nom: "Café", qte: 1, prix: 50 }], total: 50 },
};
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await connexionDemo(p, U, "?mode=local&boutique=st280");
    await p.evaluate(c => localStorage.setItem("corner69.commandes.demo", c), JSON.stringify(CMDS));
    await p.evaluate(() => document.querySelector('[data-c46="plus"]').click()); await p.waitForTimeout(200);
    assert.match(await p.textContent("#c46-plus"), /Statistiques[\s\S]*sauvegarde de vos données/); ok("« Plus » → « 📊 Statistiques » (avec la sauvegarde)");
    await p.evaluate(() => document.querySelector('#c46-plus [data-tab="stats"]').click()); await p.waitForSelector(".c46-st-tuiles", { timeout: 6000 });
    const t = await p.$$eval(".c46-st-tuiles .c46-card", l => l.map(x => x.innerText.replace(/\s+/g, " ").trim()));
    assert.match(t[0], /Ventes 100,00 € \+100 %/); assert.match(t[1], /Commandes 3 \+200 %/); assert.match(t[2], /Panier moyen 33,33 €/); assert.match(t[3], /Clients 2 1 revenu plusieurs fois/);
    ok("30 jours : ventes 100 € (+100 %), 3 commandes, panier 33,33 €, 2 clients dont 1 fidèle — l'annulée ne compte pas");
    const top = await p.$$eval(".c46-st-top li", l => l.map(x => x.querySelector("span").textContent + "|" + x.querySelector("b").textContent));
    assert.deepEqual(top, ["Café|50,00 €", "Thé vert|30,00 €", "=Tasse|20,00 €"]); ok("produits les plus vendus, classés par chiffre d'affaires");
    assert.match(await p.textContent(".c46-content, #c46-content"), /Le plus de commandes : [\s\S]*vers 19 h/); ok("moments forts : l'heure de pointe (19 h)");
    const modes = await p.$$eval(".c46-st-modes div", l => l.map(x => x.innerText.replace(/\s+/g, " ").trim()));
    assert.deepEqual(modes, ["🛵 Livraison 67 %", "🤝 Retrait 33 %"]); ok("répartition livraison / retrait");
    assert.match(await p.textContent("#c46-content"), /1 commande annulée sur la période/); ok("les annulations sont signalées à part");
    await p.click('[data-c46="stats-periode"][data-j="7"]'); await p.waitForTimeout(700);
    assert.match(await p.$eval(".c46-st-tuiles .c46-card", x => x.innerText.replace(/\s+/g, " ")), /Ventes 100,00 €/);
    assert.equal(await p.$$eval(".c46-st-barres", l => l[0].querySelectorAll(".c46-st-col").length), 7); ok("7 jours : une barre par jour");
    await p.click('[data-c46="stats-periode"][data-j="365"]'); await p.waitForTimeout(700);
    assert.equal(await p.$$eval(".c46-st-barres", l => l[0].querySelectorAll(".c46-st-col").length), 12); ok("12 mois : une barre par mois");
    const dl = async quoi => { const [d] = await Promise.all([p.waitForEvent("download"), p.click('[data-quoi="' + quoi + '"]')]); const f = await d.path(); return { nom: d.suggestedFilename(), txt: fs.readFileSync(f, "utf8") }; };
    let f = await dl("commandes");
    assert.match(f.nom, /^commandes-st280-\d{4}-\d{2}-\d{2}\.csv$/); assert.ok(f.txt.startsWith("\ufeffRéférence;Date;Statut;Client"));
    assert.equal(f.txt.trim().split("\r\n").length, 6); assert.match(f.txt, /"Bob; ""le pro"""/); assert.match(f.txt, /;'=1\+1 Zoé;/); assert.ok(!f.txt.split(/\r\n/).some(l => l.split(";").some(c => /^[=+@]/.test(c)))); assert.match(f.txt, /;50;/);
    ok("tableau des commandes : toutes les commandes, « ; » et guillemets protégés, aucune formule exécutable (=1+1 → '=1+1)");
    f = await dl("clients"); const lignes = f.txt.trim().split("\r\n");
    assert.equal(lignes.length, 5); assert.match(lignes[1], /^Alice Martin;06 ?12/); assert.match(lignes[1], /;2;50;/);
    ok("tableau des clients : un client par numéro (Alice : 2 commandes, 50 €), du plus gros au plus petit");
    f = await dl("produits"); assert.match(f.txt, /^\ufeffProduit;Rayon;Prix \(€\)/); assert.ok(f.txt.trim().split("\r\n").length > 1); ok("tableau des produits");
    f = await dl("complete"); const j = JSON.parse(f.txt); assert.match(f.nom, /^sauvegarde-st280-.*\.json$/);
    assert.equal(j.commandes.length, 5); assert.ok(Array.isArray(j.produits) && j.produits.length > 0); assert.ok(j.reglages && typeof j.reglages === "object"); ok("sauvegarde complète : commandes, produits, catégories, réglages");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
