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
      .select("id,slug,nom,secteur,template_id,statut,central_runtime_status")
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
    return json({
      boutique: { id: boutique.id, slug: boutique.slug, nom: boutique.nom, secteur: boutique.secteur, template_id: boutique.template_id },
      runtime_ready: true,
    });
  } catch (error) {
    console.error("boutique-resolve", error);
    return json({ error: "Impossible de résoudre cette boutique." }, 500);
  }
});
