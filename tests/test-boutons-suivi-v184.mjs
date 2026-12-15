/* V184 : boutons sous les messages Telegram — exécute le VRAI code de tenant-storefront-api (compilé par esbuild)
   avec une base et Telegram simulés. Usage : node tests/test-boutons-suivi-v184.mjs */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "suivi-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-storefront-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://shoptavitrine.com", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = []; let refuserBoutons = false;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => {
  const b = JSON.parse(o.body);
  if (refuserBoutons && b.reply_markup) return { ok: false };
  sent.push(b); return { ok: true };
};
const ID = "11111111-2222-3333-4444-555555555555";
const q = (data) => { const o = { select: () => o, eq: () => o, gte: () => o, maybeSingle: async () => ({ data }), then: (r) => r({ count: 0, error: null }) }; return o; };
const db = (modeBot) => ({
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", nom: "G", statut: "active", central_runtime_status: "ready", telegram_mode: modeBot, telegram_shared_allowed: true, telegram_chat_id: "12345", telegram_active: false })
    : t === "tenant_orders" ? q({ id: ID, lignes: [{ nom: "Café", option_nom: "", prix: 12, qte: 1 }] }) : q(null),
  rpc: async (__n) => __n === "platform_offre_v187" ? { data: "complete", error: null } : ({ data: { ok: true, ref: "STV-ABC123", statut: "en_cours", total: 12, frais: 0, sous_total: 12, remise: 0, remise_avoir: 0 } }),
});
await import(pathToFileURL(out).href);
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const commander = async (modeBot) => {
  globalThis.__db = db(modeBot); sent.length = 0;
  const body = { slug: "gazier", action: "create-order", idem_key: "b".repeat(30), mode: "meetup", nom: "Martin", telephone: "0637107719",
    articles: [{ id: "p", qte: 1 }], paiement: "especes", contact: "telegram", contactValeur: "987654321" };
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://shoptavitrine.com" }, body: JSON.stringify(body) }));
  assert.equal(r.status, 200);
  return { owner: sent.find((m) => m.chat_id === "12345"), client: sent.find((m) => m.chat_id === "987654321") };
};
const a = await commander("shared");
const kb = a.owner.reply_markup.inline_keyboard.flat();
assert.ok(kb.some((b) => b.callback_data === "o:" + ID)); ok("commerçant (bot partagé) : bouton « Voir et traiter » relié à la commande");
assert.ok(kb.some((b) => (b.url || (b.web_app && b.web_app.url)) === "https://shoptavitrine.com/gestion.html?boutique=gazier")); ok("commerçant : bouton « Ouvrir mon tableau de bord »");
const kc = a.client.reply_markup.inline_keyboard.flat();
assert.equal(kc[0].url, "https://shoptavitrine.com/index.html?boutique=gazier&ref=STV-ABC123#suivi"); ok("client : bouton « Suivre ma commande » avec la référence");
assert.match(a.client.text, /Commande STV-ABC123 reçue/); ok("client : texte inchangé");
const b = await commander("none");
assert.equal(b.owner, undefined); ok("boutique sans bot : aucun envoi (comportement inchangé)");
refuserBoutons = true;
const c = await commander("shared");
assert.ok(c.owner && !c.owner.reply_markup && c.client && !c.client.reply_markup); ok("boutons refusés par Telegram : les messages partent quand même, sans boutons");
console.log(`\nTOTAL ${n} contrôles OK`);
