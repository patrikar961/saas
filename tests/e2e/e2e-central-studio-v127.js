"use strict";
/* Test NAVIGATEUR V116 : réglages de la boutique en mode central (faux serveur).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-central-settings-v116.js */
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
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 } }), p = await ctx.newPage();
    let stocke = { theme: "marine", livraison: { frais: 3, gratuiteAPartirDe: 0 }, modes: { meetup: true } }; const envois = [];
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
    const set = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
    const cocher = (id, v) => p.evaluate(([i, x]) => { document.getElementById(i).checked = x; }, [id, v]);
    const enregistrer = async () => { await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700); };
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    const ouvrir = () => p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    await ouvrir();
    const modeles = await p.evaluate(() => [...document.querySelectorAll('[data-pick-key="template"]')].map(b => b.getAttribute("data-pick")));
    assert.ok(modeles.length > 3 && modeles[0] === ""); ok("le studio propose les modèles intégrés de la plateforme");
    const choisi = modeles[1];
    assert.match(await p.evaluate(() => document.getElementById("c46-studio-preview").innerText), /Aucune personnalisation/); ok("sans personnalisation, l'aperçu l'indique");
    await set("c46-r-tpl", choisi); await cocher("c46-r-d-actif", true);
    await set("c46-r-d-accent", "#00aa55"); await set("c46-r-d-productColumns", "2"); await p.waitForTimeout(150);
    const ap = await p.evaluate(() => { const z = document.getElementById("c46-studio-preview"); return { html: z.innerHTML, cartes: z.querySelectorAll("[style*='repeat(2']").length, ajouter: [...z.querySelectorAll("span")].filter(x => x.textContent === "Ajouter").length }; });
    assert.ok(ap.html.includes("#00aa55") && ap.cartes === 1 && ap.ajouter === 2); ok("l'aperçu suit le formulaire en direct (accent, 2 colonnes, 2 produits)");
    await set("c46-r-d-productColumns", "3"); await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll("#c46-studio-preview span")].filter(x => x.textContent === "Ajouter").length), 3); ok("passer à 3 colonnes affiche 3 produits");
    await set("c46-r-d-accent", "#ff0000"); await set("c46-r-d-blockRadius", "20"); await set("c46-r-d-titleSize", "99"); await set("c46-r-d-productColumns", "2"); await set("c46-r-d-font", "serif");
    await enregistrer();
    const d = envois[0]; assert.ok(d, "aucun envoi");
    assert.equal(d.infos.template_id, choisi); ok("le modèle choisi est enregistré (infos.template_id)");
    const des = d.infos.template_designs[choisi]; assert.ok(des);
    assert.deepEqual([des.accent, des.blockRadius, des.productColumns, des.font], ["#ff0000", 20, "2", "serif"]); ok("le design est enregistré pour ce modèle");
    assert.equal(des.titleSize, 42); ok("les valeurs hors limites sont ramenées dans les bornes (99 → 42)");
    assert.equal(d.theme, "marine"); assert.equal(d.livraison.frais, 3); ok("les autres réglages sont conservés");
    await p.reload(); await p.waitForTimeout(2200);
    const rel = await p.evaluate(() => ({ tpl: document.getElementById("c46-r-tpl").value, actif: document.getElementById("c46-r-d-actif").checked, acc: document.getElementById("c46-r-d-accent").value }));
    assert.deepEqual(rel, { tpl: choisi, actif: true, acc: "#ff0000" }); ok("après rechargement, modèle et design sont relus");
    await cocher("c46-r-d-actif", false); await enregistrer();
    const d2 = envois[envois.length - 1]; assert.equal(d2.infos.template_id, choisi); assert.ok(!d2.infos.template_designs[choisi]); ok("décocher la personnalisation supprime le design : la vitrine reprend le style du modèle");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
