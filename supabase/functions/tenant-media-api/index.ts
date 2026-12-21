import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "corner69-tenant-media";
const configuredOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/$/, "");
const corsHeaders = (origin: string | null) => ({
  ...(origin && configuredOrigin && origin === configuredOrigin ? { "Access-Control-Allow-Origin": configuredOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const fail = (message: string, status = 400, origin: string | null = null) => json({ error: message }, status, origin);
const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // V289 : son de la boutique
const validId = (v: string) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(v);
const extByType: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov",
  // V289 : son de la boutique (le dossier de stockage accepte ces formats depuis la migration V289).
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg",
  "audio/wav": "wav", "audio/x-wav": "wav", "audio/webm": "weba",
};
const FORMATS_ACCEPTES = "Format refusé. Images JPEG, PNG, WebP, GIF, AVIF, vidéos MP4, WebM ou MOV et sons MP3, M4A, AAC, OGG ou WAV acceptés.";
const genre = (type: string) => type.startsWith("video/") ? "video" : type.startsWith("audio/") ? "audio" : "image";

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!configuredOrigin || configuredOrigin === "*") return fail("Origine frontend non configurée côté serveur.", 503, origin);
  if (origin && origin !== configuredOrigin) return fail("Origine non autorisée.", 403, origin);
  if (req.method === "OPTIONS") return new Response(origin ? null : "ok", { headers: corsHeaders(origin), status: origin ? 204 : 200 });
  if (req.method !== "POST") return fail("Méthode non autorisée.", 405, origin);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return fail("Authentification requise.", 401, origin);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return fail("Service central non configuré.", 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await db.auth.getUser(authorization.slice(7));
    const user = authData?.user;
    if (authError || !user) return fail("Session invalide ou expirée.", 401, origin);

    const form = await req.formData();
    const slug = str(form.get("slug"), 49).toLowerCase();
    const action = str(form.get("action"), 16);
    const scope = str(form.get("scope"), 16);
    const productId = str(form.get("product_id"), 120);
    const categoryId = str(form.get("category_id"), 120);
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return fail("Identifiant de boutique invalide.", 400, origin);
    const { data: boutique, error: boutiqueError } = await db.from("platform_boutiques")
      .select("id,statut,central_runtime_status").eq("slug", slug).maybeSingle();
    if (boutiqueError) throw boutiqueError;
    if (!boutique || boutique.statut !== "active") return fail("Boutique indisponible.", 404, origin);
    const { data: membership, error: membershipError } = await db.from("platform_boutique_memberships")
      .select("role,statut").eq("boutique_id", boutique.id).eq("user_id", user.id).maybeSingle();
    if (membershipError) throw membershipError;
    // V224 : propriétaire, ou assistance ShopTavitrine autorisée par le commerçant (et encore valide).
    if (!membership || membership.statut !== "active" || membership.role !== "owner") {
      const admins = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      const { data: fin } = admins.includes(user.id) ? await db.rpc("platform_assistance_fin_v224", { p_boutique_id: boutique.id }) : { data: null };
      if (!fin) return fail("Vous n'êtes pas autorisé à gérer cette boutique.", 403, origin);
      if (action !== "sign") {
        const { error: je } = await db.from("platform_support_journal").insert({ boutique_id: boutique.id, admin_id: user.id, ressource: "photos", action: action || "envoi" });
        if (je) throw je;
      }
    }
    if (boutique.central_runtime_status !== "ready") return fail("Le runtime central n'est pas prêt.", 409, origin);

    const storage = db.storage.from(BUCKET);
    if (action === "delete") {
      const path = str(form.get("path"), 500);
      if (!path || !path.startsWith(`${boutique.id}/`) || path.includes("..")) return fail("Chemin média invalide.", 400, origin);
      const { error } = await storage.remove([path]);
      if (error) throw error;
      return json({ deleted: true }, 200, origin);
    }
    if (!["upload", "sign"].includes(action) || !["product", "catalog", "category", "sound"].includes(scope)) return fail("Action média invalide.", 400, origin);
    if (scope === "product" && !validId(productId)) return fail("Identifiant produit invalide.", 400, origin);
    if (scope === "category" && !validId(categoryId)) return fail("Identifiant de catégorie invalide.", 400, origin);
    const folder = scope === "product" ? `products/${productId}` : scope === "category" ? `categories/${categoryId}` : scope === "sound" ? "sons" : "catalog";
    /* V181 : les gros fichiers (vidéos de téléphone) partent directement vers le stockage avec une
       autorisation d'envoi à usage unique, limitée à ce chemin de la boutique. Le stockage applique
       lui-même la taille maximale et les formats autorisés du dossier. */
    if (action === "sign") {
      const type = str(form.get("type"), 40).toLowerCase();
      const ext = extByType[type];
      if (!ext) return fail(FORMATS_ACCEPTES, 415, origin);
      const g = genre(type);
      // V289 : un son ne va que dans le dossier des sons, et le dossier des sons n'accepte que des sons.
      if ((g === "audio") !== (scope === "sound")) return fail(FORMATS_ACCEPTES, 415, origin);
      const size = Number(form.get("size") ?? "0");
      const maxBytes = g === "video" ? MAX_VIDEO_BYTES : g === "audio" ? MAX_AUDIO_BYTES : 8 * 1024 * 1024;
      if (!Number.isFinite(size) || size < 1 || size > maxBytes) return fail(g === "video" ? "Vidéo limitée à 50 Mo." : g === "audio" ? "Son limité à 10 Mo." : "Image limitée à 8 Mo.", 413, origin);
      const path = `${boutique.id}/${folder}/${crypto.randomUUID()}.${ext}`;
      const { data: signed, error: signError } = await storage.createSignedUploadUrl(path);
      if (signError || !signed) throw signError ?? new Error("signature");
      const { data: publicData } = storage.getPublicUrl(path);
      return json({
        upload: { url: signed.signedUrl, path },
        media: { type: g, url: publicData.publicUrl, path, name: str(form.get("name"), 180), mime: type, size },
      }, 200, origin);
    }
    const file = form.get("file");
    if (!(file instanceof File)) return fail("Fichier manquant.", 400, origin);
    const type = file.type.toLowerCase();
    const ext = extByType[type];
    if (!ext) return fail(FORMATS_ACCEPTES, 415, origin);
    const g = genre(type);
    if ((g === "audio") !== (scope === "sound")) return fail(FORMATS_ACCEPTES, 415, origin);
    const maxBytes = g === "video" ? 4 * 1024 * 1024 : g === "audio" ? MAX_AUDIO_BYTES : 8 * 1024 * 1024;
    if (file.size < 1 || file.size > maxBytes) return fail(g === "video" ? "Vidéo limitée à 4 Mo." : g === "audio" ? "Son limité à 10 Mo." : "Image limitée à 8 Mo.", 413, origin);
    const path = `${boutique.id}/${folder}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await storage.upload(path, await file.arrayBuffer(), {
      contentType: type, cacheControl: "31536000", upsert: false,
    });
    if (uploadError) throw uploadError;
    const { data: publicData } = storage.getPublicUrl(path);
    return json({ media: { type: g, url: publicData.publicUrl, path, name: str(file.name, 180), mime: type, size: file.size } }, 200, origin);
  } catch (error) {
    console.error("tenant-media-api", error);
    return fail("Opération média impossible. Réessayez.", 500, origin);
  }
});
