/* V211 — vitrine d'une boutique dans le bot (bot partagé et bot propre) : VRAI code de telegram-link (esbuild),
   base en mémoire, Telegram simulé.
   Vérifie : lien t.me/<bot>?start=b_<boutique>, accueil + image + menu du commerçant, boutique active par client,
   messages libres relayés à LA bonne boutique uniquement, réponse du commerçant au bon client, formule Complète,
   bot propre limité à sa boutique, relais désactivable, texte échappé, nom de la boutique en tête. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash, webcrypto } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "vit-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/telegram-link/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);

const SECRET = "s".repeat(32), CLE = Buffer.alloc(32, 7).toString("base64");
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "111:PARTAGE",
  TELEGRAM_WEBHOOK_SECRET: SECRET, ADMIN_ORIGIN: "https://shoptavitrine.com", PLATFORM_ENCRYPTION_KEY: CLE };
let handler;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
async function chiffrer(token) {
  const k = await webcrypto.subtle.importKey("raw", Buffer.from(CLE, "base64"), "AES-GCM", false, ["encrypt"]);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(token)));
  return { c: Buffer.from(c).toString("base64"), iv: Buffer.from(iv).toString("base64") };
}
const tok = await chiffrer("222:PROPRE");
const B1 = "11111111-1111-4111-8111-111111111111", B2 = "22222222-2222-4222-8222-222222222222", B3 = "33333333-3333-4333-8333-333333333333", B4 = "44444444-4444-4444-8444-444444444444", B5 = "55555555-5555-4555-8555-555555555555";
const base = { statut: "active", central_runtime_status: "ready", telegram_shared_allowed: true };
const T = {
  platform_boutiques: [
    { id: B1, nom: "Café du Port", slug: "cafe", ...base, telegram_chat_id: "5001", telegram_mode: "shared" },
    { id: B2, nom: "Fleurs", slug: "fleurs", ...base, telegram_chat_id: "5002", telegram_mode: "shared" },
    { id: B3, nom: "Bijoux", slug: "bijoux", ...base, telegram_chat_id: "5003", telegram_mode: "own", telegram_bot_username: "BijouxBot", telegram_token_cipher: tok.c, telegram_token_iv: tok.iv },
    { id: B4, nom: "Pizza Nona", slug: "pizza", ...base, telegram_chat_id: "5004", telegram_mode: "shared" },
    { id: B5, nom: "Calme", slug: "calme", ...base, telegram_chat_id: "5005", telegram_mode: "shared" },
  ],
  tenant_orders: [],
  tenant_settings: [
    { boutique_id: B1, donnees: { nom: "Café du Port", contact: [{ cle: "whatsapp", valeur: "06 12 34 56 78" }, { cle: "phone", valeur: "04 91 00 00 00" }],
      bot: { accueil: "Bienvenue au <Café> ☕", image: { path: "b1/catalog/x.jpg", url: "https://x.supabase.co/storage/v1/object/public/m/b1/catalog/x.jpg" },
        menu: [{ type: "boutique" }, { type: "suivi" }, { type: "texte", libelle: "🕘 Horaires", texte: "Ouvert 7 h – 19 h <b>sauf</b> lundi" }, { type: "whatsapp" }, { type: "telephone" }] } } },
    { boutique_id: B3, donnees: { nom: "Bijoux", bot: { accueil: "Bienvenue chez Bijoux ✨" } } },
    { boutique_id: B4, donnees: { nom: "Pizza Nona" } },
    { boutique_id: B5, donnees: { nom: "Calme", bot: { relais: false } } },
  ],
  platform_telegram_links: [], platform_bot_sessions: [], platform_bot_clients: [], platform_bot_relais: [],
};
const offres = { [B1]: "complete", [B2]: "essentielle", [B3]: "complete", [B4]: "complete", [B5]: "complete" };

function requete(table) {
  const lignes = () => T[table] ?? [];
  const filtres = []; let ordre = null, lim = null, patch = null, compter = false, tete = false;
  const o = {
    select: (_c, opts) => { if (opts?.count) compter = true; if (opts?.head) tete = true; return o; },
    eq: (k, v) => { filtres.push((r) => String(r[k]) === String(v)); return o; },
    in: (k, vs) => { filtres.push((r) => vs.map(String).includes(String(r[k]))); return o; },
    gte: (k, v) => { filtres.push((r) => String(r[k]) >= String(v)); return o; },
    gt: (k, v) => { filtres.push((r) => String(r[k]) > String(v)); return o; },
    is: (k, v) => { filtres.push((r) => (r[k] ?? null) === v); return o; },
    order: (k, opt) => { ordre = [k, opt?.ascending !== false]; return o; },
    range: () => o, limit: (x) => { lim = x; return o; },
    update: (p) => { patch = p; return o; },
    insert: async (v) => { for (const x of [].concat(v)) lignes().push({ id: lignes().length + 1, cree_le: new Date().toISOString(), ...x }); return { error: null }; },
    upsert: async (x) => {
      const cles = table === "platform_bot_sessions" ? ["bot_key", "telegram_user_id"] : ["bot_key", "telegram_user_id", "boutique_id"];
      const l = lignes().find((r) => cles.every((k) => String(r[k]) === String(x[k])));
      if (l) Object.assign(l, x); else lignes().push({ ...x }); return { error: null };
    },
    async exec() {
      let r = lignes().filter((x) => filtres.every((f) => f(x)));
      if (patch) r.forEach((x) => Object.assign(x, patch));
      const count = r.length;
      if (ordre) r = [...r].sort((a, b) => (a[ordre[0]] < b[ordre[0]] ? -1 : 1) * (ordre[1] ? 1 : -1));
      if (lim) r = r.slice(0, lim);
      return { data: tete ? null : r, count: compter ? count : null, error: null };
    },
    maybeSingle: async () => { const x = await o.exec(); return { data: x.data?.[0] ?? null, error: null }; },
    single: async () => { const x = await o.exec(); return { data: x.data?.[0] ?? null, error: null }; },
    then: (res, rej) => o.exec().then(res, rej),
  };
  return o;
}
globalThis.__db = { from: requete, rpc: async (f, a) => ({ data: f === "platform_offre_v187" ? offres[a.p_boutique_id] ?? "aucune" : null, error: null }) };

let envois = [], mid = 1000;
globalThis.fetch = async (u, o = {}) => {
  const m = /bot([^/]+)\/(\w+)$/.exec(String(u)); const corps = o.body ? JSON.parse(o.body) : {};
  envois.push({ token: m?.[1], methode: m?.[2], ...corps });
  return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: ++mid } }) };
};
await import(pathToFileURL(out).href);

const cleP = sha("webhook:" + SECRET), cleB3 = sha("own:" + B3 + ":" + SECRET);
const appel = async (update, { b = "", cle = cleP } = {}) => {
  envois = [];
  const r = await handler(new Request("https://x.supabase.co/functions/v1/telegram-link" + (b ? "?b=" + b : ""), {
    method: "POST", headers: { "x-telegram-bot-api-secret-token": cle, "Content-Type": "application/json" }, body: JSON.stringify(update),
  }));
  assert.equal(r.status, 200);
};
const msg = (chat, t, extra = {}) => ({ message: { message_id: ++mid, chat: { id: Number(chat), type: "private" }, from: { id: Number(chat), first_name: "Léa", username: "lea_m" }, text: t, ...extra } });
const bouton = (chat, data) => ({ callback_query: { id: "q", from: { id: Number(chat) }, data, message: { chat: { id: Number(chat), type: "private" } } } });
const vers = (chat) => envois.filter((e) => String(e.chat_id) === String(chat) && /^(sendMessage|sendPhoto|copyMessage)$/.test(e.methode));
const corps = (e) => e.text ?? e.caption ?? "";
const boutons = (e) => (e?.reply_markup?.inline_keyboard ?? []).flat();
let n = 0; const ok = (m) => { n++; console.log("OK —", m); };
const CLIENT = 9001, CLIENT2 = 9002;

/* 1. Vitrine du Café sur le bot partagé */
await appel(msg(CLIENT, "/start b_cafe"));
let e = vers(CLIENT).at(-1);
assert.equal(e.methode, "sendPhoto"); assert.equal(e.token, "111:PARTAGE");
assert.equal(e.photo, "https://x.supabase.co/storage/v1/object/public/m/b1/catalog/x.jpg");
assert.match(corps(e), /🏪 <b>Café du Port<\/b>/); assert.match(corps(e), /Bienvenue au &lt;Café&gt; ☕/);
assert.match(corps(e), /<code>9001<\/code>/); assert.match(corps(e), /transmis directement à la boutique/);
ok("lien b_cafe : image, accueil du commerçant (échappé), identifiant du client, invitation à écrire");
let bs = boutons(e);
assert.equal(bs[0].web_app.url, "https://shoptavitrine.com/index.html?boutique=cafe");
assert.ok(bs.some((b) => b.url === "https://shoptavitrine.com/index.html?boutique=cafe#suivi"));
assert.ok(bs.some((b) => b.text === "🕘 Horaires" && b.callback_data === `vt:${B1}:2`));
assert.ok(bs.some((b) => b.url === "https://wa.me/33612345678"));
assert.ok(bs.some((b) => b.callback_data === `vp:${B1}`));
assert.ok(!bs.some((b) => b.callback_data === "vl"));
ok("menu du commerçant : boutique en mini app, suivi, texte, WhatsApp, téléphone (pas de « Mes boutiques » avec une seule boutique)");
assert.equal(T.platform_bot_sessions.find((s) => s.telegram_user_id === "9001").boutique_id, B1); ok("le Café devient la boutique active de ce client");

