/* V172 — vérification d'identité des nouveaux clients : VRAI code de tenant-storefront-api et tenant-business-api (esbuild),
   base et Telegram simulés. La logique SQL (empreinte du numéro, isolation par boutique) est testée en base (transaction annulée). */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const compiler = (fn) => { const out = path.join(mkdtempSync(path.join(tmpdir(), "vc-")), "fn.mjs");
  execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/" + fn + "/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
    "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]); return out; };
const env = { ADMIN_ORIGIN: "https://x.io", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = []; const rpcs = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
let reglages = {}, rpcRep = {}, commande = null;
const q = (data) => { const o = { select: () => o, eq: () => o, gte: () => o, order: () => o, limit: () => o,
  maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }), then: (r) => r({ data: data ? [data] : [], count: 0, error: null }) }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", nom: "Boutique", statut: "active", central_runtime_status: "ready", telegram_mode: "shared", telegram_shared_allowed: true, telegram_chat_id: "777777" })
    : t === "platform_boutique_memberships" ? q({ role: "owner", statut: "active" })
    : t === "tenant_settings" ? q({ donnees: reglages }) : t === "tenant_orders" ? q(commande) : q(null),
  rpc: async (n, a) => { if (n === "platform_offre_v187") return { data: "complete", error: null }; rpcs.push([n, a]); const v = typeof rpcRep[n] === "function" ? rpcRep[n](a) : rpcRep[n]; return { data: v ?? null, error: null }; },
};
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

await import(pathToFileURL(compiler("tenant-storefront-api")).href);
const vitrine = async (body) => { sent.length = 0; rpcs.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify({ slug: "boutique-test", ...body }) }));
  return { status: r.status, body: await r.json() }; };
const cmd = { action: "create-order", idem_key: "q".repeat(30), mode: "meetup", nom: "Léa", telephone: "0611223344", articles: [{ id: "p", qte: 1 }], paiement: "especes" };
rpcRep.tenant_storefront_order_create_v124 = { ok: true, ref: "REF0000001", statut: "en_cours", total: 10, frais: 0, sous_total: 10 };
commande = { lignes: [] };

reglages = {};
let r = await vitrine(cmd);
assert.equal(r.status, 200); assert.equal(rpcs.some(x => x[0] === "tenant_customer_is_verified_v172"), false);
assert.equal("verification" in rpcs.find(x => x[0] === "tenant_storefront_order_create_v124")[1].p_client, false); assert.equal(r.body.verification, undefined);
ok("vérification désactivée : aucun contrôle, commande inchangée (rétrocompatible)");

