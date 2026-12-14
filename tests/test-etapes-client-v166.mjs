/* V166 : changement d'étape par le commerçant → le client Telegram est prévenu, avec un message adapté au mode.
   Exécute le VRAI code de tenant-business-api (compilé) avec une base et Telegram simulés. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "biz-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-business-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = []; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
let commande = null;
const q = (data) => { const o = { select: () => o, eq: () => o, maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }) }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", statut: "active", central_runtime_status: "ready", telegram_mode: "shared", telegram_shared_allowed: true, telegram_chat_id: "777777" })
    : t === "platform_boutique_memberships" ? q({ role: "owner", statut: "active" })
    : t === "tenant_orders" ? q(commande) : q(null),
  rpc: async (_f, a) => { if (_f === "platform_offre_v187") return { data: "complete", error: null }; const prev = commande.statut; commande = { ...commande, statut: a.p_new_status }; return { data: { item: { id: "o1", ref: commande.ref, statut: a.p_new_status, previous: prev } }, error: null }; },
};
await import(pathToFileURL(out).href);
const changer = async (statut) => { sent.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", Authorization: "Bearer jwt" },
    body: JSON.stringify({ slug: "gazier", resource: "orders", action: "set-status", id: "o1", data: { statut } }) }));
  assert.equal(r.status, 200); return sent.filter((m) => m.chat_id === "123456789").map((m) => m.text); };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
commande = { ref: "REF0000001", statut: "confirmee", client: { mode: "meetup", contact_canal: "telegram", contact_valeur: "123456789" } };
let m = await changer("preparee"); assert.equal(m.length, 1); assert.match(m[0], /prête : vous pouvez venir la chercher/); ok("retrait prêt : le client Telegram est prévenu (« venir la chercher »)");
m = await changer("expediee"); assert.match(m[0], /vous attend au point de rendez-vous/); ok("retrait : « la boutique vous attend » au lieu de « expédiée »");
m = await changer("expediee"); assert.equal(m.length, 0); ok("revalider la même étape ne renvoie pas de message en double");
commande = { ref: "REF0000002", statut: "preparee", client: { mode: "envoi", contact_canal: "telegram", contact_valeur: "123456789" } };
m = await changer("expediee"); assert.match(m[0], /colis a été expédié/); ok("envoi : « votre colis a été expédié »");
commande = { ref: "REF0000003", statut: "preparee", client: { mode: "livraison", contact_canal: "telegram", contact_valeur: "123456789" } };
m = await changer("expediee"); assert.match(m[0], /en route/); assert.match(m[0], /REF0000003/); ok("livraison : « votre commande est en route » avec la référence");
commande = { ref: "REF0000004", statut: "confirmee", client: { mode: "livraison", contact_canal: "whatsapp", contact_valeur: "0600000000" } };
m = await changer("preparee"); assert.equal(m.length, 0); ok("client sans Telegram : aucun message Telegram envoyé");
console.log(`\nTOTAL ${n} contrôles OK`);