/* 2. Boutons texte et téléphone */
await appel(bouton(CLIENT, `vt:${B1}:2`));
e = vers(CLIENT).at(-1); assert.match(corps(e), /<b>🕘 Horaires<\/b>\n\nOuvert 7 h – 19 h &lt;b&gt;sauf&lt;\/b&gt; lundi/);
assert.equal(boutons(e)[0].callback_data, "vb:cafe"); ok("bouton texte : le texte du commerçant (échappé) avec retour à la boutique");
await appel(bouton(CLIENT, `vp:${B1}`)); assert.match(corps(vers(CLIENT).at(-1)), /<code>04 91 00 00 00<\/code>/); ok("bouton téléphone : numéro des coordonnées");
await appel(bouton(CLIENT, `vt:${B2}:0`)); assert.match(corps(vers(CLIENT).at(-1)), /plus disponible/); ok("bouton d'une boutique hors formule Complète : refusé");

/* 3. Relais client → Café */
await appel(msg(CLIENT, "Bonjour, vous livrez à <b>Endoume</b> ?"));
let m1 = vers(5001).at(-1);
assert.ok(m1, "message reçu par le Café"); assert.equal(m1.token, "111:PARTAGE");
assert.match(corps(m1), /💬 <b>Léa<\/b> \(@lea_m\) · client de <b>Café du Port<\/b>/); assert.match(corps(m1), /vous livrez à &lt;b&gt;Endoume&lt;\/b&gt; \?/);
assert.equal(vers(5004).length, 0); ok("message libre : transmis au Café seulement, texte échappé, nom et pseudo du client");
assert.match(corps(vers(CLIENT).at(-1)), /Message transmis à <b>Café du Port<\/b>/);
await appel(msg(CLIENT, "Merci !")); assert.equal(vers(CLIENT).length, 0); assert.equal(vers(5001).length, 1);
ok("confirmation au client au premier message seulement, pas à chaque message");
const relaiCafe = T.platform_bot_relais.find((r) => r.marchand_chat === "5001");
assert.equal(relaiCafe.client_chat, "9001"); assert.equal(relaiCafe.boutique_id, B1);

