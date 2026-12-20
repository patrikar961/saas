import { createClient } from "npm:@supabase/supabase-js@2";

// Résolution publique d'une boutique par slug ou domaine vérifié.
// Aucun secret, token Telegram, clé service_role ou identifiant Supabase client
// n'est renvoyé. Le runtime métier reste fermé tant que la migration tenant-aware
// des tables/RPC et sa recette RLS ne sont pas terminées.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const validHost = (value: string) => value.length <= 253 && value.length >= 4 &&
  value.split(".").length >= 2 && value.split(".").every(label =>
    label.length >= 1 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label));

// V161 : préchargeur personnalisé (liste blanche). L'image n'est acceptée que si elle a été déposée
// dans l'espace médias de CETTE boutique ; l'adresse publique est recalculée ici, jamais reprise du navigateur.
const STYLES_PL = ["anneau", "arc", "double", "orbite", "points", "vague", "barre", "remplissage", "pulsation", "battement",
  "halo", "ondes", "rebond", "flottement", "rotation", "eclat", "fondu", "zoom"];
const FORMES_PL = ["arrondi", "cercle", "carre", "libre"];
const HEX_PL = /^#[0-9a-fA-F]{6}$/;
const bornePl = (v: unknown, min: number, max: number, d: number) => {
  const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
// deno-lint-ignore no-explicit-any
async function prechargeurPublic(db: any, id: string, nomBoutique: string) {
  try {
    const { data } = await db.from("tenant_settings").select("donnees").eq("boutique_id", id).maybeSingle();
    const d = data && typeof data.donnees === "object" && data.donnees ? data.donnees : {};
    const p = d.prechargeur && typeof d.prechargeur === "object" ? d.prechargeur : null;
    if (!p) return { pl: null, logo: null };
    const chemin = p.image && typeof p.image === "object" ? String(p.image.path ?? "") : "";
    const okImage = new RegExp("^" + id + "/catalog/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp|gif|avif)$", "i").test(chemin);
    const image = okImage ? { url: db.storage.from("corner69-tenant-media").getPublicUrl(chemin).data.publicUrl } : null;
    // V252 : le logo déposé reste utilisable (logo en fond, couleurs du site) même si le préchargeur n'est pas activé.
    const logo = image;
    if (p.actif !== true) return { pl: null, logo };
    const pl = {
      actif: true,
      style: STYLES_PL.includes(p.style) ? p.style : "anneau",
      forme: FORMES_PL.includes(p.forme) ? p.forme : "arrondi",
      image,
      taille_logo: bornePl(p.taille_logo, 40, 240, 112),
      taille: bornePl(p.taille, 50, 200, 100),
      couleur: HEX_PL.test(String(p.couleur ?? "")) ? p.couleur : "",
      fond: HEX_PL.test(String(p.fond ?? "")) ? p.fond : "",
      nom: p.nom !== false,
      titre: String((typeof d.nom === "string" && d.nom.trim()) || nomBoutique || "").slice(0, 60),
    };
    return { pl, logo };
  } catch { return { pl: null, logo: null }; }
}

// V210 : nom public du bot Telegram qui écrira au client (bouton « Trouver mon ID » du formulaire de commande).
// Bot propre du commerçant s'il est actif, sinon bot partagé de la plateforme. Le nom d'un bot est public ; jamais son jeton.
let botPartage: string | null = null;
async function nomBotPartage(): Promise<string> {
  if (botPartage !== null) return botPartage;
  const env = (Deno.env.get("TELEGRAM_SHARED_BOT_USERNAME") ?? "").replace(/^@/, "").trim();
  if (/^[A-Za-z0-9_]{5,64}$/.test(env)) return (botPartage = env);
  const jeton = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "";
  if (!jeton) return (botPartage = "");
  try {
    const r = await fetch(`https://api.telegram.org/bot${jeton}/getMe`, { signal: AbortSignal.timeout(3000) });
    const j = await r.json();
    const u = String(j?.result?.username ?? "");
    return (botPartage = /^[A-Za-z0-9_]{5,64}$/.test(u) ? u : "");
  } catch { return ""; }
}
// deno-lint-ignore no-explicit-any
async function botClient(b: any): Promise<string> {
  const propre = String(b.telegram_bot_username ?? "").replace(/^@/, "");
  if (b.telegram_mode === "own" && b.telegram_active && /^[A-Za-z0-9_]{5,64}$/.test(propre)) return propre;
  if (b.telegram_mode === "shared" && b.telegram_shared_allowed !== false) return await nomBotPartage();
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ error: "Méthode non autorisée." }, 405);
  try {
    const requestUrl = new URL(req.url);
    const slug = requestUrl.searchParams.get("slug")?.trim().toLowerCase() ?? "";
    const host = (requestUrl.searchParams.get("host") ?? "").trim().toLowerCase().replace(/:\d+$/, "");
    if (!slug && !validHost(host)) return json({ error: "Fournis un identifiant ou un domaine valide." }, 400);
    if (slug && !/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return json({ error: "Identifiant de boutique invalide." }, 400);
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return json({ error: "Résolveur central non configuré." }, 503);
    const db = createClient(url, key, { auth: { persistSession: false } });

    let boutiqueId = "";
    if (slug) {
      const { data, error } = await db.from("platform_boutiques").select("id").eq("slug", slug).maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "Cette boutique n'existe pas." }, 404);
      boutiqueId = data.id;
    } else {
      const { data, error } = await db.from("platform_boutique_domains")
        .select("boutique_id").eq("hostname", host).eq("statut", "verified").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "Ce domaine n'est pas associé à une boutique active ou vérifiée." }, 404);
      boutiqueId = data.boutique_id;
    }

    const { data: boutique, error } = await db.from("platform_boutiques")
      .select("id,slug,nom,secteur,template_id,statut,central_runtime_status,exemple,bouton_ajout,telegram_mode,telegram_active,telegram_bot_username,telegram_shared_allowed")
      .eq("id", boutiqueId).maybeSingle();
    if (error) throw error;
    if (!boutique || boutique.statut !== "active") return json({ error: "Cette boutique n'est pas disponible." }, 404);
    if (boutique.central_runtime_status !== "ready") {
      return json({
        error: "Cette boutique est enregistrée, mais son moteur de données centralisé est encore en préparation. Elle sera ouverte après validation de l'isolation des données.",
        code: "TENANT_RUNTIME_NOT_READY",
        boutique: { id: boutique.id, slug: boutique.slug, nom: boutique.nom, secteur: boutique.secteur, template_id: boutique.template_id },
        runtime_ready: false,
      }, 503);
    }
    // V187 : fonctions de la formule Complète (bot Telegram de suivi, notifications sur téléphone).
    const { data: offre } = await db.rpc("platform_offre_v187", { p_boutique_id: boutique.id });
    const complete = offre !== "essentielle";   // en cas de doute, rien n'est retiré au client
    // V189 : modèles de vitrine proposés à cette boutique (galerie réglée par l'administrateur).
    let modeles = null;
    try { const { data } = await db.rpc("platform_modeles_boutique_v189", { p_boutique_id: boutique.id }); modeles = data ?? null; } catch { modeles = null; }
    const bot = complete && boutique.exemple !== true ? await botClient(boutique) : "";
    const plPublic = await prechargeurPublic(db, boutique.id, boutique.nom);
    return json({
      boutique: { id: boutique.id, slug: boutique.slug, nom: boutique.nom, secteur: boutique.secteur, template_id: boutique.template_id,
        prechargeur: plPublic.pl, ...(plPublic.logo ? { logo: plPublic.logo } : {}), fonctions: { bot: complete, notifications: complete }, modeles,
        ...(boutique.exemple === true ? { exemple: true } : {}),
        ...(boutique.bouton_ajout ? { bouton_ajout: boutique.bouton_ajout } : {}),
        ...(bot ? { telegram_bot: bot } : {}) },
      runtime_ready: true,
    });
  } catch (error) {
    console.error("boutique-resolve", error);
    return json({ error: "Impossible de résoudre cette boutique." }, 500);
  }
});