reglages = { verification_clients: { actif: true, texte: "Je suis {nom}, commande {ref}", canaux: ["whatsapp", "telegram", "fax"] } };
rpcRep.tenant_customer_is_verified_v172 = false;
r = await vitrine(cmd);
assert.deepEqual(rpcs.find(x => x[0] === "tenant_customer_is_verified_v172")[1], { p_boutique_id: "b1", p_tel: "0611223344" });
assert.equal(rpcs.find(x => x[0] === "tenant_storefront_order_create_v124")[1].p_client.verification, "a_faire"); assert.equal(r.body.verification, "a_faire");
assert.match(sent.find(m => m.chat_id === "777777").text, /🪪 <b>Nouveau client<\/b> : vérification d'identité demandée/);
ok("nouveau client : commande marquée « à vérifier », la boutique est prévenue dans sa notification");
rpcRep.tenant_customer_is_verified_v172 = true;
r = await vitrine(cmd);
assert.equal("verification" in rpcs.find(x => x[0] === "tenant_storefront_order_create_v124")[1].p_client, false); assert.doesNotMatch(sent.find(m => m.chat_id === "777777").text, /Nouveau client/);
ok("client déjà vérifié dans cette boutique : pas de nouvelle demande");
r = await vitrine({ action: "catalogue" });
assert.deepEqual(r.body.reglages.verification_clients, { actif: true, texte: "Je suis {nom}, commande {ref}", canaux: ["whatsapp", "telegram"] });
ok("réglage public : texte et canaux connus seulement");

await import(pathToFileURL(compiler("tenant-business-api")).href + "?b");
const gestion = async (body) => { sent.length = 0; rpcs.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", Authorization: "Bearer jwt" }, body: JSON.stringify({ slug: "boutique-test", resource: "orders", ...body }) }));
  return { status: r.status, body: await r.json() }; };
const ID = "11111111-2222-3333-4444-555555555555";
commande = { ref: "REF0000001", statut: "en_cours", client: { tel: "0611223344", verification: "a_faire", contact_canal: "telegram", contact_valeur: "123456789" } };
rpcRep.tenant_business_order_set_status_atomic_v99 = { item: { id: ID, statut: "confirmee" } };
r = await gestion({ action: "set-status", id: ID, data: { statut: "confirmee" } });
assert.equal(r.status, 409); assert.match(r.body.error, /vérifiez d'abord son identité/); assert.equal(rpcs.some(x => x[0] === "tenant_business_order_set_status_atomic_v99"), false);
ok("le serveur refuse de confirmer une commande dont le nouveau client n'est pas vérifié");
rpcRep.tenant_business_order_set_status_atomic_v99 = { item: { id: ID, statut: "annulee" } };
r = await gestion({ action: "set-status", id: ID, data: { statut: "annulee" } }); assert.equal(r.status, 200); ok("annuler reste possible avant vérification");
rpcRep.tenant_order_verify_client_v172 = { ok: true, verification: "verifiee" };
r = await gestion({ action: "verif-client", id: ID, data: { verifie: true } });
assert.equal(r.status, 200); assert.deepEqual(rpcs[0], ["tenant_order_verify_client_v172", { p_boutique_id: "b1", p_order_id: ID, p_verifie: true }]);
assert.equal(rpcs.some(x => x[0] === "tenant_business_order_set_status_atomic_v99"), false); assert.match(sent.find(m => m.chat_id === "123456789").text, /Identité vérifiée/);
ok("« Identité vérifiée » : décision enregistrée, le client Telegram est prévenu, aucune annulation");
rpcRep.tenant_order_verify_client_v172 = { ok: true, verification: "refusee" };
rpcRep.tenant_business_order_set_status_atomic_v99 = { reason: "invalid_transition", previous: "livree" };
r = await gestion({ action: "verif-client", id: ID, data: { verifie: false } });
assert.equal(r.status, 409); assert.equal(rpcs.some(x => x[0] === "tenant_order_verify_client_v172"), false);
assert.equal(sent.length, 0); ok("refus impossible : aucun statut de vérification modifié et aucune fausse notification");
rpcRep.tenant_business_order_set_status_atomic_v99 = { item: { id: ID, statut: "annulee" } };
r = await gestion({ action: "verif-client", id: ID, data: { verifie: false } });
assert.equal(r.status, 200);
assert.ok(rpcs.findIndex(x => x[0] === "tenant_business_order_set_status_atomic_v99") < rpcs.findIndex(x => x[0] === "tenant_order_verify_client_v172"));
assert.match(sent.find(m => m.chat_id === "123456789").text, /refusée : la commande est annulée/); ok("refus : annulation confirmée d'abord, puis refus enregistré et client prévenu");
for (const corps of [{ id: "x", data: { verifie: true } }, { id: ID, data: { verifie: "oui" } }]) {
  r = await gestion({ action: "verif-client", ...corps }); assert.equal(r.status, 400); assert.equal(rpcs.length, 0);
}
ok("demande mal formée refusée avant la base");
rpcRep.tenant_order_verify_client_v172 = { ok: false, reason: "not_pending" };
r = await gestion({ action: "verif-client", id: ID, data: { verifie: true } }); assert.equal(r.status, 409); assert.equal(sent.length, 0); ok("commande qui n'attend pas de vérification : 409, aucun message");
console.log(`\nTOTAL ${n} contrôles OK`);
