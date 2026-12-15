/* V211 — bot ShopTavitrine (shopvitrine-bot) : quels messages partent vers la gestion/vitrine des boutiques (telegram-link)
   et lesquels restent à la présentation ShopTavitrine. VRAI code (esbuild), base en mémoire, Telegram simulé. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const dossier = mkdtempSync(path.join(tmpdir(), "svb-")), out = path.join(dossier, "fn.mjs"), src = path.join(dossier, "index.ts");
const stub = path.join(ICI, "notif/stub-react.mjs");
// Les imports par adresse web (images du captcha) sont remplacés par un module vide : seul le routage est testé.
writeFileSync(src, readFileSync(path.join(ICI, "..", "supabase/functions/shopvitrine-bot/index.ts"), "utf8")
  .replace(/"https:\/\/esm\.sh\/react@[^"]+"/, JSON.stringify(stub)).replace(/"https:\/\/deno\.land\/x\/og_edge\/mod\.ts"/, JSON.stringify(stub)));
execFileSync(ESB, [src, "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=error"]);
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", SHOPVITRINE_BOT_TOKEN: "111:PARTAGE", TELEGRAM_SHARED_TOKEN: "111:PARTAGE",
  SHOPVITRINE_WEBHOOK_SECRET: "w".repeat(32), TELEGRAM_WEBHOOK_SECRET: "s".repeat(32) };
let handler;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const B1 = "11111111-1111-4111-8111-111111111111";
const T = {
  platform_boutiques: [{ id: B1, slug: "cafe", telegram_chat_id: "5001", telegram_mode: "shared" }],
  platform_bot_sessions: [{ bot_key: "shared", telegram_user_id: 9001, boutique_id: B1, etape: "verif_video", commande_id: B1, maj_le: new Date().toISOString() },
    { bot_key: "shared", telegram_user_id: 9003, boutique_id: B1, maj_le: new Date(Date.now() - 40 * 864e5).toISOString() }],
  platform_bot_relais: [{ id: 1, bot_key: "shared", marchand_chat: "7777", marchand_message_id: 55, client_chat: "9001", boutique_id: B1 }],
  shopvitrine_bot_users: [],
};
function requete(table) {
  const filtres = []; let patch = null;
  const o = {
    select: () => o, eq: (k, v) => { filtres.push((r) => String(r[k]) === String(v)); return o; }, limit: () => o, order: () => o,
    update: (p) => { patch = p; return o; }, upsert: async () => ({ error: null }), insert: async () => ({ error: null }),
    async exec() { const r = (T[table] ?? []).filter((x) => filtres.every((f) => f(x))); if (patch) r.forEach((x) => Object.assign(x, patch)); return { data: r, error: null }; },
    maybeSingle: async () => ({ data: (await o.exec()).data[0] ?? null, error: null }),
    then: (a, b) => o.exec().then(a, b),
  };
  return o;
}
globalThis.__db = { from: requete, rpc: async () => ({ data: null, error: null }) };
let vers = [];
globalThis.fetch = async (u, o = {}) => { vers.push(String(u)); return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }), text: async () => "ok" }; };
await import(pathToFileURL(out).href);
const appel = async (update) => {
  vers = [];
  await handler(new Request("https://x.supabase.co/functions/v1/shopvitrine-bot", { method: "POST", headers: { "x-telegram-bot-api-secret-token": sha("webhook:" + "w".repeat(32)) }, body: JSON.stringify(update) }));
  return vers.some((u) => u.endsWith("/functions/v1/telegram-link"));
};
const msg = (chat, text, extra = {}) => ({ message: { message_id: 9, chat: { id: chat, type: "private" }, from: { id: chat }, text, ...extra } });
const cb = (chat, data) => ({ callback_query: { id: "q", from: { id: chat }, data, message: { message_id: 3, chat: { id: chat, type: "private" } } } });
let n = 0; const ok = (m) => { n++; console.log("OK —", m); };

assert.equal(await appel(msg(9002, "/start b_cafe")), true); ok("lien d'une boutique (/start b_cafe) → vitrine de la boutique");
assert.equal(await appel(cb(9002, "vb:cafe")), true); assert.equal(await appel(cb(9002, `vt:${B1}:2`)), true); assert.equal(await appel(cb(9002, "vl")), true);
ok("boutons de la vitrine → vitrine de la boutique");
assert.equal(await appel(msg(9002, "/start v_K7P2Q9XW3M_cafe")), true); assert.equal(await appel(cb(9002, "kx")), true);
assert.equal(await appel(cb(5001, `kv:${B1}:1`)), true); ok("vérification d'identité (lien, Annuler, décision du commerçant) → bot de la boutique");
assert.equal(await appel(msg(9002, "/start s_K7P2Q9XW3M_cafe")), true); assert.equal(await appel(cb(9002, "vm")), true);
ok("V213 : « Activer le suivi Telegram » et « Mes commandes » → bot de la boutique");
assert.equal(await appel(cb(9002, "devis")), false); ok("boutons de la présentation ShopTavitrine : restent à la présentation");
assert.equal(await appel(msg(9001, "Bonjour")), true); ok("message libre d'un client avec une boutique active → relayé à la boutique");
assert.equal(await appel(msg(9002, "Bonjour")), false); ok("sans boutique active → présentation ShopTavitrine");
assert.equal(await appel(msg(9003, "Bonjour")), false); ok("boutique active depuis plus de 30 jours → présentation");
assert.equal(await appel(msg(9001, "/aide")), false); ok("une commande « / » n'est jamais relayée");
assert.equal(await appel(msg(7777, "Réponse", { reply_to_message: { message_id: 55 } })), true); ok("réponse d'un commerçant à un message relayé → relais");
assert.equal(await appel(msg(7777, "Autre", { reply_to_message: { message_id: 56 } })), false); ok("citation d'un autre message : présentation");
await appel(msg(9001, "/start"));
assert.equal(T.platform_bot_sessions.find((s) => s.telegram_user_id === 9001).boutique_id, null);
assert.equal(T.platform_bot_sessions.find((s) => s.telegram_user_id === 9001).etape, null);
assert.equal(await appel(msg(9001, "Je veux un devis")), false); ok("« /start » seul : retour à la présentation, la boutique n'est plus active");
assert.equal(await appel(msg(5001, "/start")), true); ok("« /start » d'un commerçant lié : toujours envoyé à sa gestion");
console.log(`\n${n} vérifications V211 (routage) réussies.`);
