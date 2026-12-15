/* V188 — bot de suivi des commandes : VRAI code de telegram-link (esbuild), base en mémoire, Telegram simulé.
   Vérifie : isolation entre boutiques (bot partagé et bot propre), formule Complète obligatoire, clé propre à chaque bot,
   tableau de bord, listes par étape avec pages, recherche par référence, avancer / revenir, messages réglés par le commerçant,
   étape en silence, accueil des clients (jamais de commande montrée). */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash, webcrypto } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "bot-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/telegram-link/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);

const SECRET = "s".repeat(32);
const CLE = Buffer.alloc(32, 7).toString("base64");
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "111:PARTAGE",
  TELEGRAM_WEBHOOK_SECRET: SECRET, ADMIN_ORIGIN: "https://shoptavitrine.com", PLATFORM_ENCRYPTION_KEY: CLE };
let handler;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");

/* ---------- Base en mémoire ---------- */
const B1 = "11111111-1111-4111-8111-111111111111", B2 = "22222222-2222-4222-8222-222222222222", B3 = "33333333-3333-4333-8333-333333333333";
async function chiffrer(token) {
  const k = await webcrypto.subtle.importKey("raw", Buffer.from(CLE, "base64"), "AES-GCM", false, ["encrypt"]);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(token)));
  return { c: Buffer.from(c).toString("base64"), iv: Buffer.from(iv).toString("base64") };
}
const tok = await chiffrer("222:PROPRE");
const T = {
  platform_boutiques: [
    { id: B1, nom: "Café du Port", slug: "cafe", statut: "active", central_runtime_status: "ready", telegram_chat_id: "5001", telegram_mode: "shared", telegram_shared_allowed: true },
    { id: B2, nom: "Fleurs", slug: "fleurs", statut: "active", central_runtime_status: "ready", telegram_chat_id: "5002", telegram_mode: "shared", telegram_shared_allowed: true },
    { id: B3, nom: "Bijoux", slug: "bijoux", statut: "active", central_runtime_status: "ready", telegram_chat_id: "5003", telegram_mode: "own",
      telegram_shared_allowed: true, telegram_token_cipher: tok.c, telegram_token_iv: tok.iv },
  ],
  tenant_orders: [],
  tenant_settings: [{ boutique_id: B1, donnees: { nom: "Café du Port", bot: { messages: { preparee: "Coucou {client}, ta commande {ref} t'attend <b>!</b>" }, muets: ["livree"], signature: "— Le Café" } } },
    { boutique_id: B3, donnees: { nom: "Bijoux", bot: { accueil: "Bienvenue chez Bijoux ✨" } } }],
  platform_telegram_links: [],
};
const offres = { [B1]: "complete", [B2]: "essentielle", [B3]: "complete" };
let n = 0;
const ajoute = (bid, statut, nom = "Léa Martin", extra = {}) => {
  n++; const o = { id: `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`, boutique_id: bid, ref: `REF${String(n).padStart(3, "0")}X1`, statut,
    client: { nom, tel: "0612345678", mode: "livraison", adresse: "8 rue Cade", ville: "Marseille", contact_canal: "telegram", contact_valeur: "90001" },
    lignes: [{ qte: 2, nom: "Café" }], totaux: { total: 12.5 }, cree_le: new Date(Date.now() - (100 - n) * 60000).toISOString(), ...extra };
  T.tenant_orders.push(o); return o;
};
for (let i = 0; i < 11; i++) ajoute(B1, "en_cours");
const oC = ajoute(B1, "confirmee"); const oP = ajoute(B1, "preparee"); ajoute(B1, "expediee");
const oAutre = ajoute(B2, "en_cours", "Autre Client");
const oBijou = ajoute(B3, "en_cours", "Zoé Bijou");

