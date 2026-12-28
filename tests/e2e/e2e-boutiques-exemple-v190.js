"use strict";
/* Test NAVIGATEUR V190 : boutiques d'exemple (faux serveur).
   - page de présentation : bouton « Exemples », six activités, aperçu dans un cadre de téléphone, « Ouvrir en grand » ;
   - vitrine d'exemple : bandeau, visuels des produits, aucune commande envoyée au serveur ;
   - vitrine normale : ni bandeau ni blocage ;
   - inscription : le lien d'exemple suit l'activité choisie.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-boutiques-exemple-v190.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const PROD = { id: "cappuccino", nom: "Cappuccino", rayon: "boissons-chaudes", prix: 3.8, stock: "disponible",
  contenu: { description: "Espresso et lait.", media_gallery: [{ type: "image", url: "exemples/cafe/cappuccino.svg" }], options: [] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  try {
    /* 1. Page de présentation */
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await p.goto(U + "lancer.html"); await p.waitForTimeout(500);
    assert.equal(await p.isVisible("#ex-panneau"), false);
    await p.click("#exemples"); await p.waitForTimeout(200);
    assert.equal(await p.isVisible("#ex-panneau"), true); ok("le bouton « Exemples » ouvre le panneau");
    /* V287 : un sélecteur (au lieu de la grille) : les boutiques d'exemple + les modèles non montrés jusqu'ici. */
    const opts = await p.$$eval("#ex-select option", x => x.map(o => o.value));
    assert.equal(opts.length, 170, "options : " + opts.length);
    for (const s of ["exemple-streetwear", "exemple-cafe", "exemple-restaurant", "exemple-fleuriste", "exemple-beaute", "exemple-epicerie", "exemple-artisan", "exemple-tech", "exemple-maison", "exemple-sport"]) assert.ok(opts.includes(s), s);
    const ids = opts.filter(v => v.includes("|")).map(v => v.split("|")[1]).sort();
    assert.deepEqual(ids, Array.from({ length: 50 }, (_, i) => "c69-" + String(i + 1).padStart(2, "0")).concat(Array.from({ length: 110 }, (_, i) => "c69-" + (61 + i))).sort());
    assert.equal(await p.$$eval("#ex-select optgroup", x => x.length), 10); ok("sélecteur : 10 activités, chaque boutique d'exemple + les 160 autres modèles (c69-01 à 50, 61 à 170 : Néon, Lumière, Minuit, Enseigne, Drop, Magazine, Appli)");
    const cafe = await p.$$eval('#ex-select optgroup[label="Café"] option', x => x.map(o => o.textContent));
    assert.deepEqual(cafe.slice(0, 5), ["Café Lumière · Comptoir", "Café · Enseigne", "Café · Enseigne Noir", "Café · Drop", "Café · Drop Blanc"]); ok("les modèles modernes viennent juste après la boutique d'exemple");
    assert.equal(await p.getAttribute("#ex-apercu", "src"), "index.html?boutique=exemple-streetwear"); ok("l'aperçu montre d'abord le streetwear");
    await p.selectOption("#ex-select", "exemple-fleuriste");
    assert.equal(await p.getAttribute("#ex-apercu", "src"), "index.html?boutique=exemple-fleuriste");
    assert.equal(await p.getAttribute("#ex-ouvrir", "href"), "index.html?boutique=exemple-fleuriste"); ok("choisir le fleuriste change l'aperçu et le lien « Ouvrir en grand »");
    await p.selectOption("#ex-select", "exemple-cafe|c69-07");
    assert.equal(await p.getAttribute("#ex-apercu", "src"), "index.html?boutique=exemple-cafe&modele=c69-07");
    assert.match(await p.textContent("#ex-info"), /Minimal.*Café/); ok("un modèle non montré avant (Café · Minimal) s'affiche sur la boutique d'exemple du café");
    await p.click("#ex-suiv"); assert.equal(await p.inputValue("#ex-select"), "exemple-cafe|c69-08");
    await p.click("#ex-prec"); await p.click("#ex-prec"); assert.equal(await p.inputValue("#ex-select"), "exemple-cafe|c69-06"); ok("flèches ‹ › : modèle précédent / suivant");
    await p.selectOption("#ex-select", "exemple-mode|c69-61");
    assert.equal(await p.getAttribute("#ex-apercu", "src"), "index.html?boutique=exemple-streetwear&modele=c69-61"); ok("Mode · Néon s'affiche sur Avenue 69");
    await p.selectOption("#ex-select", "exemple-mode|c69-111");
    assert.equal(await p.getAttribute("#ex-apercu", "src"), "index.html?boutique=exemple-mode&modele=c69-111"); assert.match(await p.textContent("#ex-info"), /Drop.*Mode/); ok("Mode · Drop s'affiche sur la boutique d'exemple de la mode");
    await p.keyboard.press("Escape"); assert.equal(await p.isVisible("#ex-panneau"), false); ok("Échap ferme le panneau");
    await ctx.close();

    /* 2. Vitrine d'exemple et vitrine normale */
    async function vitrine(exemple, modele) {
      const c = await b.newContext({ viewport: { width: 430, height: 900 } }), v = await c.newPage(); v.on("pageerror", e => erreurs.push(e.message));
      const appels = [];
      await c.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
        if (!u.startsWith(CENTRAL)) return r.abort();
        if (u.includes("boutique-resolve")) return rep({ boutique: Object.assign({ slug: "exemple-cafe", nom: "Café Lumière", secteur: "cafe", template_id: "c69-06" }, exemple ? { exemple: true } : {}), runtime_ready: true });
        if (u.includes("tenant-storefront-api")) { const corps = JSON.parse(r.request().postData() || "{}"); appels.push(corps.action);
          if (corps.action === "catalogue") return rep({ ok: true, produits: [PROD], categories: [{ id: "boissons-chaudes", nom: "Boissons chaudes", emoji: " " }], reglages: { nom: "Café Lumière", modes_publics: { meetup: true } } });
          return rep({ ok: true }); }
        return rep({}); });
      await v.goto(U + "index.html?boutique=exemple-cafe" + (modele ? "&modele=" + modele : "")); await v.waitForTimeout(2000);
      const res = { tpl: await v.evaluate(() => document.documentElement.getAttribute("data-template-id")),
        bandeau: await v.evaluate(() => { const e = document.getElementById("stv-exemple"); return e ? e.innerText : ""; }),
        image: await v.evaluate(() => { const i = [...document.querySelectorAll("img")].find(x => /exemples\/cafe\/cappuccino\.svg/.test(x.getAttribute("src") || "")); return i ? i.naturalWidth > 0 : false; }),
        commande: await v.evaluate(() => window.Corner69API && window.Corner69API.commander ? "api" : "absente"),
      };
      res.refus = await v.evaluate(() => new Promise(fin => {
        const api = window.Corner69API; const f = api && (api.commander || api.passerCommande || api.creerCommande);
        if (!f) return fin("pas-de-fonction");
        try { Promise.resolve(f.call(api, { mode: "meetup", nom: "Test", telephone: "0600000000", articles: [{ id: "cappuccino", qte: 1 }] })).then(() => fin("envoyee"), e => fin(e.message)); } catch (e) { fin(e.message); }
      }));
      res.appels = appels.slice(); await c.close(); return res;
    }
    const ex = await vitrine(true);
    assert.match(ex.bandeau, /Boutique d’exemple/); assert.match(ex.bandeau, /Créer la mienne/); ok("vitrine d'exemple : bandeau « Boutique d'exemple · Créer la mienne »");
    assert.equal(ex.image, true); ok("vitrine d'exemple : le visuel du produit s'affiche (pas d'emoji)");
    if (ex.refus !== "pas-de-fonction") { assert.match(ex.refus, /Boutique d’exemple : rien n’est vendu/); assert.ok(!ex.appels.includes("create-order")); ok("vitrine d'exemple : une commande est refusée sans rien envoyer au serveur"); }
    assert.equal(ex.tpl, "c69-06"); ok("vitrine d'exemple : son propre modèle sans paramètre");
    const exm = await vitrine(true, "c69-66"); assert.equal(exm.tpl, "c69-66"); ok("vitrine d'exemple + modele=c69-66 : aperçu de ce modèle");
    const exk = await vitrine(true, "c69-171"); assert.equal(exk.tpl, "c69-06"); ok("modèle inconnu (c69-171) : ignoré");
    const norm = await vitrine(false, "c69-66"); assert.equal(norm.tpl, "c69-06"); ok("vraie boutique : le paramètre modele est ignoré (le choix du commerçant fait foi)");
    const nor = await vitrine(false);
    assert.equal(nor.bandeau, ""); ok("vitrine normale : pas de bandeau");
    if (nor.refus !== "pas-de-fonction") { assert.ok(nor.appels.includes("create-order"), "appels : " + nor.appels.join(",")); ok("vitrine normale : la commande part normalement"); }

    /* 3. Inscription */
    const ci = await b.newContext(), pi = await ci.newPage(); pi.on("pageerror", e => erreurs.push(e.message));
    await ci.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await pi.goto(U + "inscription.html"); await pi.waitForTimeout(500);
    if (await pi.$("#iExemple")) {
      await pi.selectOption("#iSecteur", "restaurant");
      assert.equal(await pi.getAttribute("#iExemple", "href"), "index.html?boutique=exemple-restaurant");
      await pi.selectOption("#iSecteur", "general");
      assert.equal(await pi.getAttribute("#iExemple", "href"), "lancer.html#accueil"); ok("inscription : le lien d'exemple suit l'activité choisie");
    }
    await ci.close();
    assert.deepEqual(erreurs.filter(m => !/Failed to fetch|NetworkError|net::/.test(m)), [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
