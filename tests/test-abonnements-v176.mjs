/* V176 → V187 — offres (Essentielle 350 € une fois / Complète 450 € + 50 €/mois) et inscription : VRAI code de platform-signup, platform-billing, stripe-webhook et tenant-storefront-api
   (esbuild), base et Stripe simulés. La logique SQL (création atomique, essai, ouverture, synchronisation) est testée en base
   en transaction annulée (18 scénarios). */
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
const compiler = (fn) => { const out = path.join(mkdtempSync(path.join(tmpdir(), "ab-")), "fn.mjs");
  execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/" + fn + "/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
    "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]); return out; };
const env = { ADMIN_ORIGIN: "https://x.io", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k", COURIER_SECRET_PEPPER: "p".repeat(40),
  STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_WEBHOOK_SECRET: "whsec_secret" };
let handler; const stripeAppels = []; const rpcs = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
let stripeRep = {};
globalThis.fetch = async (u, o = {}) => {
  stripeAppels.push({ u: String(u), body: o.body ? Object.fromEntries(new URLSearchParams(o.body)) : null, auth: o.headers?.Authorization });
  const cle = Object.keys(stripeRep).find((k) => String(u).includes(k));
  const v = cle ? stripeRep[cle] : { id: "x" };
  return { ok: true, status: 200, json: async () => v };
};
let user = null, membre = null, abo = null, boutique = { slug: "ma-boutique", nom: "Ma boutique" }, rpcRep = {}, existant = null;
const q = (data) => { const o = { select: () => o, eq: () => o, gte: () => o, order: () => o, limit: () => o, in: () => o,
  maybeSingle: async () => ({ data, error: null }), single: async () => ({ data, error: null }), then: (r) => r({ data: data ? [data] : [], count: 0, error: null }) }; return o; };
globalThis.__db = {
  auth: { getUser: async (t) => (t === "bon" && user ? { data: { user }, error: null } : { data: { user: null }, error: { message: "bad" } }) },
  from: (t) => t === "platform_boutique_memberships" ? q(membre) : t === "platform_subscriptions" ? q(abo)
    : t === "platform_boutiques" ? q(existant) : q(null),
  rpc: async (n, a) => { rpcs.push([n, a]); const v = typeof rpcRep[n] === "function" ? rpcRep[n](a) : rpcRep[n]; return { data: v ?? null, error: null }; },
};
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
const appel = async (corps, jeton, entetes = {}) => {
  rpcs.length = 0; stripeAppels.length = 0;
  const h = { Origin: "https://x.io", ...entetes }; if (jeton) h.Authorization = "Bearer " + jeton;
  const r = await handler(new Request("https://f/x", { method: "POST", headers: h, body: typeof corps === "string" ? corps : JSON.stringify(corps) }));
  return { status: r.status, body: await r.json() };
};

/* ---------------- Inscription ---------------- */
await import(pathToFileURL(compiler("platform-signup")).href);
existant = null;
let r = await appel({ action: "disponible", slug: "Cafe--port" });
assert.equal(r.body.disponible, false);
r = await appel({ action: "disponible", slug: "admin" }); assert.equal(r.body.disponible, false);
r = await appel({ action: "disponible", slug: "cafe-du-port" }); assert.equal(r.body.disponible, true);
existant = { id: "b0" }; r = await appel({ action: "disponible", slug: "gazier" }); assert.equal(r.body.disponible, false); existant = null;
ok("disponibilité de l'adresse : format, adresses réservées, adresse déjà prise");
r = await appel({ action: "creer", slug: "cafe-du-port", nom: "Café", cgu: true });
assert.equal(r.status, 401); assert.equal(rpcs.length, 0);
user = { id: "u1", email: "lea@x.fr", email_confirmed_at: null };
r = await appel({ action: "creer", slug: "cafe-du-port", nom: "Café", cgu: true }, "bon");
assert.equal(r.status, 403); assert.match(r.body.error, /Confirmez/); assert.equal(rpcs.length, 0);
user.email_confirmed_at = "2026-12-11T10:00:00Z";
r = await appel({ action: "creer", slug: "cafe-du-port", nom: "Café", cgu: false }, "bon");
assert.equal(r.status, 400); assert.equal(rpcs.length, 0);
ok("création refusée sans connexion, sans e-mail confirmé ou sans acceptation des conditions");
rpcRep.platform_signup_v187 = { ok: true, slug: "cafe-du-port", boutique_id: "b1" };
r = await appel({ action: "creer", slug: "Cafe-du-Port", nom: "Café du Port", secteur: "piratage", offre: "essentielle", cgu: true, boutique_id: "autre", user_id: "pirate" }, "bon");
assert.equal(r.status, 200); assert.equal(r.body.slug, "cafe-du-port"); assert.equal(r.body.offre, "essentielle");
assert.deepEqual(rpcs[0], ["platform_signup_v187", { p_user_id: "u1", p_email: "lea@x.fr", p_slug: "cafe-du-port", p_nom: "Café du Port", p_secteur: "general", p_offre: "essentielle" }]);
r = await appel({ action: "creer", slug: "cafe-du-port", nom: "Café du Port", offre: "gratuite", cgu: true }, "bon");
assert.equal(rpcs[0][1].p_offre, "complete");
ok("création : compte et e-mail pris du jeton (jamais du navigateur), métier inconnu → « general », offre choisie (inconnue → Complète), pas d'essai");
rpcRep.platform_signup_v187 = { ok: false, reason: "already_owner" };
r = await appel({ action: "creer", slug: "autre", nom: "Autre", cgu: true }, "bon");
assert.equal(r.status, 409); assert.match(r.body.error, /déjà une boutique/);
r = await appel({ action: "supprimer" }, "bon"); assert.equal(r.status, 400);
r = await appel({ action: "disponible", slug: "x" }, null, { Origin: "https://pirate.io" }); assert.equal(r.status, 403);
ok("un compte = une boutique ; action inconnue et autre site refusés");

/* ---------------- Offres et paiements (V187) ---------------- */
await import(pathToFileURL(compiler("platform-billing")).href + "?b");
user = { id: "u1", email: "lea@x.fr", email_confirmed_at: "x" }; membre = null;
r = await appel({ action: "etat" }, "bon"); assert.equal(r.status, 403);
membre = { boutique_id: "b1", email: "lea@x.fr", statut: "active", role: "owner" };
abo = { statut: "attente", offre: "essentielle", essai_fin: null, periode_fin: null, installation_payee_le: null, stripe_customer_id: "" };
rpcRep.platform_offre_v187 = "aucune";
r = await appel({ action: "etat", boutique_id: "autre" }, "bon");
assert.equal(r.body.offre, "aucune"); assert.equal(r.body.ouverte, false); assert.equal(r.body.abonnement.offre_choisie, "essentielle");
/* V223 : offre de lancement (149 € jusqu'au 31/01/2027 inclus, heure de Paris), puis 450 €. */
const LANCEMENT = Date.now() < Date.parse("2027-02-01T00:00:00+01:00");
assert.deepEqual(r.body.prix, { essentielle: 350, complete_installation: LANCEMENT ? 149 : 450, complete_mois: 50, passage: 100, maintenance: 50,
  complete_installation_normal: 450, lancement_fin: LANCEMENT ? "2027-01-31" : null }); assert.equal(r.body.paiement_disponible, true);
assert.ok(rpcs.some((x) => x[0] === "platform_offre_v187" && x[1].p_boutique_id === "b1")); assert.equal("stripe_customer_id" in r.body.abonnement, false);
ok("état : boutique retrouvée par le compte (pas par le navigateur), offre non réglée = vitrine fermée, prix 350 / 450 + 50 / 100 / 50 €, identifiant Stripe non exposé");
r = await appel({ action: "payer", offre: "essentielle", retour: "https://pirate.io/x" }, "bon"); assert.equal(r.status, 400); assert.equal(stripeAppels.length, 0);
r = await appel({ action: "payer", offre: "gratuite", retour: "https://x.io/saas/gestion.html?boutique=b" }, "bon"); assert.equal(r.status, 400);
ok("paiement : adresse de retour hors du site et offre inconnue refusées");
stripeRep = { "checkout/sessions": { url: "https://checkout.stripe.com/c/pay/cs_1" } };
r = await appel({ action: "payer", offre: "essentielle", retour: "https://x.io/saas/gestion.html?boutique=ma-boutique" }, "bon");
assert.equal(r.body.url, "https://checkout.stripe.com/c/pay/cs_1");
let p = stripeAppels[0].body;
assert.equal(stripeAppels[0].auth, "Bearer sk_test_abc"); assert.equal(p.mode, "payment");
assert.equal(p["line_items[0][price_data][unit_amount]"], "35000"); assert.equal(p["line_items[0][price_data][recurring][interval]"], undefined);
assert.equal(p["metadata[type]"], "essentielle"); assert.equal(p["metadata[boutique_id]"], "b1"); assert.equal(p.client_reference_id, "b1"); assert.equal(p.customer_email, "lea@x.fr");
assert.equal(p.success_url, "https://x.io/saas/gestion.html?boutique=ma-boutique&paiement=ok");
assert.ok(rpcs.some((x) => x[0] === "platform_offre_choisir_v187" && x[1].p_offre === "essentielle"));
ok("Essentielle : 350 € en un seul paiement, boutique liée, retour sur l'espace commerçant");
abo = { ...abo, stripe_customer_id: "cus_9" };
r = await appel({ action: "payer", offre: "complete", retour: "https://x.io/saas/gestion.html" }, "bon");
p = stripeAppels[0].body;
assert.equal(p.mode, "subscription"); assert.equal(p["line_items[0][price_data][unit_amount]"], LANCEMENT ? "14900" : "45000");
assert.match(p["line_items[0][price_data][product_data][name]"], LANCEMENT ? /offre de lancement/ : /installation/); assert.equal(p["line_items[0][price_data][recurring][interval]"], undefined);
assert.equal(p["line_items[1][price_data][unit_amount]"], "5000"); assert.equal(p["line_items[1][price_data][recurring][interval]"], "month");
assert.equal(p["subscription_data[metadata][formule]"], "complete"); assert.equal(p["subscription_data[trial_end]"], undefined);
assert.equal(p.customer, "cus_9"); assert.equal(p.customer_email, undefined);
ok("Complète : " + (LANCEMENT ? "149 € (offre de lancement)" : "450 €") + " d'installation + 50 €/mois dans le même paiement, sans essai ; client Stripe réutilisé");
/* V223 : après le 31 janvier 2027, le prix normal revient tout seul. */
{ const vrai = Date.now; Date.now = () => Date.parse("2027-02-01T00:00:01+01:00"); stripeAppels.length = 0;
  r = await appel({ action: "payer", offre: "complete", retour: "https://x.io/saas/gestion.html" }, "bon");
  assert.equal(stripeAppels[0].body["line_items[0][price_data][unit_amount]"], "45000");
  r = await appel({ action: "etat" }, "bon"); assert.equal(r.body.prix.complete_installation, 450); assert.equal(r.body.prix.lancement_fin, null);
  Date.now = () => Date.parse("2027-01-31T23:59:00+01:00"); stripeAppels.length = 0;
  r = await appel({ action: "payer", offre: "complete", retour: "https://x.io/saas/gestion.html" }, "bon");
  assert.equal(stripeAppels[0].body["line_items[0][price_data][unit_amount]"], "14900");
  Date.now = vrai; }
ok("V223 : 149 € jusqu'au 31 janvier 2027 23 h 59 (Paris), 450 € dès le 1er février, sans rien changer");
rpcRep.platform_offre_v187 = "essentielle";
r = await appel({ action: "payer", offre: "complete", retour: "https://x.io/a" }, "bon"); assert.equal(r.status, 409); assert.equal(stripeAppels.length, 0);
r = await appel({ action: "passer", retour: "https://x.io/saas/gestion.html" }, "bon");
p = stripeAppels[0].body;
assert.equal(p["line_items[0][price_data][unit_amount]"], "10000"); assert.equal(p["line_items[1][price_data][unit_amount]"], "5000"); assert.equal(p["metadata[type]"], "passage");
ok("déjà payée : pas de second paiement d'offre ; passage Essentielle → Complète = 100 € + 50 €/mois");
r = await appel({ action: "maintenance", demande: "abc", retour: "https://x.io/a" }, "bon"); assert.equal(r.status, 400);
r = await appel({ action: "maintenance", demande: "Changer le logo de la vitrine", retour: "https://x.io/saas/gestion.html" }, "bon");
p = stripeAppels[0].body;
assert.equal(p.mode, "payment"); assert.equal(p["line_items[0][price_data][unit_amount]"], "5000"); assert.equal(p["metadata[type]"], "maintenance");
assert.equal(p["metadata[demande]"], "Changer le logo de la vitrine");
ok("Essentielle : une intervention de maintenance est payée 50 €, avec la demande jointe");
rpcRep.platform_offre_v187 = "complete"; rpcRep.platform_paiement_v187 = { ok: true };
abo = { ...abo, statut: "active" };
r = await appel({ action: "maintenance", demande: "Ajouter une rubrique" }, "bon");
assert.equal(r.body.incluse, true); assert.equal(stripeAppels.length, 0);
const rp = rpcs.find((x) => x[0] === "platform_paiement_v187"); assert.equal(rp[1].p_montant, 0); assert.match(rp[1].p_session, /^incluse:/);
r = await appel({ action: "passer", retour: "https://x.io/a" }, "bon"); assert.equal(r.status, 409);
stripeRep = { "billing_portal/sessions": { url: "https://billing.stripe.com/p/session/x" } };
r = await appel({ action: "gerer", retour: "https://x.io/saas/gestion.html" }, "bon");
assert.equal(r.body.url, "https://billing.stripe.com/p/session/x"); assert.equal(stripeAppels[0].body.customer, "cus_9");
ok("Complète : maintenance incluse (demande enregistrée sans paiement) ; « Mes paiements » ouvre l'espace client Stripe de SA boutique");
env.STRIPE_SECRET_KEY = "";
r = await appel({ action: "etat" }, "bon"); assert.equal(r.body.paiement_disponible, false);
rpcRep.platform_offre_v187 = "aucune";
r = await appel({ action: "payer", offre: "essentielle", retour: "https://x.io/a" }, "bon"); assert.equal(r.status, 503);
env.STRIPE_SECRET_KEY = "sk_test_abc";
ok("sans clé Stripe : paiement annoncé comme indisponible, rien n'est appelé");

/* ---------------- Webhook Stripe ---------------- */
await import(pathToFileURL(compiler("stripe-webhook")).href + "?w");
const signer = (corps, t = Math.floor(Date.now() / 1000), secret = "whsec_secret") => `t=${t},v1=${createHmac("sha256", secret).update(t + "." + corps).digest("hex")}`;
const hook = async (evt, sig) => { const c = JSON.stringify(evt); rpcs.length = 0; stripeAppels.length = 0;
  const res = await handler(new Request("https://f/w", { method: "POST", headers: { "Stripe-Signature": sig ?? signer(c) }, body: c }));
  return { status: res.status, body: await res.json() }; };
const sub = { id: "sub_1", customer: "cus_1", status: "active", metadata: { boutique_id: "11111111-1111-4111-8111-111111111111", formule: "annuel" },
  items: { data: [{ current_period_end: 1800000000 }] } };
const evt = { id: "evt_1", created: 1797000000, type: "customer.subscription.updated", data: { object: sub } };
rpcRep.platform_subscription_sync_v176 = { ok: true, statut: "active" };
r = await hook(evt, "t=1,v1=abc"); assert.equal(r.status, 400); assert.equal(rpcs.length, 0);
r = await hook(evt, signer(JSON.stringify(evt), Math.floor(Date.now() / 1000), "whsec_autre")); assert.equal(r.status, 400);
r = await hook(evt, signer(JSON.stringify(evt), Math.floor(Date.now() / 1000) - 400)); assert.equal(r.status, 400); assert.equal(rpcs.length, 0);
ok("webhook : signature absente, fausse ou trop ancienne (> 5 min) → refusé, rien n'est écrit");
r = await hook(evt);
assert.equal(r.status, 200);
assert.deepEqual(rpcs[0], ["platform_subscription_sync_v176", { p_boutique_id: "11111111-1111-4111-8111-111111111111", p_customer: "cus_1", p_subscription: "sub_1",
  p_statut_stripe: "active", p_formule: "annuel", p_periode_fin: new Date(1800000000 * 1000).toISOString(), p_evenement_le: new Date(1797000000 * 1000).toISOString() }]);
ok("abonnement mis à jour : boutique, client, statut, formule, échéance (format récent de l'API) et date de l'événement transmis");
stripeRep = { "subscriptions/sub_2": { ...sub, id: "sub_2", status: "trialing", current_period_end: 1790000000, items: { data: [] } } };
r = await hook({ id: "evt_2", created: 1797000001, type: "checkout.session.completed", data: { object: { mode: "subscription", subscription: "sub_2", client_reference_id: "x" } } });
assert.equal(stripeAppels[0].u, "https://api.stripe.com/v1/subscriptions/sub_2"); assert.equal(rpcs[0][1].p_statut_stripe, "trialing");
assert.equal(rpcs[0][1].p_periode_fin, new Date(1790000000 * 1000).toISOString());
ok("paiement terminé : l'abonnement est relu chez Stripe avant d'être enregistré (ancien format d'échéance aussi)");
r = await hook({ id: "evt_3", created: 1, type: "invoice.paid", data: { object: {} } }); assert.equal(r.body.ignored, "invoice.paid"); assert.equal(rpcs.length, 0);
r = await hook({ id: "evt_4", created: 1, type: "customer.subscription.deleted", data: { object: { ...sub, metadata: { boutique_id: "pas-un-uuid" } } } });
assert.equal(r.body.ignored, "no_store"); assert.equal(rpcs.length, 0);
ok("événements sans intérêt ou sans boutique valide : acceptés mais ignorés");

rpcRep.platform_paiement_v187 = { ok: true };
const bidW = "11111111-1111-4111-8111-111111111111";
r = await hook({ id: "evt_5", created: 1797000002, type: "checkout.session.completed", data: { object: { id: "cs_ess", mode: "payment", payment_status: "unpaid", amount_total: 35000, metadata: { boutique_id: bidW, type: "essentielle" } } } });
assert.equal(r.body.ignored, "not_paid"); assert.equal(rpcs.length, 0);
r = await hook({ id: "evt_6", created: 1797000003, type: "checkout.session.completed", data: { object: { id: "cs_ess", mode: "payment", payment_status: "paid", amount_total: 35000, customer: "cus_e", metadata: { boutique_id: bidW, type: "essentielle" } } } });
assert.deepEqual(rpcs[0], ["platform_paiement_v187", { p_boutique_id: bidW, p_type: "essentielle", p_session: "cs_ess", p_montant: 35000, p_demande: "", p_customer: "cus_e" }]);
assert.equal(rpcs.length, 1);
r = await hook({ id: "evt_7", created: 1797000004, type: "checkout.session.completed", data: { object: { id: "cs_m", mode: "payment", payment_status: "paid", amount_total: 5000, metadata: { boutique_id: bidW, type: "maintenance", demande: "Logo" } } } });
assert.equal(rpcs[0][1].p_type, "maintenance"); assert.equal(rpcs[0][1].p_demande, "Logo");
ok("V187 : paiement unique enregistré seulement s'il est payé (Essentielle, maintenance avec sa demande)");
stripeRep = { "subscriptions/sub_c": { ...sub, id: "sub_c", metadata: { boutique_id: bidW, formule: "complete" } } };
r = await hook({ id: "evt_8", created: 1797000005, type: "checkout.session.completed", data: { object: { id: "cs_c", mode: "subscription", subscription: "sub_c", payment_status: "paid", amount_total: 50000, metadata: { boutique_id: bidW, type: "complete" } } } });
assert.equal(rpcs[0][0], "platform_paiement_v187"); assert.equal(rpcs[0][1].p_montant, 45000);
assert.equal(rpcs[1][0], "platform_subscription_sync_v176"); assert.equal(rpcs[1][1].p_formule, "complete");
ok("V187 : Complète = installation enregistrée (450 €) puis mensualité synchronisée");

/* ---------------- Vitrine fermée ---------------- */
await import(pathToFileURL(compiler("tenant-storefront-api")).href + "?s");
globalThis.__db.from = (t) => t === "platform_boutiques" ? q({ id: "b1", nom: "B", statut: "active", central_runtime_status: "ready" }) : q(null);
const vit = async (corps) => appel({ slug: "ma-boutique", ...corps });
rpcRep.platform_boutique_ouverte_v176 = false;
for (const action of ["catalogue", "create-order", "booking-slots", "create-booking", "verify-referral"]) {
  r = await vit({ action }); assert.equal(r.status, 403, action); assert.equal(r.body.reason, "store_closed");
}
r = await vit({ action: "track", ref: "ABCDEFGH12", token: "t".repeat(40) }); assert.notEqual(r.body.reason, "store_closed");
ok("boutique fermée : plus de catalogue, de commande ni de réservation ; le suivi des commandes passées reste possible");
rpcRep.platform_boutique_ouverte_v176 = true;
r = await vit({ action: "catalogue" }); assert.equal(r.status, 200);
rpcRep.platform_boutique_ouverte_v176 = null;
r = await vit({ action: "catalogue" }); assert.equal(r.status, 200);
ok("boutique ouverte (ou réponse vide) : catalogue normal");
console.log(n + " vérifications abonnements V176 réussies.");
