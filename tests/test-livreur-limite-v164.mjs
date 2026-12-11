/* V164 : la connexion livreur est limitée (essais en rafale sur un code à 6 chiffres).
   Exécute le VRAI code de tenant-courier-api (compilé) avec une base simulée. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "courier-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-courier-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const compteurs = {}; let panne = false;
const q = (data) => { const o = { select: () => o, eq: () => o, lt: () => o, delete: () => o, maybeSingle: async () => ({ data, error: null }), then: (r) => r({ data: null, error: null }) }; return o; };
globalThis.__db = {
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", statut: "active", central_runtime_status: "ready" }) : q(null),
  rpc: async (f, a) => {
    if (f !== "tenant_rate_limit_hit_v128") return { data: null, error: null };
    if (panne) return { data: null, error: { message: "panne" } };
    const k = a.p_boutique_id + a.p_key; compteurs[k] = (compteurs[k] || 0) + 1;
    return { data: compteurs[k] <= a.p_max, error: null };
  },
};
await import(pathToFileURL(out).href);
const essai = async (ip) => (await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", "x-forwarded-for": ip },
  body: JSON.stringify({ slug: "gazier", scope: "courier", action: "login", secret: "000000" }) }))).status;
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const r = []; for (let i = 0; i < 9; i++) r.push(await essai("1.1.1.1"));
assert.deepEqual(r.slice(0, 8), Array(8).fill(401)); ok("8 essais : code refusé normalement (401)");
assert.equal(r[8], 429); ok("9e essai depuis le même appareil : « Trop de tentatives » (429)");
assert.equal(await essai("2.2.2.2"), 401); ok("un autre appareil n'est pas bloqué par le premier");
for (let i = 3; i < 60; i++) await essai("9.9." + i + ".1");
assert.equal(await essai("8.8.8.8"), 429); ok("au-delà de 40 essais en 10 min sur la boutique, tout essai est freiné (attaque répartie)");
panne = true; assert.equal(await essai("7.7.7.7"), 401); ok("panne du compteur : la connexion reste possible (jamais bloquante)");
console.log(`\nTOTAL ${n} contrôles OK`);
