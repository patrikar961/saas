"use strict";
/* Test NAVIGATEUR V229 : règlement à la main tant que le paiement en ligne n'est pas ouvert (faux serveur).
   1. Inscription : pas de bouton « Payer » sans paiement en ligne ; message « écrivez-nous… » avec l'adresse de la boutique.
   2. Espace commerçant, boutique fermée : même consigne, pas de bouton de paiement.
   3. Boutique ouverte à la main : « ouverte jusqu'au … » et comment prolonger.
   4. Admin : « 📥 À encaisser » en tête, avec l'e-mail du commerçant ; ouverture jusqu'à 90 jours. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium, devices; try { ({ chromium, devices } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const PRIX = { complete_installation: 149, complete_mois: 50, complete_installation_normal: 450, lancement_fin: "2027-01-31" };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); }; const erreurs = [];
  try {
    /* 1. Inscription */
    {
      const ctx = await b.newContext({ ...devices["iPhone 13"] }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
      const appels = [];
      await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
        const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
        if (!u.startsWith(CENTRAL)) return r.abort();
        const corps = r.request().postData() ? JSON.parse(r.request().postData()) : null; appels.push({ u, corps });
        if (u.includes("platform-signup")) return rep({ ok: true, slug: "cafe-du-port", offre: "complete" });
        if (u.includes("platform-billing")) return corps.action === "etat" ? rep({ ok: true, offre: "aucune", paiement_disponible: false, prix: PRIX })
          : rep({ ok: false, error: "Le paiement en ligne n'est pas encore ouvert. Réessayez plus tard." }, 503);
        if (u.includes("/auth/v1/user")) return rep({ id: "u1", email: "lea@cafe.fr", email_confirmed_at: "x", user_metadata: { stv_nom: "Café du Port", stv_slug: "cafe-du-port", stv_secteur: "cafe", stv_offre: "complete" } });
        return rep({}, 404);
      });
      await p.goto(U + "inscription.html#access_token=jeton-confirme&type=signup&expires_in=3600"); await p.waitForTimeout(1200);
      assert.equal(await p.isVisible("#etapeOk"), true);
      assert.equal(await p.isVisible("#btnPayer"), false);
      const t = await p.textContent("#texteOk");
      assert.match(t, /contact@shoptavitrine\.fr/); assert.match(t, /cafe-du-port/); assert.match(t, /sous 24 h/);
      assert.match(await p.getAttribute("#texteOk a", "href"), /^mailto:contact@shoptavitrine\.fr\?subject=Paiement%20de%20ma%20boutique%20cafe-du-port/);
      ok("inscription sans paiement en ligne : boutique créée, pas de bouton « Payer », consigne claire avec l'adresse de la boutique");
      await ctx.close();
    }
    /* 2-3. Espace commerçant */
    for (const cas of ["fermee", "ouverte"]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
      await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
      await p.route(CENTRAL + "/**", async r => {
        const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
        if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "cafe-du-port", nom: "Café du Port", secteur: "cafe" }, runtime_ready: true });
        if (u.includes("platform-billing")) return rep(cas === "fermee"
          ? { ok: true, offre: "aucune", historique: false, abonnement: { statut: "attente", offre_choisie: "complete" }, paiement_disponible: false, prix: PRIX }
          : { ok: true, offre: "complete", historique: false, abonnement: { statut: "essai", offre_choisie: "complete", essai_fin: "2027-01-15T10:00:00Z" }, paiement_disponible: false, prix: PRIX });
        if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
          if (c.resource === "settings") return rep({ settings: { donnees: { nom: "Café du Port" } } });
          if (c.resource === "assistance") return rep({ assistance: { role: "proprietaire", fin: null, journal: [] } });
          if (c.resource === "telegram") return rep({ telegram: { mode: "off" } });
          return rep({ items: [] }); }
        return rep({ ok: true, items: [] });
      });
      await p.goto(U + "gestion.html?boutique=cafe-du-port"); await p.waitForTimeout(1800);
      const txt = (await p.textContent("#c46-abonnement")).replace(/\s+/g, " ");
      assert.equal(await p.$('#c46-abonnement [data-c46="abo-payer"]'), null);
      if (cas === "fermee") {
        assert.match(txt, /Réglez votre offre directement avec nous/); assert.match(txt, /cafe-du-port/); assert.match(txt, /contact@shoptavitrine\.fr/);
        ok("espace commerçant, boutique fermée : consigne de règlement direct, aucun bouton de paiement");
      } else {
        assert.match(txt, /ouverte jusqu’au 15 janvier 2027/); assert.match(txt, /Pour la prolonger, réglez votre mensualité de 50/);
        assert.doesNotMatch(txt, /offert/);
        ok("boutique ouverte à la main : « ouverte jusqu'au 15 janvier 2027 » et comment prolonger");
      }
      await ctx.close();
    }
    /* 4. Admin */
    {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } }), p = await ctx.newPage(); p.on("pageerror", e => erreurs.push(e.message));
      await ctx.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url(); const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
        if (u.includes("/auth/v1/token")) return rep({ access_token: "t", user: { id: "u", email: "x@y.fr" } });
        if (u.includes("admin-boutiques")) return rep({ boutiques: [
          { slug: "cafe-du-port", nom: "Café du Port", owner_email: "lea@cafe.fr", statut: "active", central_runtime_status: "ready", cree_le: "2026-12-16T18:00:00Z", domains: [] },
          { slug: "fleurs", nom: "Fleurs", owner_email: "f@f.fr", statut: "active", central_runtime_status: "ready", cree_le: "2026-12-01T18:00:00Z", domains: [] }] });
        if (u.includes("admin-abonnements")) return rep({ abonnements: [
          { slug: "cafe-du-port", statut: "attente", offre: "aucune", offre_choisie: "complete", ouverte: false, maintenance: [] },
          { slug: "fleurs", statut: "active", offre: "complete", ouverte: true, maintenance: [] }] });
        return rep({}); });
      await p.goto(U + "admin.html"); await p.fill("#email", "x@y.fr"); await p.fill("#password", "motdepasse1"); await p.click("#loginForm button"); await p.waitForTimeout(1000);
      const bloc = (await p.textContent(".a-encaisser")).replace(/\s+/g, " ");
      assert.match(bloc, /À encaisser \(1\)/); assert.match(bloc, /Café du Port/); assert.match(bloc, /lea@cafe\.fr/); assert.doesNotMatch(bloc, /Fleurs/);
      assert.equal(await p.evaluate(() => document.querySelector("#stores").firstElementChild.className), "a-encaisser");
      ok("admin : « 📥 À encaisser » en tête de liste, avec le commerçant à contacter (et seulement lui)");
      const options = await p.$$eval('[data-jours="cafe-du-port"] option', o => o.map(x => x.value));
      assert.deepEqual(options, ["7", "14", "30", "60", "90"]); ok("ouverture de la boutique réglée : 7 à 90 jours");
      await ctx.close();
    }
    assert.deepEqual(erreurs, []); ok("aucune erreur JavaScript");
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
