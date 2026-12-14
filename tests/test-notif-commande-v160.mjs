/* V160 : notification Telegram « Nouvelle commande » — exécute le VRAI code de tenant-storefront-api
   (compilé par esbuild) avec une base et Telegram simulés. Usage : node tests/test-notif-commande-v160.mjs */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "notif-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-storefront-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
const q = (data) => { const o = { select: () => o, eq: () => o, gte: () => o, maybeSingle: async () => ({ data }), then: (r) => r({ count: 0, error: null }) }; return o; };
const db = (mode) => ({
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", nom: "G", statut: "active", central_runtime_status: "ready", telegram_mode: "shared", telegram_shared_allowed: true, telegram_chat_id: "12345" })
    : t === "tenant_orders" ? q({ lignes: [{ nom: "Café Alpha", option_nom: "250 g", prix: 12, qte: 2 }, { nom: "Thé <vert>", option_nom: "", prix: 16, qte: 1 }] }) : q(null),
  rpc: async (__n) => __n === "platform_offre_v187" ? { data: "complete", error: null } : ({ data: { ok: true, ref: "REF0000001", statut: "en_cours", total: mode === "meetup" ? 40 : 44.5, frais: mode === "meetup" ? 0 : 4.5, sous_total: 40, remise: 0, remise_avoir: 0 } }),
});
await import(pathToFileURL(out).href);
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const envoyer = async (mode) => {
  globalThis.__db = db(mode); sent.length = 0;
  const body = { slug: "gazier", action: "create-order", idem_key: "a".repeat(30), mode, nom: "Martin", telephone: "0637107719", adresse: "12 rue X", ville: "Nantes",
    articles: [{ id: "p", qte: 1 }], paiement: mode === "envoi" ? "crypto" : "especes" };
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify(body) }));
  assert.equal(r.status, 200); return sent.find((m) => m.chat_id === "12345").text;
};
const m1 = await envoyer("meetup");
assert.match(m1, /• 2 × Café Alpha \(250 g\) — 24,00 €/); assert.match(m1, /• 1 × Thé &lt;vert&gt; — 16,00 €/); ok("tous les articles, quantités et variantes (noms échappés)");
assert.doesNotMatch(m1, /port|Frais/i); ok("retrait : aucune mention de port ni de frais");
const m2 = await envoyer("livraison");
assert.match(m2, /Frais de livraison : 4,50 €/); assert.match(m2, /📍 12 rue X Nantes/); assert.doesNotMatch(m2, /\(port/); ok("livraison : « Frais de livraison » et adresse");
const m3 = await envoyer("envoi");
assert.match(m3, /Frais de port : 4,50 €/); assert.match(m3, /Crypto — paiement à déclarer/); ok("envoi : « Frais de port » et moyen de paiement lisible");
assert.match(m3, /Total : 44,50 €/); ok("total affiché");
console.log(`\nTOTAL ${n} contrôles OK`);
