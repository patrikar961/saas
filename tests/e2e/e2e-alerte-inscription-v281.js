"use strict";
/* Test NAVIGATEUR V281 : bloc « Être prévenu des inscriptions » dans l'administration (activer, essai, iPhone sans installation). */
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
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
    const appels = [];
    await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("/auth/v1/token")) return rep({ access_token: "jeton-admin", user: { id: "u", email: "x@y.fr" } });
      if (u.includes("admin-boutiques")) return rep({ boutiques: [] });
      if (u.includes("admin-abonnements")) return rep({ abonnements: [] });
      if (u.includes("push-api")) { appels.push({ corps: JSON.parse(r.request().postData() || "{}"), auth: r.request().headers()["authorization"] }); return rep({ ok: true, envoyes: 1 }); }
      return rep({}); });
    await p.goto(U + "admin.html");
    assert.equal(await p.$$eval("#alertesAdmin", l => l.length), 0); ok("avant connexion : pas de bloc d'alertes");
    assert.equal(await p.getAttribute('meta[name="apple-mobile-web-app-capable"]', "content"), "yes"); ok("la page d'administration s'ajoute à l'écran d'accueil de l'iPhone (condition des notifications sur iPhone)");
    await p.fill("#email", "x@y.fr"); await p.fill("#password", "motdepasse1"); await p.click("#loginForm button"); await p.waitForSelector("#alertesAdmin", { timeout: 6000 });
    assert.match(await p.textContent("#alertesAdmin h2"), /Être prévenu des inscriptions/); ok("après connexion : bloc « 🔔 Être prévenu des inscriptions »");
    assert.equal(await p.evaluate(() => typeof (window.STVPush && window.STVPush.activerAdmin)), "function");
    /* Le navigateur de test ne peut pas créer de vrai abonnement : on remplace seulement l'abonnement du téléphone, l'appel au serveur reste le vrai. */
    await p.evaluate(() => { const P = window.STVPush; P.etat = () => Promise.resolve("inactif");
      P.activerAdmin = (j) => fetch(window.CORNER69_TENANT_CONFIG.centralUrl + "/functions/v1/push-api", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + j }, body: JSON.stringify({ action: "abonner-admin", abonnement: { endpoint: "https://x" } }) }).then(r => r.json()); });
    await p.click("#alertesActiver"); await p.waitForTimeout(400);
    assert.equal(appels[0].corps.action, "abonner-admin"); assert.equal(appels[0].auth, "Bearer jeton-admin"); assert.match(await p.textContent("#alertesMsg"), /C’est activé/);
    ok("« Activer » : abonnement envoyé avec la session de l'administrateur, confirmation affichée");
    await p.evaluate(() => { window.STVPush.etat = () => Promise.resolve("actif"); }); await p.click("#alertesActiver"); await p.waitForTimeout(300);
    assert.equal(await p.isVisible("#alertesTester"), true); await p.click("#alertesTester"); await p.waitForTimeout(400);
    assert.equal(appels[appels.length - 1].corps.action, "tester-admin"); assert.match(await p.textContent("#alertesMsg"), /Essai envoyé/); ok("« Envoyer un essai » une fois activé");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    await p.evaluate(() => { window.STVPush.etat = () => Promise.resolve("ios-installer"); }); await p.click("#alertesTester"); await p.waitForTimeout(100);
    await p.evaluate(() => { document.getElementById("alertesAdmin").remove(); document.getElementById("app").hidden = true; document.getElementById("app").hidden = false; }); await p.waitForTimeout(200);
    assert.match(await p.textContent("#alertesEtat"), /ajoutez d'abord cette page à l'écran d'accueil/); assert.equal(await p.isDisabled("#alertesActiver"), true); ok("iPhone sans installation : explication claire, bouton désactivé");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
