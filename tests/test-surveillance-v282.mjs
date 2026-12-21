/* V282 — surveillance du site : VRAI code de la fonction « surveillance » (esbuild), réseau et base simulés.
   - Accès : pg_cron avec le bon secret, ou administrateur ; sinon refusé.
   - Une panne n'alerte qu'au 2e échec d'affilée ; une seule alerte tant que rien ne change ; « refonctionne » au retour.
   - Un service qui renvoie 500 ou une page d'erreur est compté en panne ; un refus propre (401, 404) ne l'est pas. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "sv-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/surveillance/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://shoptavitrine.com", SUPABASE_URL: "https://projet.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", SUPABASE_ANON_KEY: "anon", ADMIN_USER_IDS: "admin-1" };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const T = { platform_surveillance: [{ id: 1, secret: "s".repeat(64), echecs: {}, alerte: [] }], platform_surveillance_journal: [],
  platform_boutiques: [{ id: "b1", slug: "cafe", statut: "active", central_runtime_status: "ready", cree_le: "1" }], platform_push_config: [{ id: 1, internal_secret: "p".repeat(40) }] };
function q(t) { const f = []; let op = "select", val = null, lim = 1e9;
  const o = { select: () => o, eq: (k, v) => { f.push((r) => r[k] === v); return o; }, gte: () => o, order: () => o, limit: (n) => { lim = n; return o; },
    insert: (v) => { op = "insert"; val = v; return o; }, update: (v) => { op = "update"; val = v; return o; },
    maybeSingle: async () => ({ data: (await run()).data?.[0] ?? null, error: null }), then: (a, b) => run().then(a, b) };
  async function run() { const L = T[t] = T[t] || []; const m = L.filter((r) => f.every((g) => g(r)));
    if (op === "insert") { L.push({ verif_le: new Date().toISOString(), ...val }); return { data: null, error: null }; }
    if (op === "update") { m.forEach((r) => Object.assign(r, val)); return { data: null, error: null }; }
    return { data: JSON.parse(JSON.stringify(m.slice(0, lim))), error: null }; }
  return o; }
let user = "admin-1";
globalThis.__db = { auth: { getUser: async () => ({ data: { user: { id: user } }, error: null }) }, from: q, rpc: async () => ({ data: true, error: null }) };
/* Réseau simulé : chaque service répond comme en production ; `panne` force une réponse. */
const panne = {}; const pushs = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url); const rep = (s, corps, type = "json") => ({ status: s, text: async () => type === "json" ? JSON.stringify(corps) : corps, json: async () => corps });
  const nom = u.includes("/functions/v1/") ? u.split("/functions/v1/")[1].split("?")[0] : (u.endsWith("/gestion.html") ? "gestion" : "site");
  if (panne[nom]) return panne[nom]();
  if (nom === "site") return rep(200, "<title>ShopTavitrine</title>", "html");
  if (nom === "gestion") return rep(200, "<html></html>", "html");
  if (nom === "tenant-storefront-api") return JSON.parse(init.body).slug === "cafe" ? rep(200, { ok: true }) : rep(404, { error: "Boutique indisponible." });
  if (nom === "boutique-resolve") return u.includes("slug=cafe") ? rep(200, { boutique: {} }) : rep(404, { error: "Cette boutique n'existe pas." });
  if (nom === "tenant-business-api") return rep(401, { error: "Authentification requise." });
  if (nom === "tenant-courier-api") return rep(400, { error: "x" });
  if (nom === "platform-signup") return rep(401, { ok: false });
  if (nom === "push-api") { const c = JSON.parse(init.body || "{}"); if (c.action === "evenement") { pushs.push({ c, secret: init.headers["x-push-secret"] }); return rep(200, { ok: true, envoyes: 1 }); } return rep(200, { ok: true, cle: "x" }); }
  return rep(404, {});
};
await import(pathToFileURL(out).href);
const appel = async (corps, h = {}) => { const r = await handler(new Request("https://f/x", { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(corps) })); return { status: r.status, body: await r.json() }; };
const cron = () => appel({ action: "verifier" }, { "x-surv-secret": "s".repeat(64) });
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

