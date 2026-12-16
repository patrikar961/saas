/* V224 — accès assistance : VRAI code de tenant-business-api (esbuild), base simulée.
   Propriétaire : autorise / arrête. Administrateur : seulement avec une autorisation valide, jamais Telegram ni les autorisations,
   chaque modification inscrite au journal. Quelqu'un d'autre : toujours refusé. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "as-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-business-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", ADMIN_USER_IDS: "admin-1, admin-2" };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
let userId = "proprio", membre = { role: "owner", statut: "active" }, fin = null; const ecrits = [];
const q = (table, data) => { const o = { _t: table, select: () => o, eq: () => o, gte: () => o, gt: () => o, is: () => o, in: () => o, order: () => o, limit: () => o, range: () => o,
  insert: (v) => { ecrits.push([table, "insert", v]); return o; }, upsert: (v) => { ecrits.push([table, "upsert", v]); return o; }, update: (v) => { ecrits.push([table, "update", v]); return o; }, delete: () => o,
  maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }), then: (r) => r({ data: data ? (Array.isArray(data) ? data : [data]) : [], count: 0, error: null }) }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) },
  from: (t) => t === "platform_boutiques" ? q(t, { id: "b1", nom: "Boutique", statut: "active", central_runtime_status: "ready" })
    : t === "platform_boutique_memberships" ? q(t, membre) : t === "platform_support_journal" ? q(t, [{ ressource: "products", action: "save", cree_le: "2026-12-16T10:00:00Z" }])
    : t === "tenant_settings" ? q(t, { donnees: {} }) : q(t, null),
  rpc: async (n) => n === "platform_assistance_fin_v224" ? { data: fin, error: null } : n === "platform_offre_v187" ? { data: "complete", error: null } : { data: null, error: null },
};
await import(pathToFileURL(out).href);
const appel = async (resource, action, data) => { ecrits.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", Authorization: "Bearer jwt" }, body: JSON.stringify({ slug: "boutique-test", resource, action, ...(data ? { data } : {}) }) }));
  return { status: r.status, body: await r.json() }; };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

/* Propriétaire */
let r = await appel("assistance", "get"); assert.equal(r.status, 200); assert.equal(r.body.assistance.role, "proprietaire"); assert.equal(r.body.assistance.fin, null);
ok("le commerçant voit qu'aucune assistance n'est autorisée");
r = await appel("assistance", "autoriser", { heures: 5 }); assert.equal(r.status, 400); ok("durée hors choix (24 h, 7 j, 30 j) refusée");
const avant = Date.now(); r = await appel("assistance", "autoriser", { heures: 168 });
assert.equal(r.status, 200); const up = ecrits.find(e => e[0] === "platform_support_access" && e[1] === "upsert")[2];
assert.equal(up.boutique_id, "b1"); assert.equal(up.accorde_par, "proprio"); assert.equal(up.revoque_le, null);
assert.ok(Math.abs(Date.parse(up.fin) - avant - 168 * 3600e3) < 5000); ok("« 7 jours » : autorisation enregistrée pour CETTE boutique, fin dans 7 jours");
r = await appel("assistance", "arreter"); assert.ok(ecrits.some(e => e[0] === "platform_support_access" && e[1] === "update" && e[2].revoque_le)); ok("« Arrêter » coupe l'accès tout de suite");
r = await appel("products", "save", { nom: "x" }); assert.equal(ecrits.some(e => e[0] === "platform_support_journal"), false); ok("le commerçant lui-même n'écrit rien au journal");

/* Administrateur sans autorisation */
userId = "admin-1"; membre = null; fin = null;
r = await appel("products", "list"); assert.equal(r.status, 403); ok("administrateur SANS autorisation du commerçant : refusé");
/* Administrateur avec autorisation */
fin = new Date(Date.now() + 3600e3).toISOString();
r = await appel("assistance", "get"); assert.equal(r.status, 200); assert.equal(r.body.assistance.role, "assistance"); ok("administrateur autorisé : il voit qu'il est en mode assistance");
r = await appel("products", "list"); assert.equal(r.status, 200); assert.equal(ecrits.some(e => e[0] === "platform_support_journal"), false); ok("consultation possible, sans bruit dans le journal");
r = await appel("products", "save", { nom: "Casquette", prix: 15 });
const j = ecrits.find(e => e[0] === "platform_support_journal"); assert.deepEqual(j[2], { boutique_id: "b1", admin_id: "admin-1", ressource: "products", action: "save" });
ok("chaque modification de l'assistance est inscrite au journal du commerçant");
for (const [res, act] of [["telegram", "save"], ["telegram", "link-code"], ["assistance", "autoriser"], ["assistance", "arreter"]]) {
  r = await appel(res, act, {}); assert.equal(r.status, 403, res + "/" + act);
}
ok("l'assistance ne peut ni toucher à Telegram (alertes du commerçant) ni modifier les autorisations");
/* Quelqu'un d'autre, même avec une autorisation en cours */
userId = "inconnu"; r = await appel("products", "list"); assert.equal(r.status, 403); ok("un autre compte que l'administrateur : refusé, même si une assistance est autorisée");
console.log("\n" + n + " vérifications assistance V224 réussies.");
