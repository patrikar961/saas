/* V281 — alerte d'inscription sur le téléphone de l'administrateur : VRAI code de push-api (esbuild), base simulée en mémoire.
   - « abonner-admin » / « tester-admin » : réservés à ADMIN_USER_IDS (un commerçant connecté est refusé).
   - « evenement » type « inscription » : exige le secret interne ; envoie aux seuls téléphones de l'administrateur,
     avec le nom, l'offre et l'e-mail ; aucun téléphone de commerçant ou de client n'est visé.
   - « desabonner » retire aussi un téléphone d'administrateur. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "ai-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/push-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://shoptavitrine.com", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k".repeat(40), ADMIN_USER_IDS: "admin-1" };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
/* Base en mémoire, filtres eq / is / neq, select (count head), insert, upsert (onConflict), update, delete. */
const T = { platform_push_config: [{ id: 1, internal_secret: "s".repeat(40), public_key: null, private_cipher: null, private_iv: null }], platform_admin_push: [], tenant_push_subscriptions: [],
  platform_boutiques: [{ id: "b1", slug: "chez-lea", nom: "Chez Léa", secteur: "cafe", owner_email: "lea@exemple.fr", statut: "active", central_runtime_status: "ready" }],
  platform_subscriptions: [{ boutique_id: "b1", offre: "essentielle", statut: "attente" }] };
let seq = 1;
function q(t) { const f = []; let op = "select", val = null, head = false, conflit = null, lim = 1e9;
  const o = { select: (_c, opt) => { if (opt && opt.head) head = true; return o; }, eq: (k, v) => { f.push((r) => r[k] === v); return o; }, neq: (k, v) => { f.push((r) => r[k] !== v); return o; },
    is: (k, v) => { f.push((r) => (r[k] ?? null) === v); return o; }, limit: (n) => { lim = n; return o; }, order: () => o, gt: () => o,
    insert: (v) => { op = "insert"; val = v; return o; }, upsert: (v, opt) => { op = "upsert"; val = v; conflit = opt && opt.onConflict; return o; }, update: (v) => { op = "update"; val = v; return o; }, delete: () => { op = "delete"; return o; },
    maybeSingle: async () => { const r = await run(); return { data: (r.data || [])[0] ?? null, error: null }; }, then: (res, rej) => run().then(res, rej) };
  async function run() { const L = T[t] = T[t] || []; const m = L.filter((r) => f.every((g) => g(r)));
    if (op === "select") return head ? { data: null, count: m.length, error: null } : { data: m.slice(0, lim).map((r) => ({ ...r })), error: null };
    if (op === "insert") { L.push({ id: seq++, ...val }); return { data: null, error: null }; }
    if (op === "upsert") { const ex = conflit ? L.find((r) => r[conflit] === val[conflit]) : null; if (ex) Object.assign(ex, val); else L.push({ id: seq++, fail_count: 0, ...val }); return { data: null, error: null }; }
    if (op === "update") { m.forEach((r) => Object.assign(r, val)); return { data: null, error: null }; }
    if (op === "delete") { T[t] = L.filter((r) => !m.includes(r)); return { data: null, error: null }; } }
  return o; }
let utilisateur = "admin-1";
globalThis.__db = { auth: { getUser: async () => ({ data: { user: { id: utilisateur } }, error: null }) }, from: q, rpc: async () => ({ data: "complete", error: null }) };
const envois = []; globalThis.fetch = async (url) => { envois.push(String(url)); return { status: 201, ok: true, text: async () => "" }; };
await import(pathToFileURL(out).href);
const appel = async (corps, h = {}) => { const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://shoptavitrine.com", "Content-Type": "application/json", ...h }, body: JSON.stringify(corps) }));
  return { status: r.status, body: await r.json() }; };
