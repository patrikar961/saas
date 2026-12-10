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
    let stocke = { theme: "marine", suivi_gps_client: false, catalogue_layout: "grid" }; const envois = [];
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
    const msg = () => p.evaluate(() => (document.querySelector("#messages, .c46-msg, [role=alert], .c46-message") || document.body).innerText);
    const set = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
    const cocher = (id, v) => p.evaluate(([i, x]) => { document.getElementById(i).checked = x; }, [id, v]);
    const enregistrer = async () => { await p.click('[data-c46="save-settings"]'); await p.waitForTimeout(700); };
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    /* 1. les rubriques existent */
    for (const id of ["c46-r-nom", "c46-r-zone", "c46-r-frais", "c46-r-m-livraison", "c46-r-cc-whatsapp", "c46-r-c-whatsapp", "c46-r-a-actif"]) assert.ok(await p.$("#" + id), id);
    ok("la gestion centrale propose identité, livraison, modes, canaux client, coordonnées et fenêtre d'accueil");
    /* 2. enregistrement */
    await set("c46-r-nom", "Café Test"); await set("c46-r-baseline", "Mar–Sam 9h–18h"); await set("c46-r-zone", "Lorient"); await set("c46-r-frais", "4,5");
    await set("c46-r-seuil", "40"); await set("c46-r-minimum", "12"); await set("c46-r-creneaux", "10h–12h, 14h–16h");
    await cocher("c46-r-m-meetup", false); await cocher("c46-r-m-livraison", true); await cocher("c46-r-m-envoi", false);
    await cocher("c46-r-cc-sms", false); await set("c46-r-c-whatsapp", "+33 6 12 34 56 78"); await set("c46-r-c-telegram", "https://t.me/cafetest");
    await set("c46-r-a-frequence", "always").catch(() => {}); await set("c46-r-a-freq", "always"); await enregistrer();
    const d = envois[0]; assert.ok(d, "aucun envoi");
    assert.deepEqual([d.nom, d.baseline, d.livraison.zone, d.livraison.frais, d.livraison.gratuiteAPartirDe, d.livraison.minimum], ["Café Test", "Mar–Sam 9h–18h", "Lorient", 4.5, 40, 12]); ok("identité et livraison partent dans l'enregistrement");
    assert.deepEqual(d.livraison.creneaux, ["10h–12h", "14h–16h"]); ok("les créneaux sont découpés proprement");
    assert.deepEqual([d.modes.meetup, d.modes.livraison, d.modes.envoi], [false, true, false]); ok("les modes de service sont enregistrés");
    assert.deepEqual(d.infos.canaux_client.sort(), ["phone", "telegram", "whatsapp"]); ok("les canaux client décochés sont retirés (infos.canaux_client)");
    const wa = d.contact.find(c => c.cle === "whatsapp"), tg = d.contact.find(c => c.cle === "telegram");
    assert.deepEqual([wa.valeur, wa.actif, tg.valeur], ["33612345678", true, "cafetest"]); ok("WhatsApp nettoyé en chiffres, Telegram en pseudo ; un champ vide n'est pas enregistré");
    assert.equal(d.accueil.frequence, "always"); assert.equal(d.theme, "marine"); ok("fenêtre d'accueil enregistrée, thème existant conservé");
    /* 3. relecture après rechargement */
    await p.reload(); await p.waitForTimeout(2200);
    const rel = await p.evaluate(() => ({ nom: document.getElementById("c46-r-nom").value, frais: document.getElementById("c46-r-frais").value, wa: document.getElementById("c46-r-c-whatsapp").value, liv: document.getElementById("c46-r-m-livraison").checked, meet: document.getElementById("c46-r-m-meetup").checked, sms: document.getElementById("c46-r-cc-sms").checked }));
    assert.deepEqual(rel, { nom: "Café Test", frais: "4.5", wa: "33612345678", liv: true, meet: false, sms: false }); ok("après rechargement, tous les réglages sont relus");
    /* 4. validations */
    const avant = envois.length;
    await cocher("c46-r-m-livraison", false); await enregistrer();
    assert.equal(envois.length, avant); assert.match(await msg(), /au moins un mode/); ok("aucun mode ouvert : enregistrement refusé avec message");
    await cocher("c46-r-m-livraison", true); await set("c46-r-c-mail", "pas-un-mail"); await enregistrer();
    assert.equal(envois.length, avant); assert.match(await msg(), /e-mail/); ok("e-mail invalide : enregistrement refusé");
    await set("c46-r-c-mail", ""); await set("c46-r-c-site", "ftp://x"); await enregistrer();
    assert.equal(envois.length, avant); assert.match(await msg(), /http/); ok("site web sans http(s) : refusé");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
