/* V169 — parcours par métier : exécute le VRAI code de tenant-storefront-api (esbuild) avec une base et
   Telegram simulés. Vérifie que les réponses (offrir, date, allergies, personnalisation) sont nettoyées,
   enregistrées dans la fiche client, affichées dans la notification et que les entrées invalides sont refusées.
   Usage : node tests/test-parcours-metier-v169.mjs */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "metier-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/tenant-storefront-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", COURIER_SECRET_PEPPER: "p".repeat(40), SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", TELEGRAM_SHARED_TOKEN: "t" };
let handler; const sent = []; let rpcArgs = null;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
globalThis.fetch = async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
const q = (data) => { const o = { select: () => o, eq: () => o, gte: () => o, order: () => o, limit: () => o, maybeSingle: async () => ({ data }), then: (r) => r({ data: data ? [data] : [], count: 0, error: null }) }; return o; };
let reglages = {};
globalThis.__db = {
  from: (t) => t === "platform_boutiques" ? q({ id: "b1", nom: "Fleurs", statut: "active", central_runtime_status: "ready", telegram_mode: "shared", telegram_shared_allowed: true, telegram_chat_id: "12345" })
    : t === "tenant_orders" ? q({ lignes: [{ nom: "Bouquet", option_nom: "", prix: 30, qte: 1 }] })
    : t === "tenant_settings" ? q({ donnees: reglages }) : q(null),
  rpc: async (_n, a) => { if (_n === "platform_offre_v187") return { data: "complete", error: null }; if (_n === "platform_boutique_ouverte_v176") return { data: true }; /* V176 : contrôle d ouverture, pas une commande */ rpcArgs = a; return { data: { ok: true, ref: "REF0000001", statut: "en_cours", total: 34, frais: 4, sous_total: 30, remise: 0, remise_avoir: 0 } }; },
};
await import(pathToFileURL(out).href);
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const appel = async (extra) => {
  sent.length = 0; rpcArgs = null;
  const body = { slug: "fleurs", action: "create-order", idem_key: "a".repeat(30), mode: "livraison", nom: "Martin", telephone: "0637107719", adresse: "12 rue X", ville: "Nantes",
    articles: [{ id: "p", qte: 1 }], paiement: "especes", ...extra };
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json(), notif: (sent.find((m) => m.chat_id === "12345") || {}).text || "" };
};
const demain = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
const [a, mo, j] = demain.split("-");

let r = await appel({ metier: { offrir: { destinataire: "Léa <B>", tel: "06 11 22 33 44", message: "Joyeux anniversaire !" }, date: demain, allergies: "Sans lys", perso: "L & M", pirate: "x" } });
assert.equal(r.status, 200);
assert.deepEqual(rpcArgs.p_client.metier, { offrir: { destinataire: "Léa <B>", tel: "06 11 22 33 44", message: "Joyeux anniversaire !" }, date: demain, allergies: "Sans lys", perso: "L & M" });
ok("les réponses sont enregistrées dans la fiche client, sans champ inconnu");
assert.match(r.notif, /🎁 <b>Pour offrir<\/b> à Léa &lt;B&gt; · 📞 06 11 22 33 44/); assert.match(r.notif, /💌 Carte : « Joyeux anniversaire ! »/);
ok("notification : destinataire (échappé), téléphone et message de la carte");
assert.ok(r.notif.includes(`📅 Souhaitée le ${j}/${mo}/${a}`)); assert.match(r.notif, /⚠️ Allergies \/ précisions : Sans lys/); assert.match(r.notif, /✍️ Personnalisation : L &amp; M/);
ok("notification : date au format français, allergies et personnalisation");

r = await appel({ metier: { allergies: "x".repeat(900), perso: "y".repeat(500), offrir: { destinataire: "", message: "" } } });
assert.equal(r.status, 200); assert.equal(rpcArgs.p_client.metier.allergies.length, 300); assert.equal(rpcArgs.p_client.metier.perso.length, 120); assert.equal(rpcArgs.p_client.metier.offrir, undefined);
ok("textes bornés (300 / 120 caractères), « offrir » vide ignoré");

r = await appel({});
assert.equal(r.status, 200); assert.equal("metier" in rpcArgs.p_client, false); assert.doesNotMatch(r.notif, /🎁|📅|⚠️|✍️/);
ok("sans réponse : fiche client et notification inchangées (rétrocompatible)");

for (const [d, t] of [["2020-01-01", "date passée"], ["2099-01-01", "date trop lointaine"], ["31/12/2026", "mauvais format"], ["2026-02-30x", "date invalide"]]) {
  r = await appel({ metier: { date: d } });
  assert.equal(r.status, 400, t); assert.equal(rpcArgs, null, "aucune commande créée : " + t);
}
ok("dates refusées (passée, trop lointaine, mauvais format) sans créer de commande");
r = await appel({ metier: { offrir: { destinataire: "Léa", tel: "<script>" } } });
assert.equal(r.status, 400); assert.equal(rpcArgs, null); ok("téléphone du destinataire invalide refusé");

/* Réglages publics : seuls des booléens sortent pour les questions. */
reglages = { questions_client: { offrir: true, date: "oui", allergies: false, secret: true } };
const c = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify({ slug: "fleurs", action: "catalogue" }) }));
const cj = await c.json();
assert.deepEqual(cj.reglages.questions_client, { offrir: true, date: false, allergies: false, perso: false });
ok("réglages publics : questions du client en booléens seulement, aucune clé inconnue");
for (const [v, attendu] of [["cuisine", "cuisine"], ["auto", "auto"], ["<b>x</b>", undefined], [42, undefined]]) {
  reglages = { vocabulaire: v };
  const rr = await (await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify({ slug: "fleurs", action: "catalogue" }) }))).json();
  assert.equal(rr.reglages.vocabulaire, attendu, String(v));
}
ok("V170 : vocabulaire public limité aux valeurs connues");
console.log(`\nTOTAL ${n} contrôles OK`);
