// ShopTavitrine V176 — abonnement du commerçant (Stripe).
// Le commerçant connecté ne gère QUE sa boutique (retrouvée par son compte, jamais par un identifiant du navigateur).
//   « etat »     : essai, abonnement, prochaine échéance, vitrine ouverte ou fermée.
//   « payer »    : ouvre le paiement Stripe (mensuel 29,90 € ou annuel 280 €). Pendant l'essai, le 1er paiement a lieu à la fin de l'essai.
//   « gerer »    : ouvre l'espace Stripe du client (carte, factures, résiliation).
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN, STRIPE_SECRET_KEY (saisi par le propriétaire de la plateforme).
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const FORMULES: Record<string, { montant: number; intervalle: "month" | "year"; libelle: string }> = {
  mensuel: { montant: 2990, intervalle: "month", libelle: "ShopTavitrine — abonnement mensuel" },
  annuel: { montant: 28000, intervalle: "year", libelle: "ShopTavitrine — abonnement annuel" },
};
const headers = (origin: string | null) => ({
  ...(origin && allowedOrigin && origin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);

async function stripe(chemin: string, params: Record<string, string>) {
  const cle = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const r = await fetch("https://api.stripe.com/v1/" + chemin, {
    method: "POST",
    headers: { Authorization: "Bearer " + cle, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("stripe " + r.status + " " + String(d?.error?.code ?? d?.error?.type ?? ""));
  return d as Record<string, unknown>;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin || allowedOrigin === "*") return reply({ ok: false, error: "Origine frontend non configurée." }, 503, origin);
  if (origin && origin !== allowedOrigin) return reply({ ok: false, error: "Origine non autorisée." }, 403, origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply({ ok: false, error: "Méthode non autorisée." }, 405, origin);
  try {
    const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ ok: false, error: "Service non configuré." }, 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return reply({ ok: false, error: "Connexion requise." }, 401, origin);
    const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
    const user = ud?.user;
    if (ue || !user) return reply({ ok: false, error: "Session expirée. Reconnectez-vous." }, 401, origin);

    let body: Record<string, unknown> = {};
    try { const p = JSON.parse(await req.text()); if (p && typeof p === "object" && !Array.isArray(p)) body = p; } catch { /* corps vide */ }
    const action = str(body.action, 20);

    // Boutique du compte (une seule par compte, contrainte en base).
    const { data: m, error: me } = await db.from("platform_boutique_memberships").select("boutique_id,email,statut,role").eq("user_id", user.id).maybeSingle();
    if (me) throw me;
    if (!m || m.role !== "owner" || m.statut !== "active") return reply({ ok: false, error: "Aucune boutique active pour ce compte." }, 403, origin);
    const bid: string = m.boutique_id;
    const [{ data: b, error: be }, { data: s, error: se }] = await Promise.all([
      db.from("platform_boutiques").select("slug,nom").eq("id", bid).maybeSingle(),
      db.from("platform_subscriptions").select("statut,formule,essai_fin,periode_fin,stripe_customer_id").eq("boutique_id", bid).maybeSingle(),
    ]);
    if (be) throw be; if (se) throw se;
    const configure = (Deno.env.get("STRIPE_SECRET_KEY") ?? "").startsWith("sk_");

    if (action === "etat") {
      const { data: ouverte, error: oe } = await db.rpc("platform_boutique_ouverte_v176", { p_boutique_id: bid });
      if (oe) throw oe;
      return reply({
        ok: true,
        abonnement: s ? { statut: s.statut, formule: s.formule, essai_fin: s.essai_fin, periode_fin: s.periode_fin, client: !!s.stripe_customer_id } : null,
        ouverte: ouverte !== false,
        prix: { mensuel: FORMULES.mensuel.montant / 100, annuel: FORMULES.annuel.montant / 100 },
        paiement_disponible: configure,
      }, 200, origin);
    }

    // Adresse de retour : uniquement sur le site de la plateforme.
    const retour = str(body.retour, 500);
    if (!retour.startsWith(allowedOrigin + "/")) return reply({ ok: false, error: "Adresse de retour invalide." }, 400, origin);
    if (!configure) return reply({ ok: false, error: "Le paiement en ligne n'est pas encore ouvert. Réessayez plus tard." }, 503, origin);

    if (action === "payer") {
      const formule = str(body.formule, 10);
      const f = FORMULES[formule];
      if (!f) return reply({ ok: false, error: "Choisissez la formule mensuelle ou annuelle." }, 400, origin);
      if (s && (s.statut === "active" || s.statut === "impayee") && s.stripe_customer_id) {
        return reply({ ok: false, error: "Votre abonnement est déjà en place : utilisez « Gérer mon abonnement »." }, 409, origin);
      }
      const p: Record<string, string> = {
        mode: "subscription",
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": "eur",
        "line_items[0][price_data][unit_amount]": String(f.montant),
        "line_items[0][price_data][recurring][interval]": f.intervalle,
        "line_items[0][price_data][product_data][name]": f.libelle,
        client_reference_id: bid,
        "metadata[boutique_id]": bid, "metadata[formule]": formule,
        "subscription_data[metadata][boutique_id]": bid, "subscription_data[metadata][formule]": formule,
        locale: "fr",
        success_url: retour + (retour.includes("?") ? "&" : "?") + "abonnement=ok",
        cancel_url: retour + (retour.includes("?") ? "&" : "?") + "abonnement=annule",
      };
      if (s?.stripe_customer_id) p.customer = s.stripe_customer_id; else p.customer_email = user.email ?? m.email;
      // Pendant l'essai : le premier prélèvement a lieu à la fin de l'essai (Stripe exige au moins 48 h d'écart).
      const finEssai = s?.statut === "essai" && s.essai_fin ? Date.parse(s.essai_fin) : 0;
      if (finEssai && finEssai - Date.now() > 49 * 3600_000) p["subscription_data[trial_end]"] = String(Math.floor(finEssai / 1000));
      const sess = await stripe("checkout/sessions", p);
      return reply({ ok: true, url: sess.url }, 200, origin);
    }

    if (action === "gerer") {
      if (!s?.stripe_customer_id) return reply({ ok: false, error: "Aucun abonnement à gérer pour l'instant." }, 409, origin);
      const port = await stripe("billing_portal/sessions", { customer: s.stripe_customer_id, return_url: retour, locale: "fr" });
      return reply({ ok: true, url: port.url }, 200, origin);
    }
    return reply({ ok: false, error: "Action non autorisée." }, 400, origin);
  } catch (error) {
    console.error("platform-billing", error instanceof Error ? error.message : "erreur");
    return reply({ ok: false, error: "Le service de paiement ne répond pas. Réessayez dans un instant." }, 502, origin);
  }
});
