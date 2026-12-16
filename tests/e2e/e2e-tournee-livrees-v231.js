"use strict";
/* Test NAVIGATEUR V231 : une livraison terminée reste dans l'historique du livreur mais ne bloque plus sa tournée.
   Avant : affecter une nouvelle commande à un livreur qui avait déjà livré renvoyait ses anciennes livraisons
   → « Une commande annulée, archivée ou déjà livrée ne peut pas être mise en tournée ». */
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
const LEO = "22222222-2222-4222-8222-222222222222";
const cmd = (ref, statut, i) => ({ id: "0000000" + i + "-1111-4111-8111-111111111111", ref, statut, cree_le: "2026-12-16T2" + i + ":00:00Z", client: { nom: "Client " + ref, mode: "livraison", adresse: i + " rue Test", ville: "Paris" }, lignes: [], totaux: { total: 10 } });
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch(); let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(); const errs = [], sets = [];
    p.on("pageerror", e => errs.push(e.message));
    await p.addInitScript(() => sessionStorage.setItem("corner69.central.owner.session", JSON.stringify({ access_token: "t", user: { id: "u", email: "o@x.fr" } })));
    const commandes = [cmd("LIVREE0001", "livree", 1), cmd("LIVREE0002", "livree", 2), cmd("ANNULE0003", "annulee", 3), cmd("NOUVEL0004", "en_cours", 4), cmd("NOUVEL0005", "preparee", 5)];
    let affect = [{ ref: "LIVREE0001", courier_id: LEO, position: 1 }, { ref: "LIVREE0002", courier_id: LEO, position: 2 }, { ref: "ANNULE0003", courier_id: LEO, position: 3 }];
    await p.route(CENTRAL + "/**", async r => {
      const u = r.request().url(), rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
      if (u.includes("boutique-resolve")) return rep({ boutique: { slug: "demo", nom: "Mon Haz", secteur: "cafe" }, runtime_ready: true });
      if (u.includes("platform-billing")) return rep({ ok: true, offre: "complete", historique: true, prix: {} });
      if (u.includes("tenant-courier-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.action === "couriers-list") return rep({ ok: true, livreurs: [{ id: LEO, nom: "Leo", actif: true, mode_acces: "code" }] });
        if (c.action === "tour-list") return rep({ ok: true, affectations: affect });
        if (c.action === "tour-set") { sets.push(c.items);
          const terminee = c.items.some(it => ["LIVREE0001", "LIVREE0002", "ANNULE0003"].includes(it.ref));
          const occupee = c.items.some(it => affect.some(a => a.courier_id === it.courier_id && a.position === it.position && a.ref !== it.ref && !c.items.some(x => x.ref === a.ref)));
          if (terminee) return rep({ ok: false, error: "Une commande annulée, archivée ou déjà livrée ne peut pas être mise en tournée." }, 409);
          if (occupee) return rep({ ok: false, error: "La tournée a changé ou contient un conflit. Rechargez-la puis réessayez." }, 409);
          c.items.forEach(it => { affect = affect.filter(a => a.ref !== it.ref); if (it.courier_id) affect.push({ ref: it.ref, courier_id: it.courier_id, position: it.position }); });
          return rep({ ok: true }); }
        return rep({ ok: true }); }
      if (u.includes("tenant-business-api")) { const c = JSON.parse(r.request().postData() || "{}");
        if (c.resource === "orders") return rep({ items: commandes });
        if (c.resource === "settings") return rep({ settings: { donnees: { nom: "Mon Haz" } } });
        if (c.resource === "assistance") return rep({ assistance: { role: "proprietaire", fin: null, journal: [] } });
        if (c.resource === "telegram") return rep({ telegram: { mode: "off" } });
        return rep({ items: [] }); }
      return rep({ ok: true, items: [] });
    });
    await p.goto(U + "gestion.html?boutique=demo"); await p.waitForTimeout(1800);
    await p.evaluate(() => document.querySelector('[data-tab="couriers"]').click()); await p.waitForTimeout(800);
    const libres = await p.$$eval(".c46-tour.libre .c46-stop b", x => x.map(e => e.textContent));
    assert.deepEqual(libres.map(t => t.split(" · ")[0]).sort(), ["NOUVEL0004", "NOUVEL0005"]); ok("« À affecter » : seulement les livraisons en cours (ni livrées ni annulées)");
    await p.selectOption('[data-assign="NOUVEL0004"]', LEO); await p.waitForTimeout(700);
    assert.deepEqual(sets[0], [{ ref: "NOUVEL0004", courier_id: LEO, position: 4 }]);
    assert.match(await p.textContent("#c46-toast"), /Affectation enregistrée/);
    ok("affecter à un livreur qui a déjà livré : seule la nouvelle commande part, numérotée après son historique → enregistré");
    await p.selectOption('[data-assign="NOUVEL0005"]', LEO); await p.waitForTimeout(700);
    assert.deepEqual(sets[1], [{ ref: "NOUVEL0004", courier_id: LEO, position: 4 }, { ref: "NOUVEL0005", courier_id: LEO, position: 5 }]);
    ok("deuxième arrêt ajouté à la suite");
    await p.click('[data-c46="tour-up"][data-ref="NOUVEL0005"]'); await p.waitForTimeout(700);
    assert.deepEqual(sets[2], [{ ref: "NOUVEL0005", courier_id: LEO, position: 4 }, { ref: "NOUVEL0004", courier_id: LEO, position: 5 }]);
    assert.match(await p.textContent("#c46-toast"), /Ordre enregistré/); ok("▲ ▼ : l'ordre change sans toucher aux livraisons terminées");
    assert.match(await p.textContent(".c46-courier-nom small"), /5 courses/); ok("l'historique du livreur garde ses courses passées");
    assert.deepEqual(errs, []); await ctx.close();
  } finally { await b.close(); serveur.close(); }
  console.log("\nTOTAL " + n + " contrôles OK");
})().catch((e) => { console.log("ECHEC —", e.message); process.exit(1); });