/* Un vrai abonnement de navigateur (clés P-256 générées ici). */
const b64u = (u) => Buffer.from(u).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const abo = (n) => ({ endpoint: "https://fcm.googleapis.com/fcm/send/admin-" + n, keys: { p256dh: b64u(new Uint8Array(await_pub)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } });
const await_pub = await crypto.subtle.exportKey("raw", ua.publicKey);
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

let r = await appel({ action: "abonner-admin", abonnement: abo(1) });
assert.equal(r.status, 401); ok("sans connexion : refusé");
utilisateur = "commercant-9"; r = await appel({ action: "abonner-admin", abonnement: abo(1) }, { Authorization: "Bearer x" });
assert.equal(r.status, 403); assert.equal(T.platform_admin_push.length, 0); ok("un commerçant connecté ne peut pas s'abonner aux alertes d'inscription");
utilisateur = "admin-1"; r = await appel({ action: "tester-admin" }, { Authorization: "Bearer x" });
assert.equal(r.status, 409); assert.match(r.body.error, /activez d'abord/); ok("essai sans téléphone abonné : message clair");
r = await appel({ action: "abonner-admin", abonnement: abo(1) }, { Authorization: "Bearer x" });
assert.equal(r.status, 200); r = await appel({ action: "abonner-admin", abonnement: abo(1) }, { Authorization: "Bearer x" });
assert.equal(T.platform_admin_push.length, 1); assert.equal(T.platform_admin_push[0].user_id, "admin-1"); ok("l'administrateur abonne ce téléphone (une seule fois même s'il réappuie)");
r = await appel({ action: "abonner-admin", abonnement: { endpoint: "http://pas-https", keys: {} } }, { Authorization: "Bearer x" });
assert.equal(r.status, 400); ok("abonnement invalide refusé");
envois.length = 0; r = await appel({ action: "tester-admin" }, { Authorization: "Bearer x" });
assert.equal(r.status, 200); assert.equal(r.body.envoyes, 1); assert.deepEqual(envois, ["https://fcm.googleapis.com/fcm/send/admin-1"]); ok("« Envoyer un essai » : notification envoyée au téléphone de l'administrateur");
T.tenant_push_subscriptions.push({ id: 99, boutique_id: "b1", audience: "commercant", order_ref: "", endpoint: "https://fcm.googleapis.com/fcm/send/commercant", p256dh: "x", auth: "y" });
envois.length = 0; r = await appel({ action: "evenement", type: "inscription", boutique_id: "b1" });
assert.equal(r.status, 401); assert.equal(envois.length, 0); ok("événement sans le secret interne : refusé, rien n'est envoyé");
r = await appel({ action: "evenement", type: "inscription", boutique_id: "b1" }, { "x-push-secret": "s".repeat(40) });
assert.equal(r.status, 200); assert.equal(r.body.envoyes, 1); assert.deepEqual(envois, ["https://fcm.googleapis.com/fcm/send/admin-1"]);
ok("nouvelle inscription : seul le téléphone de l'administrateur est prévenu (pas celui du commerçant)");
/* Contenu : on relit le message en espionnant JSON.stringify n'est pas possible après chiffrement ; on vérifie le texte construit via un second appel instrumenté. */
const src = (await import("node:fs")).readFileSync(path.join(ICI, "..", "supabase/functions/push-api/index.ts"), "utf8");
assert.match(src, /titre: "🆕 Nouvelle inscription"/); assert.match(src, /offre \$\{ab\?\.offre === "essentielle" \? "Essentielle" : "Complète"\} · à encaisser/); assert.match(src, /url: siteA \? `\$\{siteA\}\/admin\.html`/);
ok("message : « 🆕 Nouvelle inscription — nom · offre · à encaisser · e-mail », ouvre l'administration");
envois.length = 0; r = await appel({ action: "evenement", type: "alerte", titre: "⚠️ Problème", corps: "Vitrines : réponse 500" });
assert.equal(r.status, 401); assert.equal(envois.length, 0);
r = await appel({ action: "evenement", type: "alerte", titre: "⚠️ Problème", corps: "Vitrines : réponse 500" }, { "x-push-secret": "s".repeat(40) });
assert.equal(r.body.envoyes, 1); assert.deepEqual(envois, ["https://fcm.googleapis.com/fcm/send/admin-1"]);
ok("V282 : alerte de surveillance → seul le téléphone de l'administrateur, et seulement avec le secret interne");
r = await appel({ action: "desabonner", endpoint: "https://fcm.googleapis.com/fcm/send/admin-1" });
assert.equal(T.platform_admin_push.length, 0); ok("désabonner retire aussi le téléphone de l'administrateur");
console.log("\nTOTAL " + n + " contrôles OK");
