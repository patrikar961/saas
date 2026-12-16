/* V175 — pages légales : VRAI code de tenant-storefront-api (esbuild) + module docs/legal.js.
   La logique d'affichage est testée dans le navigateur (e2e). */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const compiler = (fn) => { const out = path.join(mkdtempSync(path.join(tmpdir(), "lg-")), "fn.mjs");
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
  rpc: async (n, a) => { rpcs.push([n, a]); const v = typeof rpcRep[n] === "function" ? rpcRep[n](a) : rpcRep[n]; return { data: v ?? null, error: null }; },
};
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

await import(pathToFileURL(compiler("tenant-storefront-api")).href);
const vitrine = async (body) => {
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io" }, body: JSON.stringify({ slug: "boutique-test", ...body }) }));
  return { status: r.status, body: await r.json() }; };

/* 1. Serveur : liste blanche des informations légales. */
reglages = {};
let r = await vitrine({ action: "catalogue" });
assert.equal(r.status, 200); assert.equal("mentions_legales" in r.body.reglages, false);
ok("sans informations légales : rien n'est ajouté au catalogue (rétrocompatible)");
reglages = { mentions_legales: { statut: "societe", nom: "Café Lorient SAS", siret: "123 456 789 00012", adresse: "12 rue du Port, Lorient", email: "contact@cafe.fr",
  mediateur_site: "javascript:alert(1)", secret_interne: "ne doit pas sortir", tva: "FR" + "1".repeat(60), franchise_tva: "oui" } };
r = await vitrine({ action: "catalogue" });
const ml = r.body.reglages.mentions_legales;
assert.equal(ml.nom, "Café Lorient SAS"); assert.equal(ml.statut, "societe"); assert.equal(ml.mediateur_site, ""); assert.equal("secret_interne" in ml, false);
assert.equal(ml.tva.length, 20); assert.equal(ml.franchise_tva, false);
ok("serveur : champs connus seulement, longueurs bornées, lien du médiateur non http refusé, booléen strict");

/* 2. Module vitrine/gestion. */
globalThis.window = {};
await import(pathToFileURL(path.join(ICI, "..", "docs", "legal.js")).href);
const L = globalThis.window.STVLegal;
assert.deepEqual(L.manquants({}), ["nom et prénom", "SIRET", "adresse", "e-mail", "numéro de TVA (ou cocher la franchise en base de TVA)", "médiateur de la consommation"]);
const complet = { statut: "entrepreneur", nom: "Léa Martin", siret: "12345678900012", adresse: "1 rue A, Lorient", email: "lea@x.fr", franchise_tva: true, mediateur_nom: "CM2C", mediateur_site: "https://www.cm2c.net" };
assert.deepEqual(L.manquants(complet), []);
assert.ok(L.manquants({ ...complet, statut: "societe" }).includes("forme juridique"));
ok("informations manquantes listées en clair ; complet = rien à signaler");

const reg = { nom: "Café <Lorient>", livraison: { zone: "Lorient", frais: 3.5, gratuiteAPartirDe: 45, minimum: 15 }, infos: { retour: "Produit non ouvert." },
  rendez_vous: { actif: true, annulation_client: true, annulation_heures: 24 }, verification_clients: { actif: true } };
const m = L.mentions(complet, reg);
assert.match(m, /Léa Martin/); assert.match(m, /12345678900012/); assert.match(m, /293 B/); assert.match(m, /Café &lt;Lorient&gt;/); assert.doesNotMatch(m, /<Lorient>/);
assert.match(m, /ShopTavitrine/); assert.doesNotMatch(m, /supabase/i);
ok("mentions légales : identité du vendeur, franchise de TVA, hébergement ShopTavitrine, texte échappé, aucun nom technique");

const c = L.cgv(complet, reg);
assert.match(c, /14 jours/); assert.match(c, /L221-28/); assert.match(c, /3,50 €/); assert.match(c, /45,00 €/); assert.match(c, /15,00 €/);
assert.match(c, /24 heure\(s\) avant/); assert.match(c, /Produit non ouvert\./); assert.match(c, /CM2C/); assert.match(c, /L217-3/);
const nums = [...c.matchAll(/Article (\d+)/g)].map(x => +x[1]); assert.deepEqual(nums, nums.map((_, i) => i + 1));
assert.doesNotMatch(L.cgv(complet, { ...reg, rendez_vous: { actif: false } }), /Rendez-vous/);
ok("CGV : rétractation et exceptions, frais et minimum de la boutique, annulation des rendez-vous, garanties, médiateur, articles numérotés");

const p = L.confidentialite(complet, reg);
assert.match(p, /pièce d'identité/); assert.match(p, /espace privé, sans adresse publique/); assert.match(p, /effacés dès que la boutique a pris sa décision, et au plus tard 7 jours/); // V230 assert.match(p, /CNIL/); assert.match(p, /api-adresse\.data\.gouv\.fr/);
assert.doesNotMatch(L.confidentialite(complet, { ...reg, verification_clients: { actif: false } }), /pièce d'identité/);
assert.doesNotMatch(p, /supabase/i);
ok("confidentialité : vérification d'identité expliquée seulement si activée, services tiers, droits et CNIL");
assert.match(L.mentions({}, {}), /le site de la boutique/i);
ok("informations vides : les pages restent lisibles, sans « undefined »");
assert.doesNotMatch(L.mentions({}, {}) + L.cgv({}, {}) + L.confidentialite({}, {}), /undefined|null|NaN/);
console.log(n + " vérifications pages légales V175 réussies.");
