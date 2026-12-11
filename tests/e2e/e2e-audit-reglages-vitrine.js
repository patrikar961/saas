"use strict";
/* AUDIT NAVIGATEUR : chaque réglage enregistré par le commerçant doit être APPLIQUÉ dans la vitrine.
   On donne à chaque réglage une valeur reconnaissable, puis on la cherche à l'écran (faux serveur, téléphone 390×844).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-audit-reglages-vitrine.js */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium, devices; try { ({ chromium, devices } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const BASE = {
  nom: "Maison Zéphyr", slogan: "Le goût du large", baseline: "Lun–Sam 9h–19h", accroche: "Torréfié chaque matin à Nantes",
  livraison: { zone: "Nantes centre", frais: 4.5, gratuiteAPartirDe: 60, minimum: 20, creneaux: ["Matin 9h-12h", "Soir 18h-20h"] },
  modes: { meetup: true, livraison: true, envoi: false }, modes_publics: { meetup: true, livraison: true, envoi: false, lieu_meetup: "Place Royale, devant la fontaine" },
  parrainage: { actif: false }, theme: "cyan-glace", catalogue_layout: "liste",
  infos: { canaux_client: ["whatsapp", "sms"] },
  contact: [{ cle: "whatsapp", nom: "WhatsApp", famille: "messagerie", valeur: "33612345678", actif: true, type: "whatsapp" }],
  accueil: { actif: true, titre: "Installez Zéphyr", commentaire: "Un clic et c'est prêt.", bouton: "Super merci", frequence: "always", delai: 0 },
};
const PA = { id: "pa", nom: "Café Alpha", rayon: "cafes", prix: 12, stock: "disponible", contenu: { options: [] } };
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); }; const ko = [];
  const verifier = (cond, t) => { if (cond) ok(t); else { ko.push(t); console.log("ÉCART — " + t); } };
  try {
    let REG = JSON.parse(JSON.stringify(BASE));
    const ctx = await b.newContext({ ...devices["iPhone 13"], userAgent: devices["Pixel 5"].userAgent }), p = await ctx.newPage();
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (!u.startsWith(CENTRAL)) return r.abort();
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Maison Zéphyr", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-courier-api")) return rep({ ok: true, notes: [], actif: false });
      if (u.includes("tenant-storefront-api")) {
        const c = JSON.parse(r.request().postData() || "{}");
        if (c.action === "catalogue") return rep({ ok: true, produits: [PA], categories: [{ id: "cafes", nom: "Cafés", emoji: "☕" }], reglages: REG, avis: [] });
      }
      return rep({});
    });
    const Q = "index.html?boutique=demo";
    const texte = () => p.evaluate(() => document.body.innerText);
    await p.goto(U + Q); await p.waitForTimeout(2500);
    const accueil = await p.evaluate(() => { const z = document.getElementById("accueilInvite"); return z ? z.innerText : ""; });
    verifier(/Installez Zéphyr/.test(accueil) && /Super merci/.test(accueil), "fenêtre d'accueil : titre et bouton du commerçant");
    await p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const t0 = await texte();
    verifier(/Maison Zéphyr/i.test(t0), "nom de la boutique affiché");
    verifier(/Torréfié chaque matin à Nantes/.test(t0), "accroche d'accueil affichée");
    verifier(/Livraison : Nantes centre/.test(t0), "zone desservie affichée sur l'accueil");
    verifier((await p.title()).includes("Le goût du large"), "slogan dans le titre de l'onglet");
    const att = await p.evaluate(() => ({ th: document.documentElement.getAttribute("data-theme"), lay: document.documentElement.getAttribute("data-catalog-layout") }));
    verifier(att.th === "cyan-glace", "thème de couleurs appliqué (" + att.th + ")");
    verifier(att.lay === "liste", "présentation du catalogue appliquée (" + att.lay + ")");

    await p.goto(U + Q + "&v=2#/infos"); await p.waitForTimeout(1500);
    const ti = await p.evaluate(() => document.getElementById("infosContenu").innerText);
    verifier(/Nantes centre/.test(ti) && /4,50/.test(ti) && /60,00/.test(ti) && /20,00/.test(ti), "Infos : zone, frais, seuil de gratuité et minimum");
    verifier(/Matin 9h-12h/.test(ti) && /Soir 18h-20h/.test(ti), "Infos : créneaux");
    verifier(/Lun–Sam 9h–19h/.test(ti), "Infos : ligne d'horaires");
    verifier((ti.match(/Lun–Sam 9h–19h/g) || []).length === 1, "Infos : les horaires ne sont pas répétés à côté du slogan");
    verifier(/Place Royale, devant la fontaine/.test(ti), "Infos : lieu du retrait sur place");
    verifier(/WhatsApp/i.test(ti) || (await p.evaluate(() => !!document.querySelector('#infosContenu a[href*="wa.me"], #infosContenu a[href*="whatsapp"]'))), "Infos : coordonnées WhatsApp");

    await p.evaluate(() => document.querySelector("[data-ajout]") && 0);
    await p.goto(U + Q + "&v=3"); await p.waitForTimeout(1500);
    await p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); const a = document.querySelector("[data-ajout]"); if (a) a.click(); });
    await p.waitForTimeout(200);
    await p.goto(U + Q + "&v=4#/commander"); await p.waitForTimeout(1500);
    await p.evaluate(() => { const x = document.querySelector("[data-accueil-ok]"); if (x) x.click(); });
    const tc = await texte();
    verifier(/Matin 9h-12h/.test(tc) || (await p.evaluate(() => [...document.querySelectorAll("option")].some(o => /Matin 9h-12h/.test(o.textContent)))), "commande : créneaux du commerçant proposés");
    const canaux = await p.evaluate(() => [...document.querySelectorAll("#blocContact [data-contact]")].map(x => x.getAttribute("data-contact")));
    verifier(canaux.length === 2 && canaux.includes("whatsapp") && canaux.includes("sms"), "commande : seuls les canaux cochés sont proposés (" + canaux.join(",") + ")");

    /* Mode livraison fermé : la page Infos ne doit plus annoncer de frais de livraison. */
    REG = JSON.parse(JSON.stringify(BASE)); REG.modes = { meetup: true, livraison: false, envoi: false }; REG.modes_publics = { meetup: true, livraison: false, envoi: false, lieu_meetup: "Place Royale, devant la fontaine" };
    REG.livraison.creneaux = [];
    const p2 = await ctx.newPage(); p2.on("pageerror", e => erreurs.push(e.message));
    await p2.goto(U + Q + "&v=5#/infos"); await p2.waitForTimeout(1800);
    const ti2 = await p2.evaluate(() => document.getElementById("infosContenu").innerText);
    verifier(!/Frais : /.test(ti2), "retrait seul : la page Infos n'annonce pas de frais de livraison");
    verifier(!/Créneaux : *\n|Créneaux : *$/m.test(ti2), "sans créneaux : pas de ligne « Créneaux » vide");
    verifier(/Place Royale/.test(ti2), "retrait seul : le lieu de retrait reste affiché");

    verifier(erreurs.length === 0, "aucune erreur JavaScript" + (erreurs.length ? " : " + erreurs.join(" | ") : ""));
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK" + (ko.length ? ", " + ko.length + " ÉCART(S)" : ""));
  if (ko.length) process.exit(1);
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
