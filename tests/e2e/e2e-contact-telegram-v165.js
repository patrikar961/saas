"use strict";
/* Test NAVIGATEUR V165 :
   1) Fiche commande : choix du moyen de contact (canaux proposés par le commerçant + canal choisi par le client, présélectionné).
   2) Telegram : liaison en un geste (Telegram s'ouvre avec le code, l'identifiant revient tout seul).
   Usage : NODE_PATH=<node_modules> node tests/e2e/e2e-contact-telegram-v165.js */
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
const cmd = (id, ref, client) => ({ id, ref, statut: "preparee", cree_le: new Date().toISOString(), maj_le: new Date().toISOString(),
  client: Object.assign({ nom: "Martin", tel: "06 37 10 77 19", adresse: "Retrait sur place", mode: "meetup", paiement: "especes" }, client),
  lignes: [{ nom: "Noisettes", prix: 20, qte: 1 }], totaux: { total: 20 } });
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    let tg = { mode: "shared", chat_id: "", token_enregistre: false, partage_disponible: true, partage_bot: "Shopetavitrinebot" }; let codes = 0, gets = 0;
    const commandes = [
      cmd("11111111-1111-4111-8111-111111111111", "AAAA000001", { contact_canal: "whatsapp", contact_valeur: "0637107719" }),
      cmd("22222222-2222-4222-8222-222222222222", "BBBB000002", { contact_canal: "telegram", contact_valeur: "9042720554", mode: "livraison", adresse: "12 rue X", ville: "Nantes" }),
    ];
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Demo", secteur: "cafe", template_id: "" }, runtime_ready: true });
      if (u.includes("tenant-courier-api")) return rep({ ok: true, livreurs: [], affectations: [] });
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "settings") return rep({ settings: { donnees: { modes: { meetup: true, livraison: true }, livraison: { frais: 3, gratuiteAPartirDe: 0 }, infos: { canaux_client: ["whatsapp", "sms", "telegram"] } } } });
        if (c.resource === "orders" && c.action === "list") return rep({ items: commandes });
        if (c.resource === "orders" && c.action === "set-status") { const o = commandes.find(x => x.id === c.id); o.statut = c.data.statut; return rep({ item: { id: o.id, ref: o.ref, statut: o.statut } }); }
        if (c.resource === "telegram" && c.action === "get") { gets++; if (codes && gets > 3) tg = Object.assign({}, tg, { chat_id: "9042720554" }); return rep({ telegram: tg }); }
        if (c.resource === "telegram" && c.action === "link-code") { codes++; gets = 0; return rep({ code: "A1B2C3D4E5", valable_minutes: 15, bot: "Shopetavitrinebot" }); }
        return rep({ items: [] }); }
      return rep({});
    });
    const erreurs = []; p.on("pageerror", e => erreurs.push(e.message));

    /* ---------- 1) Fiche commande ---------- */
    await p.goto(U + "gestion.html?boutique=demo#commandes"); await p.waitForTimeout(2200);
    const ouvrir = async (id) => { await p.evaluate(() => { const t = document.querySelector('[data-tab="orders"]'); if (t && !t.classList.contains("active")) t.click(); }); await p.waitForTimeout(300);
      await p.click('[data-c46="toggle-order-detail"][data-id="' + id + '"]'); await p.waitForTimeout(400); };
    await ouvrir("11111111-1111-4111-8111-111111111111");
    let sel = await p.evaluate(() => { const s = document.querySelector(".c46-contact-sel"); return s && { opts: [...s.options].map(o => o.textContent), val: s.value, go: document.querySelector(".c46-contact-go").getAttribute("href"), lib: document.querySelector(".c46-contact-go").textContent }; });
    assert.ok(sel, "liste de contact absente");
    assert.match(sel.opts[0], /WhatsApp · choix du client/); assert.equal(sel.go, "https://wa.me/33637107719"); ok("le canal choisi par le client (WhatsApp) est présélectionné, numéro au format international");
    assert.ok(sel.opts.some(o => /SMS/.test(o)) && sel.opts.some(o => /Appeler/.test(o))); assert.ok(!sel.opts.some(o => /Telegram/.test(o))); ok("les autres canaux du commerçant sont proposés ; Telegram absent faute d'identifiant client");
    await p.selectOption(".c46-contact-sel", { label: "📞 Appeler" });
    assert.equal(await p.getAttribute(".c46-contact-go", "href"), "tel:0637107719"); assert.equal(await p.textContent(".c46-contact-go"), "📞 Appeler"); ok("changer de canal met à jour le bouton (Appeler)");
    assert.match(await p.evaluate(() => document.body.innerText), /Retrait sur place/); assert.equal(await p.evaluate(() => [...document.querySelectorAll("a")].some(a => /Itinéraire/.test(a.textContent) && a.offsetParent)), false); ok("retrait : pas de bouton Itinéraire inutile");
    await ouvrir("22222222-2222-4222-8222-222222222222");
    sel = await p.evaluate(() => { const s = [...document.querySelectorAll(".c46-contact-sel")].pop(); return { opts: [...s.options].map(o => o.textContent), val: s.value }; });
    assert.match(sel.opts[0], /Telegram · choix du client/); assert.equal(sel.val, "tg://user?id=9042720554"); ok("client Telegram : ouverture directe de sa conversation Telegram");
    assert.ok(await p.evaluate(() => [...document.querySelectorAll("a")].some(a => /Itinéraire/.test(a.textContent)))); ok("livraison : l'itinéraire reste proposé");
    /* V166 : mots des étapes selon le mode */
    const lib = await p.evaluate(() => [...document.querySelectorAll('[data-c46="quick-status"]')].map(b => b.dataset.id.slice(0, 4) + ":" + b.textContent));
    assert.ok(lib.includes("1111:Démarrer le rendez-vous"), lib.join("|")); assert.ok(lib.includes("2222:Marquer en livraison"), lib.join("|"));
    ok("bouton d'étape adapté : « Démarrer le rendez-vous » (retrait), « Marquer en livraison » (livraison)");
    await ouvrir("11111111-1111-4111-8111-111111111111");
    const frises = await p.evaluate(() => document.querySelector(".c46-frise").innerText);
    assert.match(frises, /Prête à retirer/); assert.match(frises, /Rendez-vous en cours/); assert.match(frises, /Remise au client/); ok("frise du retrait : Prête à retirer → Rendez-vous en cours → Remise au client");

    /* ---------- V167 : prévenir sur WhatsApp après un changement d'étape ---------- */
    await p.click('[data-c46="quick-status"][data-id="11111111-1111-4111-8111-111111111111"]'); await p.waitForTimeout(900);
    const pv = await p.evaluate(() => { const a = document.querySelector(".c46-prevenir-go"); return a && { href: a.getAttribute("href"), txt: a.textContent }; });
    assert.ok(pv, "bouton Prévenir absent"); assert.match(pv.txt, /Prévenir Martin sur WhatsApp/);
    assert.ok(pv.href.startsWith("https://wa.me/33637107719?text=")); assert.match(decodeURIComponent(pv.href), /Nous vous attendons au point de rendez-vous pour la commande AAAA000001/);
    ok("après « Démarrer le rendez-vous » : bouton « Prévenir Martin sur WhatsApp » avec le message déjà écrit");
    assert.ok(await p.$("#c46-prevenir-flottant .c46-prevenir-go")); ok("la commande a quitté « À traiter » : la proposition reste visible en bas de l'écran");
    await p.click('[data-c46="prevenir-fermer"]'); await p.waitForTimeout(300);
    assert.equal(await p.$(".c46-prevenir"), null); ok("« Pas besoin » ferme la proposition");
    commandes[0].client.contact_canal = "sms";
    await p.click('[data-c46-ofiltre="all"]'); await p.waitForTimeout(300);
    await p.click('[data-c46="quick-status"][data-id="11111111-1111-4111-8111-111111111111"]'); await p.waitForTimeout(900);
    const pv2 = await p.evaluate(() => { const a = document.querySelector(".c46-prevenir-go"); return a && { href: a.getAttribute("href"), txt: a.textContent }; });
    assert.ok(pv2, "proposition absente après remise (commande sortie du filtre)"); assert.match(pv2.txt, /par SMS/); assert.ok(pv2.href.startsWith("sms:+33637107719?&body=")); assert.match(decodeURIComponent(pv2.href), /remise/);
    ok("client qui a choisi le SMS : « Prévenir par SMS », message de remise déjà écrit");
    await p.click('[data-c46="prevenir-fermer"]'); await p.waitForTimeout(300);
    await p.click('[data-c46="quick-status"][data-id="22222222-2222-4222-8222-222222222222"]'); await p.waitForTimeout(900);
    assert.equal(await p.$(".c46-prevenir-go"), null); ok("client Telegram : pas de bouton, il est prévenu automatiquement");

    /* ---------- 2) Telegram en un geste ---------- */
    await p.goto(U + "gestion.html?boutique=demo#reglages"); await p.reload(); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const vu = (s) => p.evaluate((x) => { const e = document.querySelector(x); return !!e && e.offsetParent !== null; }, s);
    assert.ok(await vu('[data-c46="tg-link"]'), "bouton en un geste absent"); assert.ok(await vu('a[href="https://t.me/userinfobot"]'), "trouver un identifiant absent");
    const txt = await p.evaluate(() => document.querySelector('[data-tg-bloc="actif"]').innerText);
    assert.match(txt, /Recevoir sur le Telegram de ce téléphone/); assert.match(txt, /autre compte Telegram que celui de ce téléphone/);
    ok("bot de la plateforme : deux options, chacune expliquée (ce téléphone en un geste / un autre compte ou un groupe)");
    await p.click('[data-c46="tg-link"]'); await p.waitForTimeout(300);
    assert.equal(await p.getAttribute("a.c46-tg-ouvrir", "href"), "https://t.me/Shopetavitrinebot?start=A1B2C3D4E5"); ok("« Ouvrir Telegram » ouvre le bot avec le code déjà rempli");
    await p.waitForSelector(".c46-tg-ok", { timeout: 15000 });
    assert.equal(await p.inputValue("#c46-tg-chat"), "9042720554"); ok("après « Démarrer » dans Telegram, l'identifiant se remplit tout seul");
    assert.match(await p.evaluate(() => document.getElementById("c46-toast").textContent), /Telegram relié/); ok("message de confirmation « Telegram relié »");
    const mode = (v) => p.evaluate((x) => { const s = document.getElementById("c46-tg-mode"); s.value = x; s.dispatchEvent(new Event("change", { bubbles: true })); }, v);
    await mode("own"); assert.ok(await vu('a[href="https://t.me/userinfobot"]')); ok("mon propre bot : « Trouver mon identifiant » reste disponible");
    assert.deepEqual(erreurs, [], erreurs.join(" | ")); ok("aucune erreur JavaScript");
    await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch(e => { console.error("ECHEC —", e.message); process.exit(1); });
