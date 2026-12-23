"use strict";
/* Test NAVIGATEUR V301 : « logo en arrière-plan » et « couleurs du logo » marchent aussi sur Streetwear (c69-51),
   Néon (c69-61) et Signature (c69-55), comme sur les autres modèles ; sans ces options, les couleurs du modèle restent. */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
const T = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(D, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
const LOGO = "https://wsvhjliujvgsarjcnuzt.supabase.co/storage/v1/object/public/corner69-tenant-media/3a5eb885-2c08-460d-9a81-92fc55d4a59f/catalog/logo.png";
const hexLum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000; };
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function vitrine(tpl, infos) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    const cat = JSON.parse(JSON.stringify(CAT)); Object.assign(cat.reglages.infos, { template_id: tpl, logo_fond: false, theme_logo: false, banniere_logo: false }, infos); cat.reglages.theme = "nuit-cafe";
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.startsWith(LOGO)) return r.fulfill({ status: 200, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: fs.readFileSync(path.join(DON, "logo-rouge-bleu.png")) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "t", nom: "Test", secteur: "mode", template_id: tpl, theme: "nuit-cafe", logo: { url: LOGO }, prechargeur: { actif: true, image: { url: LOGO } } }, runtime_ready: true });
      if (u.includes("tenant-storefront-api")) return rep(cat);
      return r.abort(); });
    await p.goto(U + "index.html?boutique=t"); await p.waitForTimeout(2500);
    const e = await p.evaluate(() => { const R = document.documentElement, cs = getComputedStyle(R), f = document.getElementById("stv-logo-fond");
      return { fondAttr: R.getAttribute("data-logo-fond"), calque: !!f && /url\(/.test(getComputedStyle(f).backgroundImage) && getComputedStyle(f).display !== "none",
        body: getComputedStyle(document.body).backgroundColor, accent: cs.getPropertyValue("--c-accent").trim(), pm: cs.getPropertyValue("--c-pm-accent").trim(),
        fond: cs.getPropertyValue("--c-fond").trim(), em: getComputedStyle(document.querySelector("#herosTitre em, .heros h1 em") || R).color, inline: R.getAttribute("style") || "" }; });
    await ctx.close(); return e;
  }
  try {
    const ref = await vitrine("c69-06", { theme_logo: true });
    assert.ok(/^#[0-9a-f]{6}$/i.test(ref.accent) && ref.accent.toLowerCase() !== "#e8a33d", "accent " + ref.accent); const ACC = ref.accent;
    ok("référence (modèle classique) : couleur tirée du logo " + ACC);
    for (const [tpl, nom, origine] of [["c69-51", "Streetwear", "#d4f24a"], ["c69-61", "Néon", "#dcff4f"], ["c69-55", "Signature", ""]]) {
      const sans = await vitrine(tpl, {});
      if (origine) assert.equal(sans.accent.toLowerCase(), origine, nom + " sans option");
      assert.equal(sans.fondAttr, null); assert.ok(!/--c-pm-accent/.test(sans.inline), sans.inline);
      ok(nom + " sans les options : couleurs du modèle inchangées" + (origine ? " (" + origine + ")" : ""));
      const avec = await vitrine(tpl, { logo_fond: true, theme_logo: true });
      assert.equal(avec.fondAttr, "1"); assert.ok(avec.calque); assert.equal(avec.body, "rgba(0, 0, 0, 0)", "fond opaque " + avec.body);
      ok(nom + " : le logo est bien visible en arrière-plan");
      assert.equal(avec.accent.toLowerCase(), ACC.toLowerCase()); assert.equal(avec.pm.toLowerCase(), ACC.toLowerCase());
      assert.ok(hexLum(avec.fond) < 60, "fond " + avec.fond);
      ok(nom + " : le site prend les couleurs du logo (" + avec.accent + "), en restant sombre");
    }
    const pal = await vitrine("c69-51", { theme_logo: true, palette_modele: { id: "orange" } });
    assert.equal(pal.accent.toLowerCase(), ACC.toLowerCase()); assert.equal(pal.pm.toLowerCase(), ACC.toLowerCase());
    ok("Streetwear avec une palette « Orange » ET « couleurs du logo » : le logo gagne, comme demandé");
    const pal2 = await vitrine("c69-51", { palette_modele: { id: "orange" } });
    assert.equal(pal2.pm, "#ff7a1a"); ok("palette « Orange » seule : toujours appliquée");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
