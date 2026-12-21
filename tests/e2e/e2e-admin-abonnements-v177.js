"use strict";
/* V177 → V187 — console d'administration : offre de chaque boutique, Complète offerte, demandes de maintenance (faux serveur). */
const assert = require("assert");
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const DOCS = path.join(__dirname, "..", "..", "docs"); const T = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html"); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
(async () => { await new Promise(o => srv.listen(0, o)); const U = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } }); const posts = [];
  const fin = new Date(Date.now() - 86400000).toISOString();
  let abos = [{ slug: "gazier", statut: "libre", offre: "complete", ouverte: true, maintenance: [] },
    { slug: "cafe-du-port", statut: "attente", offre: "aucune", offre_choisie: "essentielle", ouverte: false, maintenance: [] },
    { slug: "fleurs", statut: "active", offre: "complete", formule: "complete", periode_fin: "2027-12-01T00:00:00Z", ouverte: true,
      maintenance: [{ id: "11111111-2222-4333-8444-555555555555", demande: "Changer le logo", payee: false, le: "2026-12-14T10:00:00Z" }] }];
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.includes("/auth/v1/token")) return rep({ access_token: "t", user: { id: "u", email: "x@y.fr" } });
    if (u.includes("admin-boutiques")) return rep({ boutiques: abos.map(a => ({ slug: a.slug, nom: a.slug, statut: "active", central_runtime_status: "ready", domains: [] })) });
    if (u.includes("admin-abonnements")) { if (r.request().method() === "POST") { const c = JSON.parse(r.request().postData()); posts.push(c);
      if (c.action === "traiter") { abos[2] = { ...abos[2], maintenance: [] }; return rep({ ok: true }); }
      abos[1] = { ...abos[1], statut: "essai", offre: "complete", ouverte: true, essai_fin: "2026-12-25T10:00:00Z" }; return rep({ ok: true, slug: c.slug, essai_fin: "2026-12-25T10:00:00Z" }); } return rep({ abonnements: abos }); }
    return rep({}); });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(U + "admin.html"); await p.fill("#email", "x@y.fr"); await p.fill("#password", "motdepasse1"); await p.click("#loginForm button"); await p.waitForTimeout(1000);
  const lignes = (await p.textContent("#stores")).replace(/\s+/g, " ").match(/Abonnement : [^D]*?(?=Modifier)/g).map(x => x.trim());
  assert.equal(lignes[0], "Abonnement : ⭐ Complète — accès libre (sans paiement)");
  assert.equal(lignes[1], "Abonnement : 🔒 offre Essentielle pas encore réglée — vitrine fermée");
  assert.match(lignes[2], /^Abonnement : ⭐ Complète — prochaine mensualité le 1 décembre 2027 ?🛠️ Changer le logo \(14 décembre 2026 · incluse\)/);
  console.log("OK — offre de chaque boutique : accès libre, non réglée, Complète avec sa demande de maintenance");
  assert.deepEqual(await p.$$eval("[data-prolonger]", x => x.map(e => e.dataset.prolonger)), ["cafe-du-port"]);
  console.log("OK — « Offrir la Complète » seulement pour une boutique sans Complète payée");
  /* V276 : depuis la nouvelle fiche admin, ces actions sont rangées dans « Réglages et informations avancées ». */
  await p.evaluate(() => { const c = document.querySelector('[data-store-card="cafe-du-port"] details.store-details'); if (c) c.open = true; });
  await p.selectOption('[data-jours="cafe-du-port"]', "30"); await p.click('[data-prolonger="cafe-du-port"]'); await p.waitForTimeout(600);
  assert.deepEqual(posts, [{ action: "prolonger", slug: "cafe-du-port", jours: 30 }]);
  assert.match(await p.textContent("#notice"), /Complète offerte jusqu'au 25 décembre 2026/);
  assert.match((await p.textContent("#stores")).replace(/\s+/g, " "), /Complète offerte jusqu'au 25 décembre 2026/);
  console.log("OK — Complète offerte 30 jours : envoyée, confirmée et affichée");
  await p.click('[data-traiter="11111111-2222-4333-8444-555555555555"]'); await p.waitForTimeout(600);
  assert.deepEqual(posts[1], { action: "traiter", id: "11111111-2222-4333-8444-555555555555" });
  assert.doesNotMatch((await p.textContent("#stores")), /Changer le logo/);
  console.log("OK — demande de maintenance marquée traitée");
  assert.deepEqual(errs, []); console.log("4 vérifications admin abonnements V187 réussies."); await b.close(); srv.close(); })();
