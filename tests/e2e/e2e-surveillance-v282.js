"use strict";
/* Test NAVIGATEUR V282 : bloc « 🩺 État du site » dans l'administration (état, panne, journal 24 h, « Vérifier maintenant »). */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium, devices; try { ({ chromium, devices } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  const NOMS = { site: "Site (page d'accueil)", vitrine: "Vitrines (catalogue)", commandes: "Gestion des commandes" };
  const R = (ko) => ({ site: { ok: true, ms: 120, detail: "page affichée" }, vitrine: ko ? { ok: false, ms: 80, detail: "réponse 500" } : { ok: true, ms: 210, detail: "réponse 200" }, commandes: { ok: true, ms: 90, detail: "réponse 401" } });
  const il = (min) => new Date(Date.now() - min * 60000).toISOString();
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    const appels = []; let panne = true;
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("/auth/v1/token")) return rep({ access_token: "jeton-admin", user: { id: "u", email: "x@y.fr" } });
      if (u.includes("admin-boutiques")) return rep({ boutiques: [] });
      if (u.includes("admin-abonnements")) return rep({ abonnements: [] });
      if (u.includes("/functions/v1/surveillance")) { const c = JSON.parse(r.request().postData() || "{}"); appels.push({ c, auth: r.request().headers()["authorization"] });
        if (c.action === "etat") return rep({ ok: true, noms: NOMS, pannes: panne ? ["vitrine"] : [], journal: panne
          ? [{ verif_le: il(3), ok: false, resultats: R(true) }, { verif_le: il(18), ok: false, resultats: R(true) }, { verif_le: il(33), ok: true, resultats: R(false) }]
          : [{ verif_le: il(0), ok: true, resultats: R(false) }] });
        panne = false; return rep({ ok: true, tout_ok: true, resultats: R(false), pannes: [] }); }
      return rep({}); });
    await p.goto(U + "admin.html");
    assert.equal(await p.$$eval("#surveillance", l => l.length), 0); ok("avant connexion : pas de bloc « État du site »");
    await p.fill("#email", "x@y.fr"); await p.fill("#password", "motdepasse1"); await p.click("#loginForm button");
    await p.waitForSelector("#surveillance .surv-liste", { timeout: 6000 });
    assert.equal(appels[0].c.action, "etat"); assert.equal(appels[0].auth, "Bearer jeton-admin"); ok("après connexion : l'état est demandé avec la session de l'administrateur");
    assert.match(await p.textContent(".surv-resume"), /⚠️ 1 service en difficulté · vérifié il y a 3 min/);
    const lignes = await p.$$eval(".surv-liste li", l => l.map(x => x.className + "|" + x.innerText.replace(/\s+/g, " ").trim()));
    assert.deepEqual(lignes, ["ok|✅ Site (page d'accueil) 120 ms", "ko|❌ Vitrines (catalogue) réponse 500", "ok|✅ Gestion des commandes 90 ms"]);
    assert.match(await p.textContent(".surv-hist"), /3 vérifications, 2 avec un problème/); ok("panne : service en rouge avec la raison, résumé des dernières 24 h");
    if (process.env.SHOT) { await p.$eval("#surveillance", e => e.scrollIntoView({ block: "start" })); await p.screenshot({ path: process.env.SHOT }); }
    await p.click("#survVerifier"); await p.waitForTimeout(900);
    assert.ok(appels.some(a => a.c.action === "verifier")); assert.match(await p.textContent(".surv-resume"), /✅ Tout fonctionne/); ok("« Vérifier maintenant » : nouvelle vérification, « ✅ Tout fonctionne »");
    const ordre = await p.evaluate(() => { const a = document.getElementById("alertesAdmin"), s = document.getElementById("surveillance"); return !!(a.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING); });
    assert.equal(ordre, true); ok("placé juste sous « Être prévenu des inscriptions »");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
