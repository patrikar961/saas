// ShopTavitrine V177 — console d'administration : abonnements des boutiques.
//   GET  : état de l'abonnement de chaque boutique (essai, payé, en retard, résilié, accès libre).
//   POST { action: "prolonger", slug, jours } : prolonge l'essai d'une boutique (1 à 90 jours).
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

    const { data: abos, error: ae } = await db.from("platform_subscriptions").select("boutique_id,statut,formule,essai_fin,periode_fin,stripe_customer_id");
    if (ae) throw ae;
    const parId = new Map((abos ?? []).map((a: Record<string, unknown>) => [a.boutique_id, a]));
    const maintenant = Date.now();
    const abonnements = (boutiques ?? []).map((b: Record<string, string>) => {
      const a = parId.get(b.id) as Record<string, unknown> | undefined;
      if (!a) return { slug: b.slug, statut: "libre", ouverte: true };
      const essaiFin = a.essai_fin ? Date.parse(String(a.essai_fin)) : 0;
      const ouverte = a.statut === "active" || a.statut === "impayee" || (a.statut === "essai" && essaiFin > maintenant);
      return { slug: b.slug, statut: a.statut, formule: a.formule || "", essai_fin: a.essai_fin, periode_fin: a.periode_fin, client_stripe: !!a.stripe_customer_id, ouverte };
    });
    return reply({ abonnements }, 200, origin);
  } catch (error) {
    console.error("admin-abonnements", error instanceof Error ? error.message : "erreur");
    return reply({ error: "Erreur serveur." }, 500, origin);
  }
});
