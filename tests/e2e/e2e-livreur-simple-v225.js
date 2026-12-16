"use strict";
/* Test NAVIGATEUR V225 : accès livreur simple.
   1. Commerçant : à la création d'un livreur, le message envoyé contient un lien de connexion directe (#cle=…) + le code de secours.
   2. Livreur : il touche le lien → connecté sans rien taper ; l'adresse est nettoyée ; le code n'est jamais gardé dans le navigateur.
   3. Il ferme et rouvre la page : il retrouve sa tournée sans retaper son code (session serveur gardée sur son téléphone).
   4. « Quitter » efface la session ; un lien dont l'accès a été changé affiche un message clair. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const CMD = { ref: "C1", etape: 2, statut: "preparee", tournee_position: 1, cree_le: "2026-12-16T09:00:00Z", client_nom: "Client C1", client_tel: "0601020304",
  contact_canal: "sms", contact_valeur: "0601020304", adresse: "1 rue de la Paix", code_postal: "13014", ville: "Marseille", creneau: "", note: "", montant_masque: true, articles_masques: true };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    /* 1. Commerçant */
    {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 }), p = await ctx.newPage(); const errs = [];
      p.on("pageerror", e => errs.push(e.message));
      await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
      const livreurs = [];
      await p.route(CENTRAL + "/**", async r => {
        const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
        if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Mon Café", secteur: "cafe" }, runtime_ready: true });
        if (u.includes("platform-billing")) return rep({ ok: true, offre: "complete", historique: true, prix: {} });
        if (u.includes("tenant-courier-api")) { const c = JSON.parse(r.request().postData() || "{}");
          if (c.action === "courier-save") { const l = { id: "11111111-1111-1111-1111-111111111111", nom: c.nom, mode_acces: c.mode_acces, actif: true }; livreurs.push(l); return rep({ ok: true, livreur: l, secret: "482913" }); }
          if (c.action === "couriers-list") return rep({ ok: true, livreurs });
          return rep({ ok: true, affectations: [] }); }
        if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
          if (c.resource === "settings") return rep({ settings: { donnees: { nom: "Mon Café" } } });
          if (c.resource === "assistance") return rep({ assistance: { role: "proprietaire", fin: null, journal: [] } });
          if (c.resource === "telegram") return rep({ telegram: { mode: "off" } });
          return rep({ items: [] }); }
        return rep({});
      });
      await p.goto(U + "gestion.html?boutique=demo"); await p.waitForTimeout(1800);
      await p.evaluate(() => document.querySelector('[data-tab="couriers"]').click()); await p.waitForTimeout(900);
      await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
      await p.fill("#c46-lname", "Karim"); await p.click('#c46-courier button[type="submit"]'); await p.waitForTimeout(800);
      const titre = await p.textContent(".c46-reveal h2"); assert.match(titre, /Envoyez son accès à Karim/);
      const wa = decodeURIComponent((await p.getAttribute(".c46-reveal .c46-share-btn.wa", "href")).split("text=")[1]);
      assert.match(wa, /livreur\.html\?boutique=demo#cle=482913/); assert.match(wa, /tu arrives directement sur ta tournée/); assert.match(wa, /Code de secours : 482913/);
      assert.match(await p.getAttribute('[data-c46="copy-secret"]', "data-copie"), /#cle=482913/);
      ok("création d'un livreur : le message WhatsApp/SMS contient le lien de connexion directe et le code de secours");
      assert.equal(await p.$$eval("#c46-share-tel", x => x.length), 1, "un seul champ numéro");
      if (process.env.SHOT) { await p.evaluate(() => document.querySelector(".c46-reveal").scrollIntoView()); await p.waitForTimeout(200); await p.screenshot({ path: process.env.SHOT }); }
      await p.click('[data-c46="hide-secret"]'); await p.waitForTimeout(400);
      await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
      assert.match(await p.textContent('[data-c46="courier-secret"]'), /Renvoyer son accès/); ok("fiche livreur : bouton « 📤 Renvoyer son accès »");
      assert.equal(errs.length, 0, errs.join("|")); await ctx.close();
    }
    /* 2-4. Livreur */
    {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const calls = []; let codeValide = "482913";
      await ctx.route("**/*", async r => {
        const u = r.request().url();
        if (u.startsWith(U)) return r.continue();
        if (u.includes("boutique-resolve")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ boutique: { slug: "demo", nom: "Mon Café" }, runtime_ready: true }) });
        if (u.includes("tenant-courier-api")) { const c = JSON.parse(r.request().postData() || "{}"); calls.push({ c, auth: r.request().headers()["authorization"] || "" });
          const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
          if (c.action === "login") return c.secret === codeValide ? rep({ ok: true, session: "S".repeat(48), livreur: "Karim" }) : rep({ ok: false, error: "Accès refusé." }, 401);
          if (c.action === "tour") return (r.request().headers()["authorization"] || "") === "Bearer " + "S".repeat(48) ? rep({ ok: true, livreur: "Karim", commandes: [CMD] }) : rep({ ok: false, error: "Session expirée." }, 401);
          return rep({ ok: true }); }
        return r.abort();
      });
      let p = await ctx.newPage();
      await p.goto(U + "livreur.html?boutique=demo#cle=482913"); await p.waitForSelector(".g-cmd", { timeout: 8000 });
      assert.equal(calls[0].c.action, "login"); assert.equal(calls[0].c.secret, "482913");
      assert.ok(!(await p.evaluate(() => location.href)).includes("cle="), "adresse nettoyée");
      ok("le livreur touche le lien : connecté sans rien taper, l'adresse est nettoyée");
      const stock = await p.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
      assert.ok(!stock.includes("482913")); ok("le code n'est jamais conservé dans le navigateur");
      await p.close(); calls.length = 0;
      p = await ctx.newPage(); await p.goto(U + "livreur.html?boutique=demo"); await p.waitForSelector(".g-cmd", { timeout: 8000 });
      assert.ok(!calls.some(x => x.c.action === "login")); assert.equal(calls.find(x => x.c.action === "tour").auth, "Bearer " + "S".repeat(48));
      ok("page fermée puis rouverte : la tournée s'affiche directement, sans retaper le code");
      await p.click("#lQuitter"); await p.waitForSelector("#lMdp", { timeout: 6000 });
      assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("corner69.livreur.session")).length), 0);
      assert.match(await p.textContent(".lv-astuce"), /touchez le lien reçu de la boutique/);
      ok("« Quitter » efface la session ; l'écran de connexion rappelle d'utiliser le lien");
      codeValide = "999999";
      await p.close(); p = await ctx.newPage();
      await p.goto(U + "livreur.html?boutique=demo#cle=482913"); await p.waitForFunction(() => /a changé votre accès/.test(document.body.textContent), null, { timeout: 8000 });
      ok("ancien lien après « Renvoyer son accès » : message clair, pas d'accès");
      await ctx.close();
    }
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
