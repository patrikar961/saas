/* V177 — console d'administration : abonnements. VRAI code de admin-abonnements (esbuild), base simulée.
   La prolongation SQL est testée en transaction annulée (7 scénarios). */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const compiler = (fn) => { const out = path.join(mkdtempSync(path.join(tmpdir(), "aa-")), "fn.mjs");
  execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/" + fn + "/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
    "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]); return out; };
const env = { ADMIN_ORIGIN: "https://x.io", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" };
env.ADMIN_USER_IDS = "admin-1";
let handler; const rpcs = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const q = (rows) => { const o = { select: () => o, eq: () => o, order: () => o, limit: () => o, update: () => o, then: (r) => r({ data: rows, error: null }) }; return o; };
const BOUTIQUES = [{ id: "b1", slug: "gazier", nom: "Gazier" }, { id: "b2", slug: "cafe", nom: "Café" }, { id: "b3", slug: "fleurs", nom: "Fleurs" }];
const passe = new Date(Date.now() - 86400000).toISOString(), futur = new Date(Date.now() + 5 * 86400000).toISOString();
const ABOS = [{ boutique_id: "b2", statut: "essai", formule: "", essai_fin: passe, periode_fin: null, stripe_customer_id: "" },
  { boutique_id: "b3", statut: "active", formule: "annuel", essai_fin: null, periode_fin: futur, stripe_customer_id: "cus_1" }];
let user = { id: "admin-1" }, rpcRep = {};
globalThis.__db = {
  auth: { getUser: async (t) => (t === "bon" ? { data: { user }, error: null } : { data: { user: null }, error: { message: "x" } }) },
  from: (t) => t === "platform_boutiques" ? q(BOUTIQUES) : t === "platform_subscriptions" ? q(ABOS)
    : t === "platform_paiements" ? q([{ id: "d1", boutique_id: "b3", demande: "Changer le logo", montant_centimes: 0, paye_le: futur }]) : q([]),
  rpc: async (n, a) => { rpcs.push([n, a]);
    if (n === "platform_offre_v187") return { data: { b1: "complete", b2: "aucune", b3: "complete" }[a.p_boutique_id], error: null };
    return { data: rpcRep[n] ?? null, error: null }; },
};
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
await import(pathToFileURL(compiler("admin-abonnements")).href);
const appel = async (methode, corps, jeton = "bon") => { rpcs.length = 0;
  const r = await handler(new Request("https://f/x", { method: methode, headers: { Origin: "https://x.io", ...(jeton ? { Authorization: "Bearer " + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined }));
  return { status: r.status, body: await r.json() }; };

let r = await appel("GET", null, null); assert.equal(r.status, 401);
r = await appel("GET", null, "mauvais"); assert.equal(r.status, 403);
user = { id: "commercant" }; r = await appel("GET"); assert.equal(r.status, 403); assert.equal(r.body.abonnements, undefined);
r = await appel("POST", { action: "prolonger", slug: "cafe", jours: 14 }); assert.equal(r.status, 403); assert.equal(rpcs.length, 0);
user = { id: "admin-1" };
ok("sans connexion, jeton invalide ou compte commerçant : refusé, aucune donnée, aucune écriture");
r = await appel("GET");
assert.deepEqual(r.body.abonnements.map(a => [a.slug, a.statut, a.offre, a.ouverte]), [["gazier", "libre", "complete", true], ["cafe", "essai", "aucune", false], ["fleurs", "active", "complete", true]]);
assert.deepEqual(r.body.abonnements[2].maintenance, [{ id: "d1", demande: "Changer le logo", payee: false, le: futur }]); assert.deepEqual(r.body.abonnements[1].maintenance, []);
assert.equal("stripe_customer_id" in r.body.abonnements[2], false); assert.equal(r.body.abonnements[2].client_stripe, true);
ok("liste : offre de chaque boutique (libre, non réglée = fermée, Complète), demandes de maintenance ; identifiant Stripe jamais exposé");
r = await appel("POST", { action: "traiter", id: "pas-un-id" }); assert.equal(r.status, 400);
r = await appel("POST", { action: "traiter", id: "11111111-2222-4333-8444-555555555555" }); assert.equal(r.status, 200);
ok("demande de maintenance marquée traitée (identifiant vérifié)");
rpcRep.platform_trial_extend_v177 = { ok: true, essai_fin: futur };
r = await appel("POST", { action: "prolonger", slug: "CAFE", jours: "30", boutique_id: "b3" });
assert.equal(r.status, 200); assert.deepEqual(rpcs[0], ["platform_trial_extend_v177", { p_boutique_id: "b2", p_jours: 30 }]);
ok("prolonger : boutique retrouvée par son adresse (jamais par un identifiant envoyé), durée transmise");
rpcRep.platform_trial_extend_v177 = { ok: false, reason: "no_subscription" };
r = await appel("POST", { action: "prolonger", slug: "gazier", jours: 14 }); assert.equal(r.status, 409); assert.match(r.body.error, /accès libre/);
r = await appel("POST", { action: "prolonger", slug: "inconnue", jours: 14 }); assert.equal(r.status, 404);
r = await appel("POST", { action: "supprimer", slug: "cafe" }); assert.equal(r.status, 400); assert.equal(rpcs.length, 0);
ok("refus clairs : boutique en accès libre, boutique inconnue, action inconnue");
console.log(n + " vérifications administration des abonnements V177 réussies.");
