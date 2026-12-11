"use strict";
/* Test NAVIGATEUR V159 : durée de validité de l'avoir de parrainage, choisie par le commerçant (faux serveur).
   1) Gestion : réglage, aperçu en direct, enregistrement, relecture.
   2) Vitrine : « Mon code » affiche la date limite de l'avoir.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-avoir-expiration-v159.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    /* ---------- 1) Gestion ---------- */
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    let stocke = { theme: "marine", livraison: { frais: 3, gratuiteAPartirDe: 0 }, modes: { meetup: true },
      parrainage: { actif: true, type: "fixe", filleul: 5, parrain: 5, minimum: 0, max_remise: 0 } }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: stocke } });
        if (c.resource === "settings" && c.action === "save") { envois.push(c.data); stocke = c.data; return rep({ settings: { donnees: stocke } }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    const choisir = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
    const enregistrer = async () => { await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700); };
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    const sel = await p.evaluate(() => { const s = document.getElementById("c46-r-p-jours"); return s && { v: s.value, opts: [...s.options].map(o => o.textContent) }; });
    assert.ok(sel, "réglage de validité absent");
    assert.equal(sel.v, "0"); assert.ok(sel.opts.includes("Sans limite de durée") && sel.opts.includes("3 mois")); ok("le réglage « Validité de l’avoir » existe, « Sans limite » par défaut (comportement d’avant)");
    const apercu = () => p.evaluate(() => document.querySelector('[data-live="parrainage"]').innerText);
    assert.doesNotMatch(await apercu(), /valable/); ok("sans limite, l’aperçu ne parle pas d’expiration");
    await choisir("c46-r-p-jours", "90"); await p.waitForTimeout(150);
    assert.match(await apercu(), /valable 3 mois/); ok("l’aperçu client suit le choix en direct (« valable 3 mois »)");
    await enregistrer();
    const d = envois[envois.length - 1]; assert.ok(d, "aucun envoi");
    assert.equal(d.parrainage.avoir_jours, 90); assert.equal(d.parrainage.parrain, 5); assert.equal(d.theme, "marine"); ok("la durée est enregistrée (90 jours), les autres réglages sont conservés");
    await p.reload(); await p.waitForTimeout(2200);
    assert.equal(await p.evaluate(() => document.getElementById("c46-r-p-jours").value), "90"); ok("après rechargement, la durée choisie est relue");
    stocke.parrainage.avoir_jours = 45; await p.reload(); await p.waitForTimeout(2200);
    assert.equal(await p.evaluate(() => document.getElementById("c46-r-p-jours").value), "45"); ok("une durée hors liste (45 jours) reste affichée et n’est pas perdue");
    await choisir("c46-r-p-jours", "0"); await enregistrer();
    assert.equal(envois[envois.length - 1].parrainage.avoir_jours, 0); ok("revenir à « Sans limite » enregistre 0");
    const texte = await p.evaluate(() => document.body.innerText);
    assert.doesNotMatch(texte, /supabase|json|sql/i); ok("aucun jargon technique visible");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript dans la gestion");
    await ctx.close();

    /* ---------- 2) Vitrine ---------- */
    const REGLAGES = { nom: "Boutique Centrale", livraison: { frais: 0, gratuiteAPartirDe: 0 }, modes: { meetup: true }, modes_publics: { meetup: true },
      parrainage: { actif: true, type: "fixe", filleul: 5, parrain: 5, minimum: 0, max_remise: 0, avoir_jours: 30 }, infos: { canaux_client: ["whatsapp"] } };
    const PA = { id: "pa", nom: "Produit A", rayon: "cafes", prix: 50, stock: "disponible", contenu: { options: [] } };
    let mine = { ok: true, code: "C69-MINE1", filleuls: 2, en_attente: 0, gains: 10, avoir: 12, avoir_expire_le: "2027-01-10T10:00:00+00:00", avoir_expirant: 5 };
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }), v = await c2.newPage(); const err2 = []; v.on("pageerror", e => err2.push(e.message));
    await c2.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Boutique Centrale", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
      if (u.includes("tenant-storefront-api")) {
        const c = JSON.parse(r.request().postData() || "{}");
        if (c.action === "catalogue") return rep({ ok: true, produits: [PA], categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages: REGLAGES });
        if (c.action === "create-order") return rep({ ok: true, ref: "PAR0000001", jeton: "j".repeat(64), statut: "en_cours", etape: 0, total: 50, frais: 0, sous_total: 50, remise: 0 });
        if (c.action === "my-referral") return rep(mine);
        if (c.action === "track") return rep({ ok: true, commande: { ref: "PAR0000001", statut: "en_cours", etape: 0,
          client: { mode: "meetup", paiement: "especes", nom: "Test", tel: "0612345678", adresse: "Retrait sur place" },
          lignes: [{ id: "pa", nom: "Produit A", prix: 50, qte: 1 }], totaux: { sous_total: 50, frais: 0, total: 50 }, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() } });
      }
      return rep({});
    });
    const Q = "index.html?boutique=demo";
    await v.goto(U + Q); await v.waitForTimeout(1500);
    await v.evaluate(() => document.querySelector("[data-ajout]").click()); await v.waitForTimeout(200);
    await v.goto(U + Q + "&v=2#/commander"); await v.waitForTimeout(1500);
    await v.fill("#cNom", "Test Client"); await v.fill("#cTel", "0612345678");
    await v.evaluate(() => { const bt = document.querySelector('#blocContact [data-contact="whatsapp"]'); if (bt) bt.click(); });
    await v.evaluate(() => document.querySelector("[data-envoyer-commande]").click()); await v.waitForTimeout(1500);
    await v.goto(U + Q + "&v=3#/compte"); await v.waitForTimeout(2000);
    let t = await v.evaluate(() => document.body.innerText);
    assert.match(t, /Avoir disponible : 12,00/); assert.match(t, /5,00\s?€ à utiliser avant le 10 janvier 2027/); ok("le client voit le montant qui expire et la date limite");
    mine = { ...mine, avoir: 5, avoir_expirant: 5 }; await v.goto(U + Q + "&v=4#/compte"); await v.waitForTimeout(2000);
    t = await v.evaluate(() => document.body.innerText);
    assert.match(t, /À utiliser avant le 10 janvier 2027/); ok("si tout l’avoir expire à la même date, une phrase simple suffit");
    mine = { ...mine, avoir: 7, avoir_expire_le: null, avoir_expirant: 0 }; await v.goto(U + Q + "&v=5#/compte"); await v.waitForTimeout(2000);
    t = await v.evaluate(() => document.body.innerText);
    assert.match(t, /Avoir disponible : 7,00/); assert.doesNotMatch(t, /utiliser avant/i); ok("sans expiration, aucune date n’est affichée (comme avant)");
    assert.deepEqual(err2, [], err2.join(" | ")); ok("aucune erreur JavaScript dans la vitrine");
    await c2.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