function requete(table) {
  let lignes = () => T[table] ?? [];
  const filtres = []; let ordre = null, plage = null, lim = null, patch = null, compter = false;
  const o = {
    select: (_c, opts) => { if (opts?.count) compter = true; return o; },
    eq: (k, v) => { filtres.push((r) => String(r[k]) === String(v)); return o; },
    in: (k, vs) => { filtres.push((r) => vs.map(String).includes(String(r[k]))); return o; },
    gte: (k, v) => { filtres.push((r) => String(r[k]) >= String(v)); return o; },
    gt: (k, v) => { filtres.push((r) => String(r[k]) > String(v)); return o; },
    is: (k, v) => { filtres.push((r) => (r[k] ?? null) === v); return o; },
    order: (k, opt) => { ordre = [k, opt?.ascending !== false]; return o; },
    range: (a, b) => { plage = [a, b]; return o; },
    limit: (x) => { lim = x; return o; },
    update: (p) => { patch = p; return o; },
    async exec() {
      let r = lignes().filter((x) => filtres.every((f) => f(x)));
      if (patch) { r.forEach((x) => Object.assign(x, patch)); }
      const count = r.length;
      if (ordre) r = [...r].sort((a, b) => (a[ordre[0]] < b[ordre[0]] ? -1 : 1) * (ordre[1] ? 1 : -1));
      if (plage) r = r.slice(plage[0], plage[1] + 1);
      if (lim) r = r.slice(0, lim);
      return { data: r, count: compter ? count : null, error: null };
    },
    maybeSingle: async () => { const x = await o.exec(); return { data: x.data[0] ?? null, error: null }; },
    single: async () => { const x = await o.exec(); return { data: x.data[0] ?? null, error: null }; },
    then: (res, rej) => o.exec().then(res, rej),
  };
  return o;
}
globalThis.__db = {
  from: requete,
  rpc: async (f, a) => {
    if (f === "platform_offre_v187") return { data: offres[a.p_boutique_id] ?? "aucune", error: null };
    if (f === "tenant_business_order_set_status_atomic_v99") {
      const o = T.tenant_orders.find((x) => x.id === a.p_order_id && x.boutique_id === a.p_boutique_id);
      if (!o) return { data: { reason: "not_found" }, error: null };
      o.statut = a.p_new_status; return { data: { item: o }, error: null };
    }
    return { data: null, error: null };
  },
};

/* ---------- Telegram simulé ---------- */
let envois = [];
globalThis.fetch = async (u, o = {}) => {
  const m = /bot([^/]+)\/(\w+)$/.exec(String(u)); const corps = o.body ? JSON.parse(o.body) : {};
  envois.push({ token: m?.[1], methode: m?.[2], ...corps });
  return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }) };
};
await import(pathToFileURL(out).href);
const messages = () => envois.filter((e) => e.methode === "sendMessage");
const dernier = () => messages().at(-1);
const boutons = (m) => (m?.reply_markup?.inline_keyboard ?? []).flat();
const cleP = sha("webhook:" + SECRET);
const appel = async (update, { b = "", cle = cleP } = {}) => {
  envois = [];
  const r = await handler(new Request("https://x.supabase.co/functions/v1/telegram-link" + (b ? "?b=" + b : ""), {
    method: "POST", headers: { "x-telegram-bot-api-secret-token": cle, "Content-Type": "application/json" }, body: JSON.stringify(update),
  }));
  return r.status;
};
const texte = (chat, t) => ({ message: { chat: { id: Number(chat), type: "private" }, from: { id: Number(chat) }, text: t } });
const bouton = (chat, data) => ({ callback_query: { id: "q", from: { id: Number(chat) }, data, message: { chat: { id: Number(chat), type: "private" } } } });
const ok = (m) => console.log("OK —", m);

/* 1. Clés */
assert.equal(await appel(texte(5001, "/commandes"), { cle: "mauvaise" }), 401);
assert.equal(await appel(texte(5003, "/commandes"), { b: B3, cle: cleP }), 401);
assert.equal(await appel(texte(5003, "/commandes"), { b: B3, cle: sha("own:" + B1 + ":" + SECRET) }), 401);
ok("clés : bot partagé avec sa clé, bot propre seulement avec la clé de SA boutique (une autre boutique refusée)");

/* 2. Tableau de bord */
await appel(texte(5001, "📋 Commandes"));
let m = dernier();
assert.equal(m.token, "111:PARTAGE");
assert.match(m.text, /Café du Port/); assert.match(m.text, /Nouvelles : <b>11<\/b>/); assert.match(m.text, /À préparer : <b>1<\/b>/);
assert.ok(boutons(m).some((b) => b.callback_data === "f:n:0" && /11/.test(b.text)));
assert.ok(boutons(m).some((b) => (b.url || (b.web_app && b.web_app.url)) === "https://shoptavitrine.com/gestion.html?boutique=cafe"));
ok("tableau de bord : compte par étape, boutons par catégorie, accès direct à la gestion de la boutique");

