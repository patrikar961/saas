"use strict";
/* Test NAVIGATEUR V118 : vitrine + commande + suivi en mode central (faux serveur).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-central-storefront-v118.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const REGLAGES = { nom: "Boutique Centrale", slogan: "Vraie boutique", livraison: { zone: "Lorient", frais: 3.5, gratuiteAPartirDe: 45, minimum: 10 },
  modes: { meetup: true, livraison: true, envoi: false }, modes_publics: { meetup: true, livraison: true, envoi: false }, infos: { canaux_client: ["whatsapp", "phone"] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  const erreurs = [];
  async function ouvrir(opts) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage();
    p.on("pageerror", e => erreurs.push(e.message));
    const etat = { appels: [], urls: [], commandes: {}, produits: opts.produits, echec: opts.echec || null, coupureReponse: false };
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      etat.urls.push(u);
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Boutique Centrale", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
      if (u.includes("tenant-storefront-api")) {
        const c = JSON.parse(r.request().postData() || "{}"); etat.appels.push(c);
        if (c.action === "catalogue") return rep({ ok: true, produits: etat.produits, categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages: REGLAGES });
        if (c.action === "create-order") {
          if (etat.echec) return rep({ ok: false, error: etat.echec.error, reason: etat.echec.reason }, etat.echec.status);
          let o = Object.values(etat.commandes).find(x => x.idem === c.idem_key);
          if (!o) {
            const sous = c.articles.reduce((t, a) => { const p = etat.produits.find(x => x.id === a.id); const op = p.contenu.options.find(x => x.id === a.option); return t + (op ? op.prix : p.prix) * a.qte; }, 0);
            o = { idem: c.idem_key, ref: "REF" + (Object.keys(etat.commandes).length + 1).toString().padStart(7, "0"), jeton: "j".repeat(64), sous, frais: c.mode === "meetup" ? 0 : 3.5, client: c, statut: "en_cours" };
            etat.commandes[o.ref] = o;
          }
          if (etat.coupureReponse) { etat.coupureReponse = false; return r.abort(); }
          return rep({ ok: true, ref: o.ref, jeton: o.jeton, statut: "en_cours", etape: 0, total: o.sous + o.frais, frais: o.frais, sous_total: o.sous });
        }
        if (c.action === "track") {
          const o = etat.commandes[c.ref]; if (!o || o.jeton !== c.token) return rep({ ok: false, error: "Suivi introuvable." }, 404);
          return rep({ ok: true, commande: { ref: o.ref, statut: o.statut, etape: 0, client: { mode: o.client.mode, adresse: o.client.adresse, nom: o.client.nom, tel: o.client.telephone, paiement: "especes", paye_etat: "attendu", contact_canal: o.client.contact },
            lignes: o.client.articles.map(a => ({ id: a.id, nom: "Produit Central A", option_nom: "", prix: 12.5, qte: a.qte })), totaux: { sous_total: o.sous, frais: o.frais, total: o.sous + o.frais }, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
        }
      }
      return rep({});
    });
    return { p, ctx, etat };
  }
  const PA = { id: "pa", nom: "Produit Central A", rayon: "cafes", prix: 12.5, stock: "disponible", contenu: { options: [], description: "Vrai produit" } };
  const PR = { id: "pr", nom: "Produit Rupture", rayon: "cafes", prix: 9, stock: "rupture", contenu: { options: [] } };
  const PB = { id: "pb", nom: "Produit Variantes", rayon: "cafes", prix: 20, stock: "disponible", contenu: { options: [{ id: "s", nom: "Petit", prix: 20, stock: "disponible" }, { id: "g", nom: "Grand", prix: 30, stock: "rupture" }] } };
  const Q = "index.html?boutique=demo";
  async function versCommande(p) {
    await p.goto(U + Q); await p.waitForTimeout(1500);
    for (let k = 0; k < 2; k++) { await p.evaluate(() => document.querySelector("[data-ajout]").click()); await p.waitForTimeout(150); }
    await p.goto(U + Q + "&v=2#/commander"); await p.waitForTimeout(1500);
  }
  async function remplir(p) {
    await p.fill("#cNom", "Test Client"); await p.fill("#cTel", "0612345678");
    await p.evaluate(() => { const b = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (b) b.click(); });
  }
  try {
    /* 1. la garde V58 est levée et la vitrine n'affiche QUE les produits du serveur */
    let { p, etat } = await ouvrir({ produits: [PA, PR, PB] });
    await p.goto(U + Q); await p.waitForTimeout(1800);
    const texte = await p.evaluate(() => document.body.innerText);
    assert.ok(!/en cours de raccordement|Ouverture de la boutique en préparation/.test(texte)); ok("la vitrine centrale s'ouvre (plus de message de blocage V58)");
    assert.match(texte, /Produit Central A/); assert.match(texte, /Boutique Centrale/); ok("les produits et le nom viennent du serveur de la boutique");
    const demo = await p.evaluate(() => (window.CORNER69_PRODUITS || []).map(x => x.nom));
    assert.ok(demo.length > 0 && demo.every(nm => !texte.includes(nm)), "un produit de démo est affiché"); ok("aucun produit de démonstration n'est affiché");
    const rupt = await p.evaluate(() => [...document.querySelectorAll(".carte__etat--rupture")].map(e => e.closest("[data-id], .carte, article, li") ? e.closest("[data-id], .carte, article, li").innerText : e.innerText));
    assert.equal(rupt.length, 1, JSON.stringify(rupt)); assert.match(rupt[0], /Produit Rupture/); ok("seul le produit en rupture est marqué épuisé");
    await p.goto(U + Q + "&v=9#/avis"); await p.waitForTimeout(1200);
    assert.match(await p.evaluate(() => document.getElementById("avisListe").innerText), /premier à donner votre avis/);
    assert.match(await p.evaluate(() => document.body.innerText), /Réservé aux clients dont la commande a été livrée/); ok("avis : liste honnête (vide) et formulaire réservé aux commandes livrées");
    await p.context().close();
    /* 2. catalogue vide : on voit une boutique vide, jamais la démo */
    ({ p } = await ouvrir({ produits: [] }));
    await p.goto(U + Q); await p.waitForTimeout(1800);
    const vide = await p.evaluate(() => document.body.innerText);
    assert.ok(demo.every(nm => !vide.includes(nm))); ok("catalogue vide : aucun produit de démonstration ne réapparaît");
    await p.context().close();
    /* 3. commande : aucune valeur de confiance envoyée, total serveur, jeton gardé */
    ({ p, etat } = await ouvrir({ produits: [PA, PB] }));
    await versCommande(p); await remplir(p);
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1500);
    const cmd = etat.appels.find(a => a.action === "create-order"); assert.ok(cmd, "aucune création de commande");
    assert.ok(!("total" in cmd) && !("frais" in cmd) && !("sousTotal" in cmd) && !("boutique_id" in cmd), "valeurs de confiance envoyées : " + Object.keys(cmd));
    assert.ok(cmd.articles.every(a => !("prix" in a) && !("nom" in a)), JSON.stringify(cmd.articles)); ok("le navigateur n'envoie ni prix, ni frais, ni total, ni boutique_id");
    assert.match(cmd.idem_key, /^c69[0-9a-f]{32}$/); ok("une clé d'idempotence est envoyée");
    const stocke = await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.includes("central.suivi.demo")).map(([, v]) => v).join(""));
    assert.match(stocke, /REF0000001/); assert.ok(!stocke.includes("suivi_hash")); ok("le jeton de suivi est conservé sur l'appareil");
    assert.ok(etat.urls.every(u => !/\/rest\/v1\/|\/rpc\//.test(u)), etat.urls.join("\n")); ok("aucun appel aux tables ou RPC historiques globales");
    /* 4. suivi */
    await p.goto(U + Q + "&v=3#/suivi"); await p.waitForTimeout(2000);
    const suivi = await p.evaluate(() => document.body.innerText);
    assert.match(suivi, /REF0000001/); assert.match(suivi, /espèces/i); assert.doesNotMatch(suivi, /Paiement attendu/); ok("le suivi relit la commande avec le jeton, et le paiement en espèces est libellé à la remise");
    assert.ok(etat.appels.some(a => a.action === "track" && a.token === "j".repeat(64))); ok("le suivi s'authentifie par jeton, jamais par le téléphone");
    await p.context().close();
    /* 5. rejeu réseau : même clé, une seule commande */
    ({ p, etat } = await ouvrir({ produits: [PA] }));
    etat.coupureReponse = true;
    await versCommande(p); await remplir(p);
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1500);
    await p.evaluate(() => { const b = document.querySelector("[data-envoyer-commande]"); if (b) { b.disabled = false; b.click(); } }); await p.waitForTimeout(1500);
    const creations = etat.appels.filter(a => a.action === "create-order");
    assert.equal(creations.length, 2); assert.equal(creations[0].idem_key, creations[1].idem_key); assert.equal(Object.keys(etat.commandes).length, 1); ok("réponse perdue puis nouvel essai : même clé d'idempotence, une seule commande");
    await p.context().close();
    /* 6. refus serveur : le message du serveur est montré, le panier est conservé */
    ({ p, etat } = await ouvrir({ produits: [PA], echec: { status: 409, error: "Stock insuffisant pour une quantité demandée.", reason: "insufficient_stock" } }));
    await versCommande(p); await remplir(p);
    await p.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await p.waitForTimeout(1200);
    assert.match(await p.evaluate(() => document.querySelector("#messages").innerText), /Stock insuffisant/); ok("un refus du serveur (stock) est expliqué au client");
    assert.notEqual(await p.evaluate(() => document.querySelector(".vue.actif").dataset.vue), "suivi"); ok("après un refus, la commande n'est pas présentée comme passée");
    await p.context().close();
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