assert.equal((await appel({ action: "verifier" })).status, 401); assert.equal((await appel({ action: "verifier" }, { "x-surv-secret": "faux" })).status, 401);
user = "commercant"; assert.equal((await appel({ action: "etat" }, { Authorization: "Bearer x" })).status, 403); user = "admin-1";
assert.equal((await appel({ action: "etat" }, { "x-surv-secret": "s".repeat(64) })).status, 401);
ok("accès : sans secret, mauvais secret, commerçant → refusés ; le secret ne sert qu'à lancer la vérification");
let r = await cron();
assert.equal(r.status, 200); assert.equal(r.body.tout_ok, true); assert.equal(Object.keys(r.body.resultats).length, 9); assert.equal(pushs.length, 0);
assert.equal(T.platform_surveillance_journal.length, 1); ok("tout va bien : 9 vérifications OK, notée au journal, aucune alerte");
panne["tenant-storefront-api"] = () => ({ status: 500, text: async () => "{}", json: async () => ({}) });
r = await cron(); assert.equal(r.body.resultats.vitrine.ok, false); assert.equal(r.body.alerte_envoyee, false); assert.equal(pushs.length, 0);
ok("1er échec : noté, pas encore d'alerte (évite les fausses alertes)");
r = await cron(); assert.equal(r.body.alerte_envoyee, true); assert.equal(pushs.length, 1); assert.equal(pushs[0].secret, "p".repeat(40));
assert.equal(pushs[0].c.type, "alerte"); assert.match(pushs[0].c.titre, /Problème sur ShopTavitrine/); assert.match(pushs[0].c.corps, /Vitrines \(catalogue\) : réponse 500/);
ok("2e échec d'affilée : alerte « ⚠️ Problème sur ShopTavitrine — Vitrines (catalogue) : réponse 500 »");
r = await cron(); assert.equal(pushs.length, 1); ok("panne qui dure : pas de nouvelle alerte toutes les 15 minutes");
panne["site"] = () => ({ status: 200, text: async () => "<h1>404</h1>", json: async () => ({}) });
await cron(); r = await cron(); assert.equal(pushs.length, 2); assert.match(pushs[1].c.corps, /Site \(page d'accueil\)[\s\S]*Vitrines/); ok("une 2e panne s'ajoute : nouvelle alerte avec les deux services");
delete panne["tenant-storefront-api"]; delete panne["site"]; r = await cron();
assert.equal(r.body.tout_ok, true); assert.equal(pushs.length, 3); assert.match(pushs[2].c.titre, /refonctionne/); ok("retour à la normale : « ✅ ShopTavitrine refonctionne »");
r = await cron(); assert.equal(pushs.length, 3); ok("ensuite, plus rien tant que tout va bien");
panne["tenant-business-api"] = () => ({ status: 503, text: async () => "<html>Bad gateway</html>", json: async () => ({}) });
r = await cron(); assert.equal(r.body.resultats.commandes.ok, false); delete panne["tenant-business-api"];
panne["push-api"] = () => new Promise(() => {});
r = await cron(); assert.equal(r.body.resultats.notifications.ok, false); assert.match(r.body.resultats.notifications.detail, /plus de 10 s/); delete panne["push-api"];
ok("un service en erreur 503 ou qui ne répond pas (10 s) est compté en panne");
r = await appel({ action: "etat" }, { Authorization: "Bearer x" });
assert.equal(r.status, 200); assert.ok(r.body.journal.length >= 9); assert.equal(r.body.noms.vitrine, "Vitrines (catalogue)"); ok("l'administrateur lit l'état et le journal");
r = await appel({ action: "verifier" }, { Authorization: "Bearer x" }); assert.equal(r.status, 200); ok("« Vérifier maintenant » depuis l'administration");
T.platform_boutiques = []; r = await cron(); assert.equal(r.body.resultats.vitrine.ok, true); assert.equal(r.body.resultats.resolution.ok, true); ok("sans boutique ouverte, la vitrine est testée par un refus propre (404 attendu)");
console.log("\nTOTAL " + n + " contrôles OK");