/* 3. Liste paginée + isolation */
await appel(bouton(5001, "f:n:0")); m = dernier();
assert.equal(boutons(m).filter((b) => /^o:/.test(b.callback_data ?? "")).length, 8);
assert.ok(boutons(m).some((b) => b.callback_data === "f:n:1")); assert.match(m.text, /11 commandes · page 1\/2/);
await appel(bouton(5001, "f:n:1")); m = dernier();
assert.equal(boutons(m).filter((b) => /^o:/.test(b.callback_data ?? "")).length, 3);
assert.ok(!JSON.stringify(m).includes(oAutre.ref));
ok("liste par étape : 8 par page, pages suivantes/précédentes, jamais une commande d'une autre boutique");

/* 4. Une autre boutique ne peut ni voir ni modifier */
await appel(bouton(5001, `o:${oAutre.id}`)); assert.match(dernier().text, /introuvable/);
await appel(bouton(5001, `s:${oAutre.id}:c`)); assert.equal(oAutre.statut, "en_cours");
await appel(texte(5001, oAutre.ref)); assert.match(dernier().text, /Aucune commande/);
ok("isolation : commande d'une autre boutique introuvable, non modifiable, absente de la recherche");

/* 5. Formule Essentielle : pas de gestion par le bot */
await appel(texte(5002, "/commandes")); m = dernier();
// V213 : « /commandes » d'un non-commerçant montre SES commandes de client (aucune gestion de boutique).
assert.ok(!/Nouvelles/.test(m.text)); assert.match(m.text, /Aucune commande suivie sur ce Telegram/);
await appel(texte(5002, "/start")); assert.match(dernier().text, /Votre identifiant Telegram : <code>5002<\/code>/);
ok("formule Essentielle : le bot ne gère pas les commandes (accueil, et ses commandes de client)");

/* 6. Fiche, avancer avec message réglé, revenir */
await appel(texte(5001, oP.ref.toLowerCase())); m = dernier();
assert.match(m.text, new RegExp("Commande " + oP.ref)); assert.ok(boutons(m).some((b) => /^⏩/.test(b.text)));
assert.ok(boutons(m).some((b) => b.url?.startsWith("https://www.google.com/maps/dir/")));
assert.ok(boutons(m).some((b) => b.callback_data === "f:p:0"));
await appel(bouton(5001, `b:${oP.id}:c`));
assert.equal(oP.statut, "confirmee");
await appel(bouton(5001, `s:${oP.id}:p`));
assert.equal(oP.statut, "preparee");
const client = messages().find((x) => x.chat_id === "90001");
assert.equal(client.text, "🏪 <b>Café du Port</b>\nCoucou Léa, ta commande " + oP.ref + " t'attend &lt;b&gt;!&lt;/b&gt;\nCommande <code>" + oP.ref + "</code>\n\n— Le Café"); // V211 : nom de la boutique en tête sur le bot partagé
assert.match(dernier().text, /Client prévenu sur Telegram/);
ok("fiche : avancer ⏩ / revenir ↩️, itinéraire, retour à la liste ; message réglé par le commerçant (variables, signature, HTML neutralisé)");

