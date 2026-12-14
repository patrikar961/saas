// ShopTavitrine V176 → V187 — événements Stripe : abonnements des commerçants et paiements uniques (offres, maintenance).
// Appelé par Stripe uniquement : la signature « Stripe-Signature » est vérifiée avec STRIPE_WEBHOOK_SECRET
// (HMAC-SHA256 de « horodatage.corps », tolérance 5 minutes). Aucun événement non signé n'est pris en compte.
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_SECRET_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function egal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function signatureValide(corps: string, entete: string, secret: string, maintenant = Date.now()) {
  const parts = entete.split(",").map((x) => x.trim().split("="));
  const t = parts.find((p) => p[0] === "t")?.[1] ?? "";
  const v1 = parts.filter((p) => p[0] === "v1").map((p) => p[1] ?? "");
  if (!/^\d{1,12}$/.test(t) || !v1.length) return false;
  if (Math.abs(maintenant / 1000 - Number(t)) > 300) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const attendu = hex(await crypto.subtle.sign("HMAC", k, enc.encode(t + "." + corps)));
  return v1.some((s) => egal(s, attendu));
}
async function abonnementStripe(id: string) {
  const r = await fetch("https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(id), {
    headers: { Authorization: "Bearer " + (Deno.env.get("STRIPE_SECRET_KEY") ?? "") },
  });
  if (!r.ok) throw new Error("stripe " + r.status);
  return await r.json() as Record<string, unknown>;
}
// Fin de période : champ de l'abonnement (anciennes versions de l'API) ou de sa première ligne (versions récentes).
function finPeriode(sub: Record<string, unknown>): string | null {
  let s = Number(sub.current_period_end) || 0;
  const items = isObj(sub.items) && Array.isArray(sub.items.data) ? sub.items.data as Record<string, unknown>[] : [];
  if (!s && items[0]) s = Number(items[0].current_period_end) || 0;
  return s ? new Date(s * 1000).toISOString() : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  if (!secret.startsWith("whsec_")) return reply({ error: "Webhook non configuré." }, 503);
  const corps = await req.text();
  if (corps.length > 200_000) return reply({ error: "Trop volumineux." }, 413);
  if (!(await signatureValide(corps, req.headers.get("Stripe-Signature") ?? "", secret))) return reply({ error: "Signature invalide." }, 400);
  try {
    const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ error: "Service non configuré." }, 503);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const evt = JSON.parse(corps) as Record<string, unknown>;
    const type = String(evt.type ?? "");
    const obj = isObj(evt.data) && isObj(evt.data.object) ? evt.data.object : {};
    const quand = evt.created ? new Date(Number(evt.created) * 1000).toISOString() : null;

    let sub: Record<string, unknown> | null = null;
    if (type === "checkout.session.completed") {
      // V187 : paiements uniques (Essentielle, différence Complète, installation Complète, maintenance).
      const metaS = isObj(obj.metadata) ? obj.metadata : {};
      const typeV187 = String(metaS.type ?? "");
      if (["essentielle", "complete", "passage", "maintenance"].includes(typeV187)) {
        if (obj.payment_status !== "paid") return reply({ received: true, ignored: "not_paid" });
        const bidS = String(metaS.boutique_id ?? obj.client_reference_id ?? "");
        if (!UUID.test(bidS)) return reply({ received: true, ignored: "no_store" });
        const { error: pe } = await db.rpc("platform_paiement_v187", {
          p_boutique_id: bidS, p_type: typeV187, p_session: String(obj.id ?? ""),
          p_montant: typeV187 === "complete" || typeV187 === "passage"
            ? Math.max(0, Number(obj.amount_total ?? 0) - 5000)   // la part unique (sans le 1er mois)
            : Number(obj.amount_total ?? 0),
          p_demande: String(metaS.demande ?? "").slice(0, 1000), p_customer: typeof obj.customer === "string" ? obj.customer : "",
        });
        if (pe) throw pe;
        if (obj.mode !== "subscription") return reply({ received: true, paiement: typeV187 });
      }
      if (obj.mode !== "subscription" || typeof obj.subscription !== "string") return reply({ received: true, ignored: "not_subscription" });
      sub = await abonnementStripe(obj.subscription);
    } else if (type === "customer.subscription.created" || type === "customer.subscription.updated" || type === "customer.subscription.deleted") {
      sub = obj;
    } else {
      return reply({ received: true, ignored: type });
    }
    const meta = isObj(sub.metadata) ? sub.metadata : {};
    const bid = String(meta.boutique_id ?? (type === "checkout.session.completed" ? obj.client_reference_id ?? "" : ""));
    if (!UUID.test(bid)) return reply({ received: true, ignored: "no_store" });
    const { data, error } = await db.rpc("platform_subscription_sync_v176", {
      p_boutique_id: bid,
      p_customer: typeof sub.customer === "string" ? sub.customer : "",
      p_subscription: typeof sub.id === "string" ? sub.id : "",
      p_statut_stripe: String(sub.status ?? ""),
      p_formule: String(meta.formule ?? ""),
      p_periode_fin: finPeriode(sub),
      p_evenement_le: quand,
    });
    if (error) throw error;
    return reply({ received: true, result: data });
  } catch (error) {
    // 500 : Stripe renverra l'événement plus tard.
    console.error("stripe-webhook", error instanceof Error ? error.message : "erreur");
    return reply({ error: "Erreur interne." }, 500);
  }
});
