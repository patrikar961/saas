/* V170 : parcours par métier — le message Telegram « commande acceptée » suit le vocabulaire du métier
   (cuisine, confection) ou le choix du commerçant ; les autres étapes et métiers ne changent pas.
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
const out = path.join(mkdtempSync(path.join(tmpdir(), "voc-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-business-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = []; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
let commande = null; let reglages = null;
const q = (data) => { const o = { select: () => o, eq: () => o, maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }) }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", statut: "active", central_runtime_status: "ready", telegram_mode: "shared", telegram_shared_allowed: true, telegram_chat_id: "777777" })
    : t === "platform_boutique_memberships" ? q({ role: "owner", statut: "active" })
    : t === "tenant_orders" ? q(commande) : t === "tenant_settings" ? q(reglages) : q(null),
  rpc: async (_f, a) => { if (_f === "platform_offre_v187") return { data: "complete", error: null }; const prev = commande.statut; commande = { ...commande, statut: a.p_new_status }; return { data: { item: { id: "o1", ref: commande.ref, statut: a.p_new_status, previous: prev } }, error: null }; },
};
await import(pathToFileURL(out).href);
const changer = async (statut) => { sent.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", Authorization: "Bearer jwt" },
    body: JSON.stringify({ slug: "gazier", resource: "orders", action: "set-status", id: "o1", data: { statut } }) }));
  assert.equal(r.status, 200); return sent.filter((m) => m.chat_id === "123456789").map((m) => m.text); };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const cmd = (statut, mode = "livraison") => ({ ref: "REF0000009", statut, client: { mode, contact_canal: "telegram", contact_valeur: "123456789" } });

reglages = { donnees: { infos: { secteur: "restaurant" } } }; commande = cmd("en_cours");
let m = await changer("confirmee"); assert.equal(m.length, 1); assert.match(m[0], /👨‍🍳 Commande acceptée : nous la préparons\./); assert.match(m[0], /REF0000009/);
ok("restaurant : « commande acceptée, nous la préparons »");
reglages = { donnees: { infos: { secteur: "fleuriste" } } }; commande = cmd("en_cours", "meetup");
m = await changer("confirmee"); assert.match(m[0], /✂️ Commande acceptée : nous la confectionnons\./); ok("fleuriste : « nous la confectionnons »");
reglages = { donnees: { infos: { secteur: "mode" } } }; commande = cmd("en_cours");
m = await changer("confirmee"); assert.match(m[0], /^✅ Commande confirmée/); ok("métier sans vocabulaire particulier : message standard inchangé");
reglages = { donnees: { vocabulaire: "standard", infos: { secteur: "cafe" } } }; commande = cmd("en_cours");
m = await changer("confirmee"); assert.match(m[0], /^✅ Commande confirmée/); ok("le choix « standard » du commerçant l'emporte sur son métier");
reglages = { donnees: { vocabulaire: "confection", infos: { secteur: "mode" } } }; commande = cmd("en_cours");
m = await changer("confirmee"); assert.match(m[0], /confectionnons/); ok("le choix « confection » du commerçant s'applique à un autre métier");
reglages = { donnees: { vocabulaire: "<script>", infos: { secteur: "restaurant" } } }; commande = cmd("en_cours");
m = await changer("confirmee"); assert.match(m[0], /préparons/); ok("valeur inconnue ignorée : retour au vocabulaire du métier");
reglages = null; commande = cmd("en_cours");
m = await changer("confirmee"); assert.match(m[0], /^✅ Commande confirmée/); ok("sans réglages : message standard");
reglages = { donnees: { infos: { secteur: "restaurant" } } }; commande = cmd("confirmee", "meetup");
m = await changer("preparee"); assert.match(m[0], /prête : vous pouvez venir la chercher/); ok("les autres étapes gardent le message du mode (retrait prêt)");
console.log(`\nTOTAL ${n} contrôles OK`);
