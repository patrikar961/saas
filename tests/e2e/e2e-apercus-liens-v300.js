"use strict";
/* Test NAVIGATEUR V300 : lien de boutique shoptavitrine.com/b/<boutique>/ — la page d'aperçu (générée) ouvre la vitrine,
   un lien pas encore généré aussi (404.html) ; gestion : lien à partager, aperçu, texte et photo enregistrés. */
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), { execFileSync } = require("child_process");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const D = path.resolve(__dirname, "..", "..", "docs"), DON = path.join(__dirname, "donnees");
/* pages d'aperçu générées dans un dossier temporaire (le dépôt n'est pas touché) */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "ap300-")), SRC = path.join(TMP, "l.json");
fs.writeFileSync(SRC, JSON.stringify({ boutiques: [{ slug: "l-accessible-69", nom: "L’accessible 69", description: "Sneakers", image: "" }] }));
execFileSync("python3", [path.join(__dirname, "..", "..", "outils-site", "generer-apercus.py"), "--source", SRC, "--docs", TMP]);
const T = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html";
  let f = u.startsWith("/b/") ? path.join(TMP, u) : path.join(D, u.replace(/^\/+/, ""));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { "Content-Type": T[".html"] }); return fs.createReadStream(path.join(D, "404.html")).pipe(r); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
const CAT = JSON.parse(fs.readFileSync(path.join(DON, "catalogue-streetwear-v283.json"), "utf8"));
(async () => {
  await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const errs = [];
  async function ouvrir(chemin) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    const vus = [];
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(), rep = o => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) { vus.push(new URL(u).searchParams.get("slug")); return rep({ boutique: { slug: "l-accessible-69", nom: "L’accessible 69", secteur: "mode", template_id: "c69-51" }, runtime_ready: true }); }
      if (u.includes("tenant-storefront-api")) return rep(CAT);
      return r.abort(); });
    await p.goto(U + chemin); await p.waitForTimeout(2000);
    return { p, ctx, vus };
  }
  try {
    let v = await ouvrir("b/l-accessible-69/");
    assert.match(v.p.url(), /\/index\.html\?boutique=l-accessible-69$/); assert.ok(v.vus.includes("l-accessible-69"));
    assert.ok(await v.p.$("#grille .carte")); ok("lien /b/l-accessible-69/ : la vitrine de la boutique s'ouvre aussitôt");
    await v.ctx.close();
    v = await ouvrir("b/l-accessible-69/?ref=insta#avis");
    assert.match(v.p.url(), /index\.html\?boutique=l-accessible-69&ref=insta#avis$/); ok("paramètres et ancre du lien conservés"); await v.ctx.close();
    v = await ouvrir("b/boutique-toute-neuve/");
    assert.match(v.p.url(), /\/index\.html\?boutique=boutique-toute-neuve$/); ok("boutique toute neuve (aperçu pas encore prêt) : le lien ouvre quand même la boutique"); await v.ctx.close();
    const ctx = await b.newContext(), p = await ctx.newPage(); await p.goto(U + "nimporte-quoi"); 
    assert.match(await p.textContent("h1"), /Page introuvable/); ok("autre adresse inconnue : « Page introuvable » simple"); await ctx.close();

    /* Gestion (démo locale) */
    const g = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); g.on("pageerror", x => errs.push(x.message));
    await g.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await g.goto(U + "gestion.html?mode=local&boutique=ap300"); await g.waitForSelector("#c46-password, .c46-barre", { state: "attached" });
    if (await g.$("#c46-password")) { await g.fill("#c46-password", "shoptavitrine"); await g.click("#c46-login button[type=submit]"); }
    await g.waitForSelector(".c46-barre", { state: "attached" }); await g.waitForTimeout(500);
    await g.evaluate(() => { const x = [...document.querySelectorAll("[data-tab]")].find(y => y.getAttribute("data-tab") === "settings"); x && x.click(); }); await g.waitForTimeout(500);
    await g.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const t = (await g.textContent(".c46-apercu-lien")).replace(/\s+/g, " ");
    assert.match(t, /Lien de votre boutique/); assert.match(t, /WhatsApp/); assert.doesNotMatch(t, /supabase|open graph|og:/i);
    assert.ok(await g.$('.c46-apercu-lien [data-c46="partager-lien"]')); assert.ok(await g.$(".c46-apercu-carte"));
    ok("gestion : « Lien de votre boutique » avec bouton Partager et aperçu, en mots simples");
    await g.fill("#c46-r-apercu-texte", "Sneakers et ensembles, livrés en 24 h");
    assert.equal((await g.textContent("[data-apercu-txt]")).trim(), "Sneakers et ensembles, livrés en 24 h"); ok("l'aperçu suit le texte tapé");
    assert.deepEqual(await g.$$eval("#c46-r-apercu-image option", x => x.map(o => o.value)), ["banniere", "logo", "produit"]);
    await g.selectOption("#c46-r-apercu-image", "produit");
    await g.click('[data-c46="save-settings"]'); await g.waitForTimeout(800);
    const inf = (await g.evaluate(() => JSON.parse(localStorage.getItem("corner69.reglages.demo") || "{}"))).infos || {};
    assert.equal(inf.apercu_texte, "Sneakers et ensembles, livrés en 24 h"); assert.equal(inf.apercu_image, "produit"); ok("texte et photo du lien enregistrés");
    assert.deepEqual(errs, [], errs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); srv.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
