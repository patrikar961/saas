// ShopTavitrine V176 — inscription autonome d'un commerçant.
// « disponible » : l'adresse de boutique est-elle libre ? (public, lecture seule)
// « creer »      : crée la boutique du compte connecté (e-mail confirmé), fermée jusqu'au paiement de l'offre choisie (V187).
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN.
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const SECTEURS = ["cafe", "restaurant", "fleuriste", "mode", "beaute", "bijoux", "maison", "alimentation", "tech", "sport", "animaux", "enfants",
  "livres", "artisanat", "jardin", "auto", "loisirs", "luxe", "general", "services"];
const RESERVES = ["admin", "api", "www", "app", "demo", "gestion", "reglages", "livreur", "inscription", "lancer", "shoptavitrine", "corner69",
  "support", "aide", "help", "contact", "static", "assets", "mail", "blog", "test", "stripe", "facturation", "compte", "login", "connexion"];
const headers = (origin: string | null) => ({
  ...(origin && allowedOrigin && origin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);
const slugValide = (s: string) => /^[a-z0-9][a-z0-9-]{1,48}$/.test(s) && !s.includes("--") && !s.endsWith("-");
const MESSAGES: Record<string, [number, string]> = {
  invalid_slug: [400, "Adresse de boutique invalide : lettres minuscules, chiffres et tirets (2 à 49 caractères)."],
  slug_taken: [409, "Cette adresse de boutique est déjà prise. Choisissez-en une autre."],
  invalid_name: [400, "Indiquez le nom de votre boutique (2 à 100 caractères)."],
  already_owner: [409, "Ce compte a déjà une boutique. Connectez-vous à votre espace commerçant."],
  invalid_user: [400, "Compte invalide."],
  invalid_offer: [400, "Choisissez l'offre Essentielle ou Complète."],
};

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin || allowedOrigin === "*") return reply({ ok: false, error: "Origine frontend non configurée." }, 503, origin);
  if (origin && origin !== allowedOrigin) {
    // V305 : trace de l'adresse refusée (diagnostic d'une inscription bloquée ; aucune donnée personnelle).
    console.warn("platform-signup origine refusée", String(origin).slice(0, 120));
    return reply({ ok: false, error: "Origine non autorisée." }, 403, origin);
  }
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply({ ok: false, error: "Méthode non autorisée." }, 405, origin);
  try {
    const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ ok: false, error: "Service non configuré." }, 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const raw = await req.text();
    if (raw.length > 4000) return reply({ ok: false, error: "Requête trop volumineuse." }, 413, origin);
    let body: Record<string, unknown>;
    try { const p = JSON.parse(raw); if (!p || typeof p !== "object" || Array.isArray(p)) throw 0; body = p; }
    catch { return reply({ ok: false, error: "Corps JSON invalide." }, 400, origin); }
    const action = str(body.action, 20);
    const slug = str(body.slug, 49).toLowerCase();

    if (action === "disponible") {
      if (!slugValide(slug)) return reply({ ok: true, disponible: false, raison: "invalid_slug" }, 200, origin);
      if (RESERVES.includes(slug)) return reply({ ok: true, disponible: false, raison: "slug_taken" }, 200, origin);
      const { data, error } = await db.from("platform_boutiques").select("id").eq("slug", slug).maybeSingle();
      if (error) throw error;
      return reply({ ok: true, disponible: !data, raison: data ? "slug_taken" : undefined }, 200, origin);
    }

    if (action === "creer") {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return reply({ ok: false, error: "Connexion requise." }, 401, origin);
      const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
      const user = ud?.user;
      if (ue || !user) return reply({ ok: false, error: "Session invalide. Reconnectez-vous." }, 401, origin);
      if (!user.email || !user.email_confirmed_at) return reply({ ok: false, error: "Confirmez d'abord votre adresse e-mail (lien reçu par e-mail)." }, 403, origin);
      if (body.cgu !== true) return reply({ ok: false, error: "Acceptez les conditions d'utilisation pour créer votre boutique." }, 400, origin);
      const secteur = SECTEURS.includes(str(body.secteur, 30)) ? str(body.secteur, 30) : "general";
      const offre = str(body.offre, 12) === "essentielle" ? "essentielle" : "complete";
      const { data, error } = await db.rpc("platform_signup_v187", {
        p_user_id: user.id, p_email: user.email, p_slug: slug, p_nom: str(body.nom, 100), p_secteur: secteur, p_offre: offre,
      });
      if (error) throw error;
      const r = (data && typeof data === "object") ? data as Record<string, unknown> : {};
      if (r.ok !== true) {
        const m = MESSAGES[String(r.reason)] ?? [409, "Création impossible."];
        return reply({ ok: false, error: m[1], reason: r.reason }, m[0], origin);
      }
      return reply({ ok: true, slug: r.slug, offre }, 200, origin);
    }
    return reply({ ok: false, error: "Action non autorisée." }, 400, origin);
  } catch (error) {
    console.error("platform-signup", error instanceof Error ? error.message : "erreur");
    return reply({ ok: false, error: "Erreur interne. Réessayez." }, 500, origin);
  }
});
