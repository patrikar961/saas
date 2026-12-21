"use strict";
/* Test NAVIGATEUR V279 : modèle Néon (c69-61 à c69-70).
   - Proposé pour chaque activité, style propre (fond noir, vert acide, police Anton), gros boutons de contact,
     bloc « Nous contacter » incliné, **mots** surlignés dans l'accroche, aucun débordement sur téléphone.
   - Les autres modèles (Streetwear c69-51, classique c69-06) ne sont pas touchés : ni attribut Néon, ni blocs ajoutés. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const PRODUITS = [1, 2].map(i => ({ id: "p" + i, nom: "Produit " + i, rayon: "r", prix: 10 * i, stock: "disponible", contenu: { description: "D", options: [], media_gallery: [{ type: "image", url: "exemples/streetwear/on-1.jpg" }] } }));
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function vitrine(tpl, secteur, contact) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Démo", secteur, template_id: tpl }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep({ ok: true, produits: PRODUITS, categories: [{ id: "r", nom: "Rayon" }], reglages: { nom: "Démo", theme: "marine",
        accroche: "Une sélection venue de **différents horizons**, choisie avec soin.", contact,
        catalogue_medias: [{ type: "image", url: "exemples/streetwear/on-1.jpg" }],
        infos: { secteur, template_id: tpl, bandeau_actif: true, hero_titre: "Nous sommes de", hero_accent: "retour !" }, modes_publics: { meetup: true } } });
      return rep({}); });
    await p.goto(U + "index.html?boutique=demo"); await p.waitForTimeout(1800);
    const r = await p.evaluate(() => ({
      style: document.documentElement.getAttribute("data-template-style"),
      fond: getComputedStyle(document.body).backgroundColor,
      police: getComputedStyle(document.querySelector(".heros h1")).fontFamily,
      tuiles: [...document.querySelectorAll("#neonContacts .neon-tuile")].map(a => [a.textContent.trim(), a.getAttribute("href")]),
      cta: document.querySelector("#neonCta .neon-cta__bloc") && document.querySelector("#neonCta .neon-cta__bloc").innerText,
      lien2: document.querySelector("#neonCta .neon-cta__lien") && document.querySelector("#neonCta .neon-cta__lien").innerText,
      mark: document.querySelector("#herosTexte mark") && document.querySelector("#herosTexte mark").textContent,
      texte: document.getElementById("herosTexte").textContent,
      ordre: (() => { const t = document.getElementById("neonContacts"), a = document.getElementById("accueil"); return t ? !!(t.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) : null; })(),
      largeur: document.documentElement.scrollWidth, cartes: document.querySelectorAll("#grille .carte").length,
    }));
    await ctx.close(); return r;
  }
  const CONTACTS = [{ cle: "telegram", valeur: "northclub", actif: true }, { cle: "whatsapp", valeur: "33612345678", actif: true }, { cle: "instagram", valeur: "x", actif: false }];
  try {
    const r = await vitrine("c69-61", "mode", CONTACTS);
    assert.equal(r.style, "neon"); assert.equal(r.fond, "rgb(5, 6, 5)"); assert.match(r.police, /STV Anton/); assert.equal(r.cartes, 2);
    ok("c69-61 : style Néon (fond noir, police Anton), catalogue affiché");
    assert.deepEqual(r.tuiles.map(x => x[0]), ["Telegram", "WhatsApp"]); assert.match(r.tuiles[0][1], /t\.me\/northclub/); assert.equal(r.ordre, true);
    ok("deux gros boutons de contact (seulement les canaux allumés), sous la photo et avant le titre");
    assert.match(r.cta, /Nous contacter sur Telegram/i); assert.match(r.cta, /@northclub/i); assert.match(r.lien2, /Nous contacter sur WhatsApp/i);
    ok("bloc « Nous contacter sur Telegram @… » et lien WhatsApp");
    assert.equal(r.mark, "différents horizons"); assert.doesNotMatch(r.texte, /\*\*/); ok("**mots** de l'accroche surlignés, sans astérisques visibles");
    assert.equal(r.largeur, 390); ok("aucun débordement horizontal sur téléphone (photo pleine largeur)");
    const vide = await vitrine("c69-64", "restaurant", []);
    assert.equal(vide.style, "neon"); assert.equal(vide.tuiles.length, 0); assert.equal(vide.cta, null); ok("Néon proposé pour une autre activité (c69-64) ; sans contact, aucun bloc vide");
    const sw = await vitrine("c69-51", "mode", CONTACTS);
    assert.equal(sw.style, null); assert.equal(sw.tuiles.length, 0); assert.equal(sw.cta, null); assert.equal(sw.fond, "rgb(10, 10, 15)");
    assert.equal(sw.mark, null); assert.match(sw.texte, /\*\*différents horizons\*\*/); ok("Streetwear (c69-51) inchangé : pas de blocs Néon, accroche telle quelle");
    const cl = await vitrine("c69-06", "cafe", CONTACTS);
    assert.equal(cl.style, null); assert.equal(cl.tuiles.length, 0); assert.doesNotMatch(cl.police, /STV /); ok("modèle classique (c69-06) inchangé");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
