"use strict";
/* Test NAVIGATEUR V160 : Réglages → Notifications Telegram. Chaque bloc n'apparaît que pour le mode choisi.
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-telegram-modes-v160.js */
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
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    let tg = { mode: "off", chat_id: "", token_enregistre: false, partage_disponible: true, partage_bot: "Shopetavitrinebot" }; const envois = [];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings" && c.action === "get") return rep({ settings: { donnees: { modes: { meetup: true } } } });
        if (c.resource === "telegram" && c.action === "get") return rep({ telegram: tg });
        if (c.resource === "telegram" && c.action === "save") { envois.push(c.data); tg = Object.assign({}, tg, { mode: c.data.mode, chat_id: c.data.chat_id }); return rep({ telegram: tg }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details.c46-acc").forEach(d => { d.open = true; }));
    const vu = (sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, sel);
    const mode = (v) => p.evaluate((x) => { const s = document.getElementById("c46-tg-mode"); s.value = x; s.dispatchEvent(new Event("change", { bubbles: true })); }, v);
    assert.ok(await vu("#c46-tg-mode")); ok("la liste des modes est visible");
    assert.ok(!(await vu("#c46-tg-token")) && !(await vu("#c46-tg-chat")) && !(await vu('[data-c46="tg-link"]')) && !(await vu('[data-c46="tg-test"]')));
    ok("« Désactivées » : ni identifiant, ni token, ni code, ni test");
    await mode("own");
    assert.ok(await vu("#c46-tg-token") && await vu("#c46-tg-chat")); assert.ok(!(await vu('[data-c46="tg-link"]'))); assert.ok(await vu('[data-c46="tg-test"]'));
    ok("« Mon propre bot » : le champ du token apparaît (avec l'identifiant), pas le code de la plateforme");
    await mode("shared");
    assert.ok(!(await vu("#c46-tg-token"))); assert.ok(await vu("#c46-tg-chat") && await vu('[data-c46="tg-link"]'));
    assert.match(await p.evaluate(() => document.querySelector('[data-tg-bloc="shared"]').innerText), /@Shopetavitrinebot/);
    ok("« Bot de la plateforme » : le token disparaît, le code de liaison et @Shopetavitrinebot apparaissent");
    await p.fill("#c46-tg-chat", "9042720554"); await p.click('[data-c46="tg-save"]'); await p.waitForTimeout(700);
    assert.deepEqual(envois.pop(), { mode: "shared", chat_id: "9042720554" }); ok("l'enregistrement envoie le mode choisi et l'identifiant (aucun token)");
    assert.ok(!(await vu("#c46-tg-token")) && await vu('[data-c46="tg-link"]')); ok("après enregistrement, l'affichage correspond toujours au mode");
    await mode("off"); assert.ok(!(await vu("#c46-tg-chat")) && !(await vu('[data-c46="tg-test"]'))); ok("revenir à « Désactivées » masque tout");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
