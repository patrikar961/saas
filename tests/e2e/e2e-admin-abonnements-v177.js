"use strict";
/* V177 — console d'administration : état des abonnements et prolongation d'essai (faux serveur). */
const assert = require("assert");
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const DOCS = path.join(__dirname, "..", "..", "docs"); const T = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
(async () => { await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } }); const posts = [];
  const fin = new Date(Date.now() - 86400000).toISOString();
  let abos = [{ slug: "gazier", statut: "libre", ouverte: true }, { slug: "cafe-du-port", statut: "essai", essai_fin: fin, ouverte: false }, { slug: "fleurs", statut: "active", formule: "annuel", periode_fin: "2027-12-01T00:00:00Z", ouverte: true }];
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.includes("/auth/v1/token")) return rep({ access_token: "t", user: { id: "u", email: "x@y.fr" } });
    if (u.includes("admin-boutiques")) return rep({ boutiques: abos.map(a => ({ slug: a.slug, nom: a.slug, statut: "active", central_runtime_status: "ready", domains: [] })) });
    if (u.includes("admin-abonnements")) { if (r.request().method() === "POST") { const c = JSON.parse(r.request().postData()); posts.push(c); abos[1] = { ...abos[1], ouverte: true, essai_fin: "2026-12-25T10:00:00Z" }; return rep({ ok: true, slug: c.slug, essai_fin: "2026-12-25T10:00:00Z" }); } return rep({ abonnements: abos }); }
    return rep({}); });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(U + "admin.html"); await p.fill("#email", "x@y.fr"); await p.fill("#password", "motdepasse1"); await p.click("#loginForm button"); await p.waitForTimeout(1000);
  const lignes = (await p.textContent("#stores")).replace(/\s+/g, " ").match(/Abonnement : [^D]*?(?=Modifier)/g).map(x => x.trim());
  assert.deepEqual(lignes, ["Abonnement : accès libre (sans abonnement)", "Abonnement : essai terminé le " + new Date(fin).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) + " — vitrine fermée", "Abonnement : payé (annuel) — prochaine échéance le 1 décembre 2027"]);
  console.log("OK — état de chaque boutique : accès libre, essai terminé, payé");
  assert.deepEqual(await p.$$eval("[data-prolonger]", x => x.map(e => e.dataset.prolonger)), ["cafe-du-port"]);
  console.log("OK — « Prolonger l'essai » seulement pour une boutique en essai ou arrêtée");
  await p.selectOption('[data-jours="cafe-du-port"]', "30"); await p.click('[data-prolonger="cafe-du-port"]'); await p.waitForTimeout(600);
  assert.deepEqual(posts, [{ action: "prolonger", slug: "cafe-du-port", jours: 30 }]);
  assert.match(await p.textContent("#notice"), /prolongé jusqu'au 25 décembre 2026/);
  assert.match((await p.textContent("#stores")).replace(/\s+/g, " "), /essai gratuit jusqu'au 25 décembre 2026/);
  console.log("OK — prolongation de 30 jours envoyée, confirmée et affichée");
  assert.deepEqual(errs, []); console.log("3 vérifications admin abonnements V177 réussies."); await b.close(); srv.close(); })();
