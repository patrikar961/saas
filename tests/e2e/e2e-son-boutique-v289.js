"use strict";
/* Test NAVIGATEUR V289 : son de la boutique.
   1. Gestion (démo locale) : rubrique « Son de la boutique » dans Ma boutique, dépôt d'un son, réglages, enregistrement.
   2. Vitrine (faux serveur), navigateur réglé comme un téléphone (le son attend un geste) :
      son d'arrivée au premier toucher, volume, boucle, bouton pour couper (retenu), onglet quitté = silence,
      déclencheurs panier / fiche, durée limitée, aucun son si le commerçant ne l'a pas activé. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"); const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
/* Un vrai petit son : 4 s de note à 440 Hz, WAV 8 kHz mono. */
function wav(secondes) {
  const n = 8000 * secondes, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / 8000) * 8000), 44 + i * 2);
  return b;
}
const SON = wav(4), URL_SON = "data:audio/wav;base64," + SON.toString("base64");
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, "donnees", "catalogue-streetwear-v283.json"), "utf8"));
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] }); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  try {
    /* ---------- 1. Gestion ---------- */
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", e => errs.push(e.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=son289"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    const groupe = await g.evaluate(() => { const h = [...document.querySelectorAll("details.c46-groupe")].find(d => d.querySelector("#c46-r-son-actif")); return h && h.dataset.groupe; });
    assert.equal(groupe, "boutique"); ok("gestion : rubrique « Son de la boutique » dans « Ma boutique »");
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.equal(await g.textContent("#c46-son-nom"), "Aucun son déposé"); assert.equal(await g.isHidden('[data-c46="son-ecouter"]'), true);
    await g.setInputFiles("#c46-son-file", { name: "Mon jingle.wav", mimeType: "audio/wav", buffer: SON }); await g.waitForTimeout(500);
    assert.equal(await g.textContent("#c46-son-nom"), "Mon jingle.wav"); assert.equal(await g.textContent("label[for=c46-son-file]"), "🎵 Remplacer mon son"); assert.equal(await g.isChecked("#c46-r-son-actif"), true); assert.equal(await g.isVisible('[data-c46="son-ecouter"]'), true);
    ok("dépôt d'un son : nom affiché, son activé, boutons Écouter et Retirer");
    await g.setInputFiles("#c46-son-file", { name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x") }); await g.waitForTimeout(300);
    assert.match(await g.evaluate(() => document.body.innerText), /Format non reconnu/); assert.equal(await g.textContent("#c46-son-nom"), "Mon jingle.wav"); ok("une image à la place d'un son est refusée avec un message clair");
    await g.check("#c46-r-son-d-panier"); await g.check("#c46-r-son-boucle"); await g.selectOption("#c46-r-son-duree", "10");
    await g.evaluate(() => { const v = document.getElementById("c46-r-son-volume"); v.value = "40"; v.dispatchEvent(new Event("input", { bubbles: true })); });
    await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(800);
    const reg = await g.evaluate(() => JSON.parse(localStorage.getItem("corner69.reglages.demo") || "{}"));
    const son = (reg.infos || {}).son || {};
    assert.equal(son.actif, true); assert.deepEqual(son.declencheurs, ["arrivee", "panier"]); assert.equal(son.volume, 40); assert.equal(son.duree, 10);
    assert.equal(son.boucle, true); assert.equal(son.une_fois, true); assert.equal(son.fondu, true); assert.equal(son.nom, "Mon jingle.wav"); assert.match(son.url, /^blob:/);
    ok("enregistrement : actif, arrivée + panier, volume 40 %, 10 s, boucle, une fois par visite, fondu");
    await g.uncheck("#c46-r-son-d-arrivee"); await g.uncheck("#c46-r-son-d-panier"); await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(500);
    assert.match(await g.evaluate(() => document.body.innerText), /Choisissez au moins un moment/); ok("aucun déclenchement coché : enregistrement refusé avec un message");
    await g.check("#c46-r-son-d-arrivee"); await g.click('[data-c46="son-retirer"]'); await g.waitForTimeout(200);
    assert.equal(await g.textContent("#c46-son-nom"), "Aucun son déposé"); assert.equal(await g.isChecked("#c46-r-son-actif"), false); ok("« Retirer le son » vide le son et le désactive");

    /* ---------- 2. Vitrine ---------- */
    async function vitrine(son, avant) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
      const cat = JSON.parse(JSON.stringify(CAT)); cat.reglages.infos = Object.assign({}, cat.reglages.infos, { son });
      await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
        if (!u.startsWith(CENTRAL)) return r.abort();
        if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "boutique-test-69", nom: "Boutique Test 69", secteur: "mode", template_id: "c69-51" }, runtime_ready: true });
        if (u.includes("tenant-storefront-api")) return rep(cat);
        return rep({}); });
      if (avant) await p.addInitScript(avant);
      await p.goto(U + "index.html?boutique=boutique-test-69"); await p.waitForTimeout(2200);
      return { p, ctx, etat: () => p.evaluate(() => window.STVSonBoutique.etat()) };
    }
    let v = await vitrine({ actif: true, url: URL_SON, nom: "j", volume: 40, duree: 0, boucle: true, une_fois: false, fondu: true, declencheurs: ["arrivee", "panier"] });
    let e = await v.etat(); assert.equal(e.actif, true); assert.equal(e.joue, false); assert.equal(e.attenteGeste, true); ok("vitrine : pas de son avant le premier geste (comme sur un téléphone)");
    assert.equal(await v.p.isVisible("#stvSonBouton"), true); assert.equal(await v.p.getAttribute("#stvSonBouton", "aria-label"), "Couper le son de la boutique"); ok("bouton 🔊 « Couper le son de la boutique » visible");
    await v.p.mouse.click(200, 400); await v.p.waitForTimeout(500);
    e = await v.etat(); assert.equal(e.joue, true); assert.equal(Math.round(e.volume * 100), 40); assert.equal(e.boucle, true); ok("premier toucher : la musique d'ambiance démarre, volume 40 %, en boucle");
    await v.p.evaluate(() => window.STVSonBoutique.declencher("panier")); await v.p.waitForTimeout(200);
    assert.equal((await v.etat()).joue, true); ok("ajout au panier pendant l'ambiance : la musique continue (pas de coupure)");
    await v.p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); }); await v.p.waitForTimeout(200);
    assert.equal((await v.etat()).joue, false);
    await v.p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); }); await v.p.waitForTimeout(300);
    assert.equal((await v.etat()).joue, true); ok("onglet quitté : silence ; retour : l'ambiance reprend");
    await v.p.click("#stvSonBouton"); await v.p.waitForTimeout(200);
    e = await v.etat(); assert.equal(e.joue, false); assert.equal(e.coupe, true); assert.equal(await v.p.textContent("#stvSonBouton"), "🔇"); ok("bouton : le client coupe le son (🔇)");
    await v.p.reload(); await v.p.waitForTimeout(2200); await v.p.mouse.click(200, 400); await v.p.waitForTimeout(400);
    assert.equal((await v.etat()).joue, false); ok("son coupé : choix retenu à la visite suivante");
    await v.p.click("#stvSonBouton"); await v.p.waitForTimeout(400); assert.equal((await v.etat()).joue, true); ok("re-toucher le bouton remet la musique");
    await v.ctx.close();

    v = await vitrine({ actif: true, url: URL_SON, volume: 70, duree: 1, declencheurs: ["panier", "fiche"], fondu: false });
    await v.p.mouse.click(5, 300); await v.p.waitForTimeout(300); assert.equal((await v.etat()).joue, false); ok("sans « arrivée » coché : rien ne joue en arrivant");
    await v.p.evaluate(() => window.STVSonBoutique.declencher("panier")); await v.p.waitForTimeout(250);
    e = await v.etat(); assert.equal(e.joue, true); assert.equal(Math.round(e.volume * 100), 70); assert.equal(e.boucle, false); ok("ajout au panier : le son joue (70 %)");
    await v.p.waitForTimeout(1400); assert.equal((await v.etat()).joue, false); ok("durée réglée à 1 s : le son s'arrête");
    await v.p.evaluate(() => window.STVSonBoutique.declencher("commande")); await v.p.waitForTimeout(200); assert.equal((await v.etat()).joue, false); ok("moment non coché (commande) : pas de son");
    await v.p.click("#grille .carte .carte__media, #grille .carte a, #grille .carte"); await v.p.waitForTimeout(600);
    const vue = await v.p.evaluate(() => document.querySelector(".vue.actif").dataset.vue);
    if (vue === "fiche") { assert.equal((await v.etat()).joue, true); ok("ouverture d'une fiche produit : le son joue"); }
    await v.ctx.close();

    v = await vitrine({ actif: false, url: URL_SON, declencheurs: ["arrivee"] });
    assert.equal((await v.etat()).actif, false); assert.equal(await v.p.$("#stvSonBouton"), null); ok("son désactivé par le commerçant : aucun son, aucun bouton");
    await v.ctx.close();
    v = await vitrine({ actif: true, url: "javascript:alert(1)", declencheurs: ["arrivee"] });
    assert.equal((await v.etat()).actif, false); ok("adresse de son invalide : ignorée");
    await v.ctx.close();
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