/* 4. Deuxième boutique : isolation */
await appel(msg(CLIENT, "/start b_pizza"));
e = vers(CLIENT).at(-1); assert.equal(e.methode, "sendMessage"); assert.match(corps(e), /🏪 <b>Pizza Nona<\/b>/);
assert.ok(boutons(e).some((b) => b.callback_data === "vl")); ok("deuxième boutique ouverte : sa vitrine (sans image) et le bouton « 🔁 Mes boutiques »");
await appel(msg(CLIENT, "Une margherita svp"));
assert.equal(vers(5004).length, 1); assert.equal(vers(5001).length, 0); ok("le message suivant part chez Pizza Nona, jamais chez le Café");
await appel(bouton(CLIENT, "vl"));
e = vers(CLIENT).at(-1); assert.deepEqual(boutons(e).map((b) => b.callback_data).sort(), ["vb:cafe", "vb:pizza"]); ok("« Mes boutiques » liste ses deux boutiques");

/* 5. Le Café répond en citant : la réponse va au bon client, et le Café redevient actif */
await appel(msg(5001, "Oui, livraison offerte dès 20 €", { reply_to_message: { message_id: relaiCafe.marchand_message_id } }));
e = vers(CLIENT).at(-1); assert.equal(e.token, "111:PARTAGE");
assert.match(corps(e), /💬 <b>Café du Port<\/b> :\n\nOui, livraison offerte dès 20 €/); assert.match(corps(vers(5001).at(-1)), /Réponse envoyée/);
assert.equal(T.platform_bot_sessions.find((s) => s.telegram_user_id === "9001").boutique_id, B1);
ok("réponse du commerçant (en citant) : envoyée au client avec le nom de la boutique, le Café redevient la boutique active");
await appel(msg(CLIENT, "Parfait")); assert.equal(vers(5001).length, 1); assert.equal(vers(5004).length, 0); ok("la suite de la conversation repart au Café");

