"use strict";
/* Test NAVIGATEUR V189 : modèles de vitrine réglés dans l'administration (faux serveur).
   - gestion : seuls les modèles proposés à la boutique apparaissent, les conseillés en tête, retour au modèle précédent,
     refus du serveur affiché ; un ancien serveur (sans réglage) garde toute la galerie ;
   - console admin : liste des modèles, identifiant libre conservé, galerie proposé / conseillé, modèles autorisés envoyés ;
   - vitrine : sans choix du commerçant, le modèle attribué par ShopTavitrine s'applique.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-modeles-vitrine-v189.js */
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
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function gestion(boutique, stockeInitial, refuser) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage();
    const etat = { stocke: stockeInitial, envois: [], refuser: !!refuser };
    p.on("pageerror", e => erreurs.push(e.message));
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: etat.stocke } });
        if (c.resource === "settings" && c.action === "save") {
          if (etat.refuser) return rep({ error: "Ce modèle de vitrine n'est pas proposé pour votre boutique. Choisissez-en un autre dans la galerie." }, 400);
          etat.envois.push(c.data); etat.stocke = c.data; return rep({ settings: { donnees: etat.stocke } }); }
        return rep({ items: [] }); }
      return rep({});
    });
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    return { p, ctx, etat };
  }
  const picks = p => p.evaluate(() => [...document.querySelectorAll('[data-pick-key="template"]')].map(x => x.getAttribute("data-pick")));
  const enregistrer = async p => { await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700); };
  try {
    /* 1. Gestion : choix limité à l'activité du modèle attribué, un modèle retiré, un conseillé. */
    const regles = { autorises: "activite", attribue: "c69-07", caches: ["c69-09"], conseilles: ["c69-08"] };
    let g = await gestion({ slug: "demo", nom: "Demo", secteur: "cafe", template_id: "c69-07", modeles: regles },
      { theme: "marine", modes: { meetup: true }, infos: { template_id: "c69-06" } });
    assert.deepEqual(await picks(g.p), ["", "c69-08", "c69-06", "c69-07", "c69-10", "c69-52", "c69-62", "c69-72", "c69-82", "c69-92", "c69-102", "c69-112", "c69-122", "c69-132", "c69-142", "c69-152", "c69-162"]);
    ok("seuls les modèles de l'activité sont proposés, le modèle retiré (c69-09) est absent, le conseillé est en tête");
    assert.equal(await g.p.evaluate(() => document.querySelectorAll("[data-c46-arch]").length), 0); ok("une seule activité : pas de pastilles vers les autres activités");
    assert.match(await g.p.evaluate(() => document.querySelector('[data-pick="c69-08"]').innerText), /⭐[\s\S]*Conseillé/); ok("le modèle conseillé porte une étoile");
    assert.match(await g.p.evaluate(() => document.querySelector('[data-pick=""]').innerText), /préparé pour votre boutique/); ok("« Automatique » annonce le modèle préparé par ShopTavitrine");
    assert.equal(await g.p.evaluate(() => document.querySelectorAll("[data-c46-tpl-retour]").length), 0); ok("pas de bouton de retour tant qu'aucun changement n'est enregistré");
    await g.p.click('[data-pick="c69-10"]'); await enregistrer(g.p);
    assert.equal(g.etat.envois[0].infos.template_id, "c69-10"); assert.equal(g.etat.envois[0].infos.template_precedent, "c69-06");
    ok("changer de modèle mémorise le modèle précédent (c69-06)");
    await g.p.reload(); await g.p.waitForTimeout(2200); await g.p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    assert.match(await g.p.evaluate(() => document.querySelector("[data-c46-tpl-retour]").innerText), /Revenir au modèle précédent : Café & coffee shop · Éditorial/);
    await g.p.click("[data-c46-tpl-retour]"); await g.p.waitForTimeout(200);
    assert.equal(await g.p.evaluate(() => document.getElementById("c46-r-tpl").value), "c69-06");
    assert.equal(await g.p.evaluate(() => document.querySelector('[data-pick="c69-06"]').getAttribute("aria-pressed")), "true");
    await enregistrer(g.p);
    const dernier = g.etat.envois[g.etat.envois.length - 1];
    assert.deepEqual([dernier.infos.template_id, dernier.infos.template_precedent], ["c69-06", "c69-10"]);
    assert.equal(dernier.theme, "marine"); ok("« Revenir au modèle précédent » remet c69-06 et garde les autres réglages");
    g.etat.refuser = true; await g.p.click('[data-pick="c69-08"]'); await enregistrer(g.p);
    assert.match(await g.p.evaluate(() => document.body.innerText), /Ce modèle de vitrine n'est pas proposé pour votre boutique/); ok("un refus du serveur est expliqué au commerçant");
    await g.ctx.close();

    /* 2. Modèle imposé : seulement « Automatique » et le modèle attribué. */
    g = await gestion({ slug: "demo", nom: "Demo", secteur: "cafe", template_id: "c69-41", modeles: { autorises: "attribue", attribue: "c69-41", caches: [], conseilles: [] } },
      { modes: { meetup: true }, infos: {} });
    assert.deepEqual(await picks(g.p), ["", "c69-41"]); ok("modèle imposé : seul le modèle attribué est proposé");
    await g.ctx.close();

    /* 3. Ancien serveur sans réglage des modèles : la galerie reste complète (rien ne disparaît). */
    g = await gestion({ slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, { modes: { meetup: true }, infos: {} });
    assert.equal((await picks(g.p)).length, 18); assert.equal(await g.p.evaluate(() => document.querySelectorAll("[data-c46-arch]").length), 10);
    ok("sans réglage côté serveur : les 10 activités et leurs modèles (dont Signature) restent proposés");
    await g.ctx.close();

    /* 4. Console d'administration. */
    const ctxA = await b.newContext({ viewport: { width: 1280, height: 1000 } }), pa = await ctxA.newPage(); const posts = [];
    pa.on("pageerror", e => erreurs.push(e.message));
    let modeles = [{ template_id: "c69-08", propose: true, conseille: true }];
    const boutiques = [{ id: "1", slug: "gazier", nom: "Royal King", secteur: "commerce", template_id: "Kess", modeles_autorises: "tous", owner_email: "o@x.fr", statut: "active", central_runtime_status: "ready", domains: [] },
      { id: "2", slug: "cafe", nom: "Café", secteur: "cafe", template_id: "c69-08", modeles_autorises: "activite", owner_email: "c@x.fr", statut: "active", central_runtime_status: "ready", domains: [] }];
    await ctxA.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("/auth/v1/token")) return rep({ access_token: "t", user: { id: "u", email: "x@y.fr" } });
      if (u.includes("admin-boutiques")) {
        if (r.request().method() === "POST") { const c = JSON.parse(r.request().postData()); posts.push(c);
          if (c.action === "modele") { modeles = modeles.filter(m => m.template_id !== c.template_id).concat([{ template_id: c.template_id, propose: c.propose, conseille: c.conseille }]); return rep({ modeles }); }
          return rep({ boutique: { ...boutiques[0], domains: [] }, owner_invited: false, webhook_secret_created: false }); }
        return rep({ boutiques, modeles }); }
      if (u.includes("admin-abonnements")) return rep({ abonnements: [] });
      return rep({}); });
    await pa.goto(U + "admin.html"); await pa.fill("#email", "x@y.fr"); await pa.fill("#password", "motdepasse1"); await pa.click("#loginForm button"); await pa.waitForTimeout(1000);
    assert.equal(await pa.evaluate(() => document.querySelectorAll("#template option").length), 171); ok("le modèle attribué se choisit dans une liste des 170 modèles (plus « Automatique »)");
    assert.match((await pa.textContent("#stores")).replace(/\s+/g, " "), /Modèle\s*:?\s*Café & coffee shop · Immersif · choix limité à son activité/); ok("la fiche boutique affiche le nom du modèle et la limite");
    assert.equal(await pa.evaluate(() => document.querySelectorAll(".g-carte").length), 170);
    assert.match(await pa.evaluate(() => [...document.querySelectorAll(".g-carte")][7].innerText), /⭐ Café & coffee shop · Immersif[\s\S]*Attribué à 1 boutique/); ok("la galerie montre les 70 modèles, le conseillé et son utilisation");
    await pa.click('[data-g-arch="cafe"]'); assert.equal(await pa.evaluate(() => document.querySelectorAll(".g-carte").length), 17); ok("filtre par activité (dont Lumière, Minuit, Enseigne, Drop, Éditorial et Appli)");
    await pa.click('[data-g-propose="c69-06"]'); await pa.waitForTimeout(500);
    assert.deepEqual(posts[0], { action: "modele", template_id: "c69-06", propose: false, conseille: false });
    assert.ok(await pa.evaluate(() => document.querySelector('[data-g-propose="c69-06"]').closest(".g-carte").classList.contains("off")));
    assert.ok(await pa.evaluate(() => document.querySelector('[data-g-conseille="c69-06"]').disabled)); ok("retirer un modèle de la galerie : envoyé, carte grisée, « conseillé » désactivé");
    await pa.click('[data-edit="gazier"]');
    assert.equal(await pa.inputValue("#template"), "Kess"); ok("un ancien identifiant libre (« Kess ») est conservé à la modification");
    await pa.selectOption("#template", "c69-07"); await pa.selectOption("#modelesAutorises", "activite");
    await pa.click('#storeForm button[type="submit"]'); await pa.waitForTimeout(600);
    const envoi = posts[posts.length - 1]; assert.deepEqual([envoi.template_id, envoi.modeles_autorises], ["c69-07", "activite"]); ok("modèle attribué et modèles proposés envoyés au serveur");
    await ctxA.close();

    /* 5. Vitrine : sans choix du commerçant, le modèle attribué s'applique. */
    async function vitrine(templateAttribue, infos) {
      const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
        if (!u.startsWith(CENTRAL)) return r.abort();
        if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: templateAttribue }, runtime_ready: true });
        if (u.includes("tenant-storefront-api")) return rep({ ok: true, produits: [{ id: "pa", nom: "Produit A", rayon: "cafes", prix: 5, stock: "disponible", contenu: { options: [] } }], categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages: { nom: "Demo", infos, modes_publics: { meetup: true } } });
        return rep({}); });
      await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(1800);
      const v = await p.evaluate(() => document.documentElement.getAttribute("data-template-id")); await ctx.close(); return v;
    }
    assert.equal(await vitrine("c69-41", {}), "c69-41"); ok("vitrine : le modèle attribué s'applique quand le commerçant n'en a pas choisi");
    assert.equal(await vitrine("c69-41", { template_id: "c69-02" }), "c69-02"); ok("vitrine : le choix du commerçant reste prioritaire");
    assert.equal(await vitrine("Kess", {}), "auto-cafe"); ok("vitrine : un identifiant libre inconnu ne change rien (présentation de l'activité)");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
