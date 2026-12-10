"use strict";
/* Test NAVIGATEUR V121 : avis clients en central (faux serveur). */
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
const PA = { id: "pa", nom: "Produit A", rayon: "cafes", prix: 5, stock: "disponible", contenu: { options: [] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = t => { n++; console.log("OK — " + t); }; const erreurs = [];
  async function ouvrir(refusAvis, jetons) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage(); const appels = [];
    p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
      if (u.includes("tenant-storefront-api")) {
        const c = JSON.parse(r.request().postData() || "{}"); appels.push(c);
        if (c.action === "catalogue") return rep({ ok: true, produits: [PA], categories: [], reglages: { nom: "Demo", livraison: { frais: 3, gratuiteAPartirDe: 0 }, modes_publics: { meetup: true } },
          avis: [{ auteur: "Léa", note: 5, texte: "Excellent accueil", cree_le: new Date().toISOString() }] });
        if (c.action === "leave-review") {
          if (refusAvis && c.ref === "REFLIVREE1") return rep({ ok: false, error: "Vous avez déjà donné votre avis sur cette commande.", reason: "already_reviewed" }, 409);
          if (c.ref === "REFENCOURS") return rep({ ok: false, error: "Vous pourrez donner votre avis une fois la commande livrée.", reason: "not_delivered" }, 409);
          return rep({ ok: true, message: "Merci, votre avis sera publié après relecture." });
        }
      }
      return rep({});
    });
    if (jetons) await ctx.addInitScript(j => { try { localStorage.setItem("corner69.central.suivi.demo", JSON.stringify(j)); } catch (e) {} }, jetons);
    await p.goto(U + "index.html?boutique=demo&v=1#/avis"); await p.waitForTimeout(1800);
    return { p, appels, ctx };
  }
  let { p, appels } = await ouvrir(false, { REFENCOURS: "e".repeat(64), REFLIVREE1: "l".repeat(64) });
  const liste = await p.evaluate(() => document.getElementById("avisListe").innerText);
  assert.match(liste, /Léa/); assert.match(liste, /Excellent accueil/); ok("les avis publiés par le commerçant s'affichent");
  await p.evaluate(() => { document.querySelectorAll("#etoiles .etoile")[4].click(); });
  await p.fill("#avisTexte", "Très bon produit, merci"); 
  await p.evaluate(() => document.querySelector("#avisTexte").closest("form, .info-bloc").querySelector("button[type=submit], [data-envoyer-avis], .btn--accent").click()); await p.waitForTimeout(1500);
  const envois = appels.filter(a => a.action === "leave-review");
  assert.ok(envois.length >= 1 && envois.every(a => a.token.length === 64 && a.note === 5)); ok("l'avis est envoyé avec la note, la référence et le jeton de commande");
  assert.equal(envois[envois.length - 1].ref, "REFLIVREE1"); ok("l'appareil retente les autres commandes jusqu'à trouver une commande livrée");
  assert.equal(erreurs.length, 0, erreurs.join("|")); ok("aucune erreur JavaScript");
  await b.close(); serveur.close(); console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.log("ECHEC —", e.message); process.exit(1); });
