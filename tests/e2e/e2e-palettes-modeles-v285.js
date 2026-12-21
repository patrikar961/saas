"use strict";
/* Test NAVIGATEUR V285 : palettes des modèles Streetwear (c69-51) et Néon (c69-61 à 70).
   Vitrine : la palette choisie colore toute la page ; sans choix, couleurs d'origine identiques ; les autres modèles
   ne sont pas touchés ; « Ma couleur » teinte le fond ; la palette est retenue pour la visite suivante.
   Gestion : bloc « Couleurs du modèle » (seulement pour ces modèles), choix, couleur perso avec alerte, enregistrement. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const PRODUITS = [1, 2].map(i => ({ id: "p" + i, nom: "Produit " + i, rayon: "r", prix: 10 * i, stock: "disponible", contenu: { description: "D", options: [], media_gallery: [] } }));
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function vitrine(tpl, palette, capture, deuxVisites) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) { await new Promise(x => setTimeout(x, 500)); return rep({ boutique: { slug: "demo", nom: "Démo", secteur: "mode", template_id: tpl }, runtime_ready: true }); }
      if (u.includes("tenant-storefront-api")) { await new Promise(x => setTimeout(x, 300)); return rep({ ok: true, produits: PRODUITS, categories: [{ id: "r", nom: "Rayon" }], reglages: { nom: "Démo", theme: "nuit-cafe",
        infos: Object.assign({ secteur: "mode", template_id: tpl }, palette !== undefined ? { palette_modele: palette } : {}), modes_publics: { meetup: true } } }); }
      return rep({}); });
    const lire = () => p.evaluate(() => { const cs = getComputedStyle(document.documentElement), btn = document.querySelector("#grille .mini-plus, #grille .carte .mode-btn, .mode-btn--accent");
      return { accent: cs.getPropertyValue("--c-accent").trim(), fond: getComputedStyle(document.body).backgroundColor, attr: document.documentElement.getAttribute("data-palette-modele"),
        jeu: cs.getPropertyValue("--jeu-accent").trim(), neon: cs.getPropertyValue("--neon").trim(), btn: btn ? getComputedStyle(btn).backgroundColor : null }; });
    await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(2000);
    const r = await lire();
    if (capture) await p.screenshot({ path: capture });
    if (deuxVisites) { await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(250); r.debutVisite2 = await lire(); }
    await ctx.close(); return r;
  }
  try {
    /* Vitrine */
    const sw0 = await vitrine("c69-51"); assert.equal(sw0.fond, "rgb(10, 10, 15)"); assert.equal(sw0.accent, "#d4f24a"); assert.equal(sw0.attr, null);
    ok("Streetwear sans palette : couleurs d'origine identiques (fond #0a0a0f, accent vert acide)");
    const sw = await vitrine("c69-51", { id: "orange" }, process.env.CAPTURE_SW, true);
    assert.equal(sw.fond, "rgb(13, 10, 8)"); assert.equal(sw.accent, "#ff7a1a"); assert.equal(sw.jeu, "#ff7a1a"); assert.equal(sw.attr, "orange");
    ok("Streetwear + « Orange » : fond, accent du modèle et variables de la vitrine suivent");
    assert.equal(sw.debutVisite2.accent, "#ff7a1a"); assert.equal(sw.debutVisite2.fond, "rgb(13, 10, 8)"); ok("visite suivante : la palette est là dès le début (pas de vert puis orange)");
    const ne0 = await vitrine("c69-61"); assert.equal(ne0.fond, "rgb(5, 6, 5)"); assert.equal(ne0.neon, "#dcff4f"); ok("Néon sans palette : couleurs d'origine identiques");
    const ne = await vitrine("c69-61", { id: "bleu" }, process.env.CAPTURE_NEON); assert.equal(ne.neon, "#3d8bff"); assert.equal(ne.accent, "#3d8bff"); assert.equal(ne.fond, "rgb(7, 10, 18)");
    ok("Néon + « Bleu électrique » : néon, accent et fond suivent");
    const pe = await vitrine("c69-51", { id: "perso", accent: "#00d084" }); assert.equal(pe.accent, "#00d084"); assert.notEqual(pe.fond, "rgb(10, 10, 15)"); assert.equal(pe.attr, "perso");
    ok("« Ma couleur » : accent du commerçant, fond légèrement teinté");
    const autre0 = await vitrine("c69-06"), autre = await vitrine("c69-06", { id: "rouge" });
    assert.deepEqual([autre.fond, autre.accent, autre.attr], [autre0.fond, autre0.accent, null]); ok("autre modèle (c69-06) : la palette n'a aucun effet");
    const ko = await vitrine("c69-51", { id: "<script>" }); assert.equal(ko.accent, "#d4f24a"); assert.equal(ko.attr, null);
    const ko2 = await vitrine("c69-51", { id: "perso", accent: "red;x" }); assert.equal(ko2.accent, "#d4f24a"); ok("valeur inconnue ou couleur invalide : ignorée");

    /* Gestion */
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    let stocke = { modes: { meetup: true }, infos: { secteur: "mode", template_id: "c69-51" } }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async q => { const u = q.request().url(), rep = o => q.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Démo", secteur: "mode", template_id: "c69-51" }, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(q.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({}); });
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    const pals = await p.$$eval("[data-c46-pal]", x => x.map(e => [e.getAttribute("data-c46-pal"), e.getAttribute("aria-pressed")]));
    assert.equal(pals.length, 10); assert.deepEqual(pals[0], ["", "true"]); assert.match(await p.textContent("#c46-pal-bloc .c46-pal-titre"), /Couleurs du modèle Streetwear/);
    ok("gestion : « Couleurs du modèle Streetwear », 10 choix (d'origine + 8 palettes + Ma couleur), d'origine sélectionné");
    await p.click('[data-c46-pal="orange"]'); assert.equal(await p.inputValue("#c46-r-pal"), "orange"); assert.equal(await p.isHidden("#c46-pal-perso"), true);
    await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700);
    assert.deepEqual(envois[envois.length - 1].infos.palette_modele, { id: "orange" }); assert.equal(envois[envois.length - 1].infos.template_id, "c69-51"); ok("gestion : « Orange » enregistré, modèle inchangé");
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    await p.click('[data-c46-pal="perso"]'); assert.equal(await p.isVisible("#c46-r-pal-accent"), true);
    await p.evaluate(() => { const c = document.getElementById("c46-r-pal-accent"); c.value = "#1a1a2e"; c.dispatchEvent(new Event("input", { bubbles: true })); });
    assert.match(await p.textContent("#c46-pal-alerte"), /trop sombre/);
    await p.evaluate(() => { const c = document.getElementById("c46-r-pal-accent"); c.value = "#00d084"; c.dispatchEvent(new Event("input", { bubbles: true })); });
    assert.doesNotMatch(await p.textContent("#c46-pal-alerte"), /trop sombre/);
    assert.match(await p.$eval('[data-c46-pal="perso"] .c46-pal-mock__btn', e => e.getAttribute("style")), /#00d084/);
    ok("« Ma couleur » : sélecteur, aperçu mis à jour, alerte si la couleur se voit mal sur fond noir");
    await p.locator("#c46-pal-bloc").screenshot({ path: process.env.CAPTURE_GESTION || require("node:os").tmpdir() + "/pal-gestion.png" });
    await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700);
    assert.deepEqual(envois[envois.length - 1].infos.palette_modele, { id: "perso", accent: "#00d084" }); ok("gestion : « Ma couleur » enregistrée");
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    await p.evaluate(() => { const c = document.getElementById("c46-r-tpl"); c.value = "c69-06"; c.dispatchEvent(new Event("change", { bubbles: true })); });
    assert.equal(await p.$("[data-c46-pal]"), null); ok("autre modèle choisi : le bloc disparaît");
    await p.evaluate(() => { const c = document.getElementById("c46-r-tpl"); c.value = "c69-63"; c.dispatchEvent(new Event("change", { bubbles: true })); });
    assert.match(await p.textContent("#c46-pal-bloc .c46-pal-titre"), /Néon/); assert.equal(await p.getAttribute('[data-c46-pal="perso"]', "aria-pressed"), "true");
    ok("modèle Néon choisi : le bloc revient avec le choix en cours");
    await ctx.close();
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