/* 7. Étape en silence */
oP.statut = "expediee";
await appel(bouton(5001, `s:${oP.id}:l`));
assert.equal(oP.statut, "livree"); assert.ok(!messages().some((x) => x.chat_id === "90001"));
assert.match(dernier().text, /Client non prévenu \(étape réglée en silence/);
ok("étape réglée en silence : enregistrée, client non prévenu, le commerçant en est informé");

/* 8. Aujourd'hui */
await appel(texte(5001, "📊 Aujourd'hui")); m = dernier();
assert.match(m.text, /Commandes reçues : <b>\d+<\/b>/); assert.match(m.text, /Chiffre d'affaires/);
ok("📊 Aujourd'hui : commandes, chiffre d'affaires, panier moyen, livrées, annulées");

/* 9. Bot propre */
await appel(texte(5003, "/commandes"), { b: B3, cle: sha("own:" + B3 + ":" + SECRET) }); m = dernier();
assert.equal(m.token, "222:PROPRE"); assert.match(m.text, /Bijoux/); assert.match(m.text, /Nouvelles : <b>1<\/b>/);
await appel(bouton(5003, `o:${oC.id}`), { b: B3, cle: sha("own:" + B3 + ":" + SECRET) }); assert.match(dernier().text, /introuvable/);
await appel(texte(5001, "/commandes"), { b: B3, cle: sha("own:" + B3 + ":" + SECRET) }); m = dernier();
assert.ok(!/Nouvelles/.test(m.text)); assert.match(m.text, /Bienvenue chez Bijoux ✨/);
ok("bot propre : son token chiffré, SA boutique seulement ; un autre compte n'y voit que l'accueil de la boutique");

/* 10. Liaison du bot propre par code (code d'une autre boutique refusé) */
T.platform_telegram_links.push({ code_hash: sha("ABCDEF1234"), boutique_id: B1, used_at: null, expires_at: new Date(Date.now() + 600000).toISOString() });
await appel(texte(7777, "/start ABCDEF1234"), { b: B3, cle: sha("own:" + B3 + ":" + SECRET) });
assert.match(dernier().text, /invalide ou expiré/); assert.equal(T.platform_boutiques[0].telegram_chat_id, "5001");
T.platform_telegram_links.push({ code_hash: sha("1234ABCDEF"), boutique_id: B3, used_at: null, expires_at: new Date(Date.now() + 600000).toISOString() });
await appel(texte(7777, "/start 1234ABCDEF"), { b: B3, cle: sha("own:" + B3 + ":" + SECRET) });
assert.equal(T.platform_boutiques[2].telegram_chat_id, "7777");
assert.ok(messages().some((x) => x.reply_markup?.keyboard?.flat().some((k) => k.text === "🆕 Nouvelles")));
ok("liaison : un bot propre n'accepte que les codes de SA boutique ; menu 📋 🆕 📊 🔎 installé");

/* 11. Groupe : pas de gestion */
envois = [];
await handler(new Request("https://x.supabase.co/functions/v1/telegram-link", { method: "POST", headers: { "x-telegram-bot-api-secret-token": cleP },
  body: JSON.stringify({ callback_query: { id: "q", from: { id: 9 }, data: "f:n:0", message: { chat: { id: -5001, type: "group" } } } }) }));
assert.equal(messages().length, 0);
ok("dans un groupe, les boutons ne font rien (gestion en conversation privée)");


/* 12. Messages réglés : même règle côté tableau de bord, livreur et vitrine (notify.ts partagé) */
const outN = path.join(mkdtempSync(path.join(tmpdir(), "notif-")), "n.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-business-api/notify.ts"), "--format=esm", "--platform=neutral", "--outfile=" + outN, "--log-level=warning"]);
const N = await import(pathToFileURL(outN).href);
const bot = { messages: { expediee: "{client}, {boutique} arrive <script>" }, muets: ["annulee"], signature: "Merci & à bientôt" };
const vars = { client: "Léa", ref: "AB12CD", boutique: "Café", total: "12,50 €" };
assert.equal(N.messagePerso(bot, "expediee", "🚚 défaut", vars), "Léa, Café arrive &lt;script&gt;");
assert.equal(N.messagePerso(bot, "expediee", "🚚 défaut", vars, false), "Léa, Café arrive <script>");
assert.equal(N.signatureBot(bot), "\n\nMerci &amp; à bientôt"); assert.equal(N.signatureBot({}), "");
assert.equal(N.messagePerso(bot, "annulee", "❌", vars), null);
assert.equal(N.messagePerso({}, "preparee", "📦 Prête {ref}", vars), "📦 Prête AB12CD");
assert.equal(N.prenomClient({ nom: "  Léa Martin " }), "Léa");
for (const f of ["tenant-storefront-api", "tenant-courier-api"]) {
  assert.equal(readFileSync(path.join(ICI, "..", "supabase/functions", f, "notify.ts"), "utf8"),
    readFileSync(path.join(ICI, "..", "supabase/functions/tenant-business-api/notify.ts"), "utf8"), "notify.ts identique : " + f);
}
ok("messages réglés : variables, signature, silence, HTML neutralisé ; même règle partout (notify.ts identique)");
console.log("12 vérifications V188 réussies.");