/* 6. Une autre boutique ne peut pas répondre à la place du Café */
await appel(msg(5004, "Je réponds à la place", { reply_to_message: { message_id: relaiCafe.marchand_message_id } }));
assert.equal(vers(CLIENT).length, 0); ok("citer un message relayé d'une autre boutique : rien n'est envoyé au client");

/* 7. Formule et relais désactivé */
await appel(msg(CLIENT2, "/start b_fleurs")); assert.match(corps(vers(CLIENT2).at(-1)), /pas disponible/); ok("boutique hors formule Complète : pas de vitrine");
await appel(msg(CLIENT2, "/start b_calme")); assert.doesNotMatch(corps(vers(CLIENT2).at(-1)), /transmis directement/);
await appel(msg(CLIENT2, "Allô ?")); assert.equal(vers(5005).length, 0); assert.match(corps(vers(CLIENT2).at(-1)), /ne reçoit pas de messages ici/);
ok("relais désactivé par le commerçant : rien n'est transmis, le client est prévenu");

/* 8. Boutique en bot propre ouverte depuis le bot partagé : renvoi vers son bot */
await appel(msg(CLIENT2, "/start b_bijoux"));
e = vers(CLIENT2).at(-1); assert.equal(boutons(e)[0].url, "https://t.me/BijouxBot?start=b_bijoux"); ok("boutique avec son propre bot : le bot partagé renvoie vers lui");

/* 9. Bot propre */
await appel(msg(CLIENT2, "/start"), { b: B3, cle: cleB3 });
e = vers(CLIENT2).at(-1); assert.equal(e.token, "222:PROPRE"); assert.match(corps(e), /Bienvenue chez Bijoux ✨/); ok("bot propre : « /start » montre la vitrine de SA boutique");
await appel(msg(CLIENT2, "/start b_cafe"), { b: B3, cle: cleB3 }); assert.match(corps(vers(CLIENT2).at(-1)), /pas disponible/); ok("bot propre : impossible d'ouvrir une autre boutique");
await appel(msg(CLIENT2, "Bague taille 52 ?"), { b: B3, cle: cleB3 });
e = vers(5003).at(-1); assert.equal(e.token, "222:PROPRE"); assert.match(corps(e), /Bague taille 52 \?/);
assert.equal(T.platform_bot_relais.at(-1).bot_key, B3); ok("bot propre : message relayé au commerçant par son bot");
const relaiB = T.platform_bot_relais.at(-1);
await appel(msg(5003, "Oui, en stock", { reply_to_message: { message_id: relaiB.marchand_message_id } }), { b: B3, cle: cleB3 });
assert.match(corps(vers(CLIENT2).at(-1)), /Oui, en stock/); ok("bot propre : réponse du commerçant au client");
await appel(msg(5003, "Pas pour toi", { reply_to_message: { message_id: relaiB.marchand_message_id } }));
assert.equal(vers(CLIENT2).length, 0); ok("un relais du bot propre n'est pas utilisable depuis le bot partagé");

/* 10. Photo du client : copiée chez le commerçant */
await appel({ message: { message_id: ++mid, chat: { id: CLIENT, type: "private" }, from: { id: CLIENT, first_name: "Léa" }, photo: [{ file_id: "f" }] } });
assert.ok(vers(5001).some((x) => x.methode === "copyMessage" && String(x.from_chat_id) === String(CLIENT))); ok("photo du client : transmise au commerçant");

/* 11. Commerçant : ses messages ne sont jamais relayés comme ceux d'un client */
await appel(msg(5001, "/start b_pizza")); await appel(msg(5001, "test interne"));
assert.equal(vers(5004).length, 0); ok("le commerçant lié n'est pas traité comme un client (aucun relais)");

console.log(`\n${n} vérifications V211 réussies.`);
