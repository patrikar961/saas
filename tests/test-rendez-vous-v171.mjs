/* V171 — rendez-vous : exécute le VRAI code de tenant-storefront-api et tenant-business-api (esbuild) avec une base
   et Telegram simulés. Vérifie validations, appel aux fonctions SQL, notifications et sous-ensemble public.
   La logique de créneaux/capacité/délais est testée en base (transaction annulée, voir CHANGELOG-V171). */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const compiler = (fn) => { const out = path.join(mkdtempSync(path.join(tmpdir(), "rdv-")), "fn.mjs");
  execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/" + fn + "/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
    "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]); return out; };
const env = { ADMIN_ORIGIN: "https://x.io", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = []; const rpcs = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
let reglages = {}, rpcRep = {}, booking = null;
const q = (data) => { const o = { select: () => o, eq: () => o, gte: () => o, order: () => o, limit: () => o, in: () => o,
  maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }), then: (r) => r({ data: Array.isArray(data) ? data : data ? [data] : [], count: 0, error: null }) }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", nom: "Salon", statut: "active", central_runtime_status: "ready", telegram_mode: "shared", telegram_shared_allowed: true, telegram_chat_id: "777777" })
    : t === "platform_boutique_memberships" ? q({ role: "owner", statut: "active" })
    : t === "tenant_settings" ? q({ donnees: reglages }) : t === "tenant_bookings" ? q(booking) : q(null),
  rpc: async (n, a) => { if (n === "platform_offre_v187") return { data: "complete", error: null }; rpcs.push([n, a]); return { data: typeof rpcRep[n] === "function" ? rpcRep[n](a) : rpcRep[n] ?? null, error: null }; },
};
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

/* ---------- vitrine ---------- */
await import(pathToFileURL(compiler("tenant-storefront-api")).href);
const vitrine = async (body) => { sent.length = 0; rpcs.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify({ slug: "salon", ...body }) }));
  return { status: r.status, body: await r.json() }; };

rpcRep.tenant_booking_slots_v171 = { ok: true, creneaux: ["09:00", "09:30"], duree: 45 };
let r = await vitrine({ action: "booking-slots", prestation: "coupe", jour: "2026-12-20" });
assert.deepEqual(r.body.creneaux, ["09:00", "09:30"]); assert.deepEqual(rpcs.find(x => x[0] === "tenant_booking_slots_v171")[1], { p_boutique_id: "b1", p_prestation_id: "coupe", p_jour: "2026-12-20" });
ok("créneaux : la fonction SQL reçoit la boutique résolue côté serveur, la prestation et le jour");
r = await vitrine({ action: "booking-slots", prestation: "coupe", jour: "20/12/2026" }); assert.equal(r.status, 400); assert.equal(rpcs.filter(x => x[0].startsWith("tenant_booking")).length, 0);
ok("créneaux : jour mal formé refusé sans appel à la base");
rpcRep.tenant_booking_slots_v171 = { ok: false, reason: "rdv_closed" };
r = await vitrine({ action: "booking-slots", prestation: "coupe", jour: "2026-12-20" }); assert.equal(r.status, 409); assert.match(r.body.error, /ne sont pas ouverts/);
ok("créneaux : boutique sans rendez-vous → message clair");

