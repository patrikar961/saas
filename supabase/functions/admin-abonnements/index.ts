// ShopTavitrine V177 — console d'administration : abonnements des boutiques.
//   GET  : état de l'abonnement de chaque boutique (essai, payé, en retard, résilié, accès libre).
//   POST { action: "prolonger", slug, jours } : ouvre gratuitement (formule Complète) une boutique pendant 1 à 90 jours.
//   V187 : offre de chaque boutique (Essentielle, Complète, non réglée) et demandes de maintenance ;
//   POST { action: "traiter", id } : marque une demande de maintenance comme traitée.
// Réservé aux comptes listés dans ADMIN_USER_IDS (vérifié avant toute lecture).
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN, ADMIN_USER_IDS.
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const headers = (origin: string | null) => ({
  ...(origin && allowedOrigin && origin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const MESSAGES: Record<string, string> = {
  invalid_days: "Indiquez entre 1 et 90 jours.",
  no_subscription: "Cette boutique est en accès libre (sans abonnement) : rien à prolonger.",
  paid_subscription: "Cette boutique a un abonnement payé en cours : rien à prolonger.",
};

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin || allowedOrigin === "*") return reply({ error: "Service indisponible." }, 503, origin);
  if (origin && origin !== allowedOrigin) return reply({ error: "Origine non autorisée." }, 403, origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "GET" && req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405, origin);
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return reply({ error: "Authentification requise." }, 401, origin);
    const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const adminIds = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!url || !serviceKey || !adminIds.length) return reply({ error: "Service indisponible." }, 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
    if (ue || !ud?.user || !adminIds.includes(ud.user.id)) return reply({ error: "Accès administrateur refusé." }, 403, origin);

    const { data: boutiques, error: be } = await db.from("platform_boutiques").select("id,slug,nom");
    if (be) throw be;
    const parSlug = new Map((boutiques ?? []).map((b: Record<string, string>) => [b.slug, b]));

    if (req.method === "POST") {
      let body: Record<string, unknown> = {};
      try { const p = await req.json(); if (p && typeof p === "object" && !Array.isArray(p)) body = p; } catch { /* corps invalide */ }
      if (body.action === "traiter") {
        const id = String(body.id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "Demande invalide." }, 400, origin);
        const { error } = await db.from("platform_paiements").update({ traite: true }).eq("id", id).eq("type", "maintenance");
        if (error) throw error;
        return reply({ ok: true }, 200, origin);
      }
      if (body.action !== "prolonger") return reply({ error: "Action non autorisée." }, 400, origin);
      const b = parSlug.get(String(body.slug ?? "").trim().toLowerCase());
      if (!b) return reply({ error: "Boutique introuvable." }, 404, origin);
      const jours = Math.trunc(Number(body.jours));
      const { data, error } = await db.rpc("platform_trial_extend_v177", { p_boutique_id: b.id, p_jours: jours });
      if (error) throw error;
      const r = (data && typeof data === "object") ? data as Record<string, unknown> : {};
      if (r.ok !== true) return reply({ error: MESSAGES[String(r.reason)] ?? "Prolongation impossible.", reason: r.reason }, 409, origin);
      return reply({ ok: true, slug: b.slug, essai_fin: r.essai_fin }, 200, origin);
    }

    const { data: abos, error: ae } = await db.from("platform_subscriptions").select("boutique_id,statut,offre,formule,essai_fin,periode_fin,installation_payee_le,stripe_customer_id");
    if (ae) throw ae;
    const parId = new Map((abos ?? []).map((a: Record<string, unknown>) => [a.boutique_id, a]));
    const { data: demandes, error: de } = await db.from("platform_paiements").select("id,boutique_id,demande,montant_centimes,paye_le")
      .eq("type", "maintenance").eq("traite", false).order("paye_le", { ascending: true }).limit(200);
    if (de) throw de;
    const abonnements = await Promise.all((boutiques ?? []).map(async (b: Record<string, string>) => {
      const a = parId.get(b.id) as Record<string, unknown> | undefined;
      const { data: offre } = await db.rpc("platform_offre_v187", { p_boutique_id: b.id });
      const maintenance = (demandes ?? []).filter((d: Record<string, unknown>) => d.boutique_id === b.id)
        .map((d: Record<string, unknown>) => ({ id: d.id, demande: d.demande, payee: Number(d.montant_centimes) > 0, le: d.paye_le }));
      if (!a) return { slug: b.slug, statut: "libre", offre: "complete", ouverte: true, maintenance };
      return { slug: b.slug, statut: a.statut, offre: String(offre ?? ""), offre_choisie: a.offre || "", formule: a.formule || "", essai_fin: a.essai_fin,
        periode_fin: a.periode_fin, installation_payee: !!a.installation_payee_le, client_stripe: !!a.stripe_customer_id, ouverte: offre !== "aucune", maintenance };
    }));
    return reply({ abonnements }, 200, origin);
  } catch (error) {
    console.error("admin-abonnements", error instanceof Error ? error.message : "erreur");
    return reply({ error: "Erreur serveur." }, 500, origin);
  }
});
