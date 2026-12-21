/* V280 — statistiques et sauvegarde : VRAI code de tenant-business-api (esbuild), base simulée.
   stats : seulement la période demandée, sans nom / téléphone / adresse (client remplacé par une empreinte).
   export : tout (commandes, produits, catégories, réglages), codes PCS retirés, refusé à l'assistance. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "st-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-business-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", ADMIN_USER_IDS: "admin-1" };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
let userId = "proprio", membre = { role: "owner", statut: "active" }, fin = null; const appels = [];
const CMDS = [
  { id: "1", ref: "A1", statut: "livree", cree_le: "2026-12-20T18:00:00Z", totaux: { total: 30 }, lignes: [{ nom: "Thé", qte: 2, prix: 10 }], client: { nom: "Alice Martin", tel: "06 12 34 56 78", adresse: "1 rue X", mode: "livraison", codes_pcs: ["SECRET"] } },
  { id: "2", ref: "A2", statut: "annulee", cree_le: "2026-12-19T09:00:00Z", totaux: { total: 12 }, lignes: [{ nom: "Café", qte: 1, prix: 12 }], client: { nom: "Bob", tel: "0700000000", mode: "meetup" } },
];
const q = (table, data) => { const o = { _t: table, _f: [], select: (c) => { o._c = c; return o; }, eq: () => o, gte: (k, v) => { o._f.push(["gte", k, v]); return o; }, gt: () => o, is: () => o, in: () => o, order: () => o, limit: () => o,
  range: (a, b) => { o._f.push(["range", a, b]); return o; }, insert: () => o, upsert: () => o, update: () => o, delete: () => o,
  maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }),
  then: (r) => { appels.push([table, o._c, o._f]); const d = data ? (Array.isArray(data) ? data : [data]) : []; return r({ data: JSON.parse(JSON.stringify(d)), count: 0, error: null }); } }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) },
  from: (t) => t === "platform_boutiques" ? q(t, { id: "b1", nom: "Boutique", statut: "active", central_runtime_status: "ready" })
    : t === "platform_boutique_memberships" ? q(t, membre) : t === "tenant_orders" ? q(t, CMDS)
    : t === "tenant_products" ? q(t, [{ id: "p1", nom: "Thé", prix: 10 }]) : t === "tenant_categories" ? q(t, [{ id: "c1", nom: "Boissons" }])
    : t === "tenant_settings" ? q(t, { donnees: { nom: "Boutique" } }) : q(t, null),
  rpc: async (n) => n === "platform_assistance_fin_v224" ? { data: fin, error: null } : { data: null, error: null },
};
await import(pathToFileURL(out).href);
const appel = async (resource, action, data) => { appels.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", Authorization: "Bearer jwt" }, body: JSON.stringify({ slug: "boutique-test", resource, action, ...(data ? { data } : {}) }) }));
  return { status: r.status, body: await r.json() }; };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

let r = await appel("orders", "stats", { jours: 30 });
assert.equal(r.status, 200); assert.equal(r.body.items.length, 2); assert.equal(r.body.jours, 30);
const g = appels.find(a => a[0] === "tenant_orders")[2].find(f => f[0] === "gte");
assert.ok(g && Math.abs(Date.parse(g[2]) - (Date.now() - 30 * 86400000)) < 5000); ok("stats : seulement les 30 derniers jours demandés");
const txt = JSON.stringify(r.body);
for (const interdit of ["Alice", "Martin", "0612", "06 12", "1 rue X", "SECRET", "Bob", "0700000000"]) assert.ok(!txt.includes(interdit), "fuite : " + interdit);
assert.match(r.body.items[0].client, /^[0-9a-f]{16}$/); assert.notEqual(r.body.items[0].client, r.body.items[1].client);
assert.deepEqual([r.body.items[0].total, r.body.items[0].mode, r.body.items[0].lignes[0]], [30, "livraison", { nom: "Thé", qte: 2, prix: 10 }]);
ok("stats : ni nom, ni téléphone, ni adresse, ni codes — une empreinte suffit pour compter les clients");
r = await appel("orders", "stats", { jours: 99999 }); assert.equal(r.body.jours, 800); ok("période limitée à 800 jours (deux fois 12 mois)");
r = await appel("orders", "export");
assert.equal(r.status, 200); assert.equal(r.body.commandes.length, 2); assert.equal(r.body.produits.length, 1); assert.equal(r.body.categories.length, 1); assert.equal(r.body.reglages.nom, "Boutique");
assert.equal(r.body.commandes[0].client.nom, "Alice Martin"); assert.ok(!JSON.stringify(r.body).includes("SECRET"));
ok("sauvegarde : commandes, produits, catégories et réglages ; codes PCS retirés");
assert.ok(!appels.find(a => a[0] === "tenant_orders")[2].some(f => f[0] === "gte")); ok("sauvegarde : toutes les commandes, sans limite de date");
userId = "admin-1"; membre = null; fin = new Date(Date.now() + 3600e3).toISOString();
r = await appel("orders", "export"); assert.equal(r.status, 403); assert.match(r.body.error, /réservé au commerçant/); ok("l'assistance ne peut pas télécharger les données du commerçant");
r = await appel("orders", "stats", { jours: 7 }); assert.equal(r.status, 200); assert.ok(!appels.some(a => a[0] === "platform_support_journal")); ok("l'assistance peut consulter les statistiques (sans données personnelles), sans bruit dans le journal");
userId = "inconnu"; fin = null; r = await appel("orders", "stats", {}); assert.equal(r.status, 403); ok("quelqu'un d'autre : refusé");
console.log("\nTOTAL " + n + " contrôles OK");