const resa = { action: "create-booking", idem_key: "z".repeat(30), prestation: "coupe", jour: "2026-12-20", heure: "09:30", nom: "Léa <b>", telephone: "0611223344", contact: "telegram", contactValeur: "123456789", note: "1re visite" };
rpcRep.tenant_booking_create_v171 = (a) => ({ ok: true, replayed: false, ref: "ABCDEFGH23", statut: "demande", debut: "2026-12-20T08:30:00Z", fin: "2026-12-20T09:15:00Z", prestation: { nom: "Coupe femme", duree: 45, prix: 35 } });
r = await vitrine(resa);
assert.equal(r.status, 200); assert.equal(r.body.ref, "ABCDEFGH23"); assert.ok(r.body.jeton.length >= 32);
const args = rpcs.find(x => x[0] === "tenant_booking_create_v171")[1];
assert.equal(args.p_debut, "2026-12-20 09:30:00 Europe/Paris"); assert.match(args.p_token_hash, /^[0-9a-f]{64}$/); assert.notEqual(args.p_token_hash, r.body.jeton);
assert.deepEqual(args.p_client, { nom: "Léa <b>", tel: "0611223344", contact_canal: "telegram", contact_valeur: "123456789", note: "1re visite" });
ok("réservation : heure de Paris transmise telle quelle, jeton de suivi jamais stocké en clair, fiche client limitée");
const proprio = sent.find(m => m.chat_id === "777777").text, cli = sent.find(m => m.chat_id === "123456789").text;
assert.match(proprio, /Demande de rendez-vous ABCDEFGH23/); assert.match(proprio, /Léa &lt;b&gt;/); assert.match(proprio, /Coupe femme \(45 min\) — 35,00 €/); assert.match(proprio, /dimanche 20 décembre/); assert.match(proprio, /09:30/); assert.match(proprio, /À confirmer/);
assert.match(cli, /Rendez-vous demandé/);
ok("notifications : la boutique voit prestation, durée, prix, date en français et « à confirmer » ; le client Telegram est prévenu");
for (const [champ, val] of [["heure", "9h30"], ["jour", ""], ["telephone", "12"], ["nom", "A"], ["contactValeur", "@lea"]]) {
  r = await vitrine({ ...resa, [champ]: val }); assert.equal(r.status, 400, champ); assert.equal(rpcs.filter(x => x[0] === "tenant_booking_create_v171").length, 0, champ);
}
ok("réservation : heure, jour, téléphone, nom et identifiant Telegram invalides refusés avant la base");
rpcRep.tenant_booking_create_v171 = { ok: false, reason: "slot_unavailable" };
r = await vitrine(resa); assert.equal(r.status, 409); assert.match(r.body.error, /vient d'être pris/); assert.equal(sent.length, 0);
ok("créneau déjà pris : message clair, aucune notification");
rpcRep.tenant_booking_create_v171 = { ok: true, replayed: true, ref: "ABCDEFGH23", statut: "confirmee", debut: "2026-12-20T08:30:00Z", prestation: {} };
r = await vitrine(resa); assert.equal(r.status, 200); assert.equal(sent.length, 0); ok("rejeu réseau : même rendez-vous, aucune notification en double");

booking = { ref: "ABCDEFGH23", statut: "confirmee", debut: "2026-12-20T08:30:00Z", prestation: { nom: "Coupe" } };
r = await vitrine({ action: "track-booking", ref: "abcdefgh23", token: "x".repeat(40) }); assert.equal(r.body.rdv.ref, "ABCDEFGH23"); ok("suivi d'un rendez-vous avec référence + jeton");
r = await vitrine({ action: "track-booking", ref: "ABCDEFGH23", token: "court" }); assert.equal(r.status, 400); ok("suivi sans jeton valable refusé");
for (const [raison, motif] of [["too_late", /trop tard/i], ["cancel_disabled", /pas proposée/], ["not_cancellable", /ne peut plus/]]) {
  rpcRep.tenant_booking_cancel_v171 = { ok: false, reason: raison };
  r = await vitrine({ action: "cancel-booking", ref: "ABCDEFGH23", token: "x".repeat(40) }); assert.equal(r.status, 409); assert.match(r.body.error, motif);
}
rpcRep.tenant_booking_cancel_v171 = { ok: true };
r = await vitrine({ action: "cancel-booking", ref: "ABCDEFGH23", token: "x".repeat(40) }); assert.equal(r.status, 200);
assert.match(sent.find(m => m.chat_id === "777777").text, /annulé par le client/); ok("annulation : refus expliqués (trop tard, désactivée, déjà terminé) ; la boutique est prévenue");

reglages = { rendez_vous: { actif: true, capacite: 3, confirmation: "manuelle", delai_max_jours: 500, annulation_heures: 48, secret: "x",
  horaires: { "1": [{ debut: "09:00", fin: "12:00" }, { debut: "25:00", fin: "x" }], "8": [{ debut: "09:00", fin: "10:00" }] } } };
r = await vitrine({ action: "catalogue" });
assert.deepEqual(r.body.reglages.rendez_vous, { actif: true, confirmation: "manuelle", delai_max_jours: 180, annulation_client: true, annulation_heures: 48,
  horaires: { "1": [{ debut: "09:00", fin: "12:00" }], "2": [], "3": [], "4": [], "5": [], "6": [], "7": [] } });
ok("réglages publics : sous-ensemble borné (pas de capacité ni de champ inconnu, horaires invalides retirés)");
reglages = { rendez_vous: { actif: false } }; r = await vitrine({ action: "catalogue" }); assert.equal(r.body.reglages.rendez_vous, undefined); ok("rendez-vous désactivés : rien n'est publié");

/* ---------- gestion ---------- */
await import(pathToFileURL(compiler("tenant-business-api")).href + "?b");
const gestion = async (body) => { sent.length = 0; rpcs.length = 0;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", Authorization: "Bearer jwt" }, body: JSON.stringify({ slug: "salon", resource: "bookings", ...body }) }));
  return { status: r.status, body: await r.json() }; };
booking = [{ id: "1", ref: "R1" }];
r = await gestion({ action: "list" }); assert.equal(r.status, 200); assert.deepEqual(r.body.items, [{ id: "1", ref: "R1" }]); ok("gestion : liste des rendez-vous");
const ID = "11111111-2222-3333-4444-555555555555";
rpcRep.tenant_booking_set_status_v171 = { ok: true, previous: "demande", item: { id: ID, ref: "ABCDEFGH23", statut: "confirmee", debut: "2026-12-20T08:30:00Z", prestation: { nom: "Coupe" }, client: { contact_canal: "telegram", contact_valeur: "123456789" } } };
r = await gestion({ action: "set-status", id: ID, data: { statut: "confirmee" } });
assert.equal(r.status, 200); assert.deepEqual(rpcs.find(x => x[0] === "tenant_booking_set_status_v171")[1], { p_boutique_id: "b1", p_id: ID, p_status: "confirmee" });
assert.match(sent.find(m => m.chat_id === "123456789").text, /Rendez-vous confirmé : Coupe — dimanche 20 décembre/); assert.match(sent.find(m => m.chat_id === "123456789").text, /\nRendez-vous <code>ABCDEFGH23<\/code>$/); ok("gestion : confirmation → le client Telegram reçoit le jour et l'heure");
for (const corps of [{ id: "pas-un-uuid", data: { statut: "confirmee" } }, { id: ID, data: { statut: "demande" } }]) {
  r = await gestion({ action: "set-status", ...corps }); assert.equal(r.status, 400); assert.equal(rpcs.length, 0);
}
ok("gestion : identifiant ou état demandé invalide refusé avant la base");
rpcRep.tenant_booking_set_status_v171 = { ok: false, reason: "invalid_transition", previous: "terminee" };
r = await gestion({ action: "set-status", id: ID, data: { statut: "annulee" } }); assert.equal(r.status, 409); assert.equal(sent.length, 0); ok("gestion : transition refusée par la base → 409, aucun message");
console.log(`\nTOTAL ${n} contrôles OK`);
