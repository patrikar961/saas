import { createClient } from "npm:@supabase/supabase-js@2";

const configuredOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/$/, "");
const corsHeaders = (origin: string | null) => ({
  ...(origin && configuredOrigin && origin === configuredOrigin
    ? { "Access-Control-Allow-Origin": configuredOrigin }
    : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const fail = (message: string, status = 400, origin: string | null = null) => json({ error: message }, status, origin);
const now = () => new Date().toISOString();
const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const jsonBytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).byteLength;
const validRecordId = (v: string) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(v);

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  // Configuration CORS explicite obligatoire. Aucun wildcard n'est accepté.
  if (!configuredOrigin || configuredOrigin === "*") {
    return fail("Origine frontend non configurée côté serveur.", 503, origin);
  }
  if (origin && origin !== configuredOrigin) {
    return fail("Origine non autorisée.", 403, origin);
  }
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin), status: origin ? 204 : 200 });
  }
  if (req.method !== "POST") return fail("Méthode non autorisée.", 405, origin);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return fail("Authentification requise.", 401, origin);
    const declaredLength = Number(req.headers.get("Content-Length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > 32768) {
      return fail("Requête trop volumineuse.", 413, origin);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return fail("Service central non configuré.", 503, origin);

    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const token = authorization.slice(7);
    const { data: authData, error: authError } = await db.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return fail("Session invalide ou expirée.", 401, origin);

    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).byteLength > 32768) {
      return fail("Requête trop volumineuse.", 413, origin);
    }
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return fail("Corps JSON invalide.", 400, origin);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return fail("Corps JSON invalide.", 400, origin);
    }
    const slug = str(body.slug, 49).toLowerCase();
    const resource = str(body.resource, 24);
    const action = str(body.action, 12);
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return fail("Identifiant de boutique invalide.", 400, origin);
    const allowedActions: Record<string, string[]> = {
      products: ["list", "save", "delete"],
      categories: ["list", "save", "delete"],
      orders: ["list", "set-status"],
      settings: ["get", "save"],
      drivers: ["list", "save", "delete"],
      payments: ["list", "save", "delete"],
      reviews: ["list", "save", "delete"],
      referrals: ["list", "save", "delete"],
      notifications: ["list", "save", "delete"],
    };
    if (!allowedActions[resource] || !allowedActions[resource].includes(action)) {
      return fail("Action non autorisée pour cette ressource.", 400, origin);
    }
    if (body.data !== undefined && !isObject(body.data)) return fail("Données invalides.", 400, origin);
    if (body.data !== undefined && jsonBytes(body.data) > 16000) return fail("Données trop volumineuses.", 413, origin);

    const { data: boutique, error: boutiqueError } = await db.from("platform_boutiques")
      .select("id,statut,central_runtime_status").eq("slug", slug).maybeSingle();
    if (boutiqueError) throw boutiqueError;
    if (!boutique || boutique.statut !== "active") return fail("Boutique indisponible.", 404, origin);

    const { data: membership, error: membershipError } = await db.from("platform_boutique_memberships")
      .select("role,statut").eq("boutique_id", boutique.id).eq("user_id", user.id).maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership || membership.statut !== "active" || membership.role !== "owner") {
      return fail("Vous n'êtes pas autorisé à gérer cette boutique.", 403, origin);
    }
    if (boutique.central_runtime_status !== "ready") {
      return fail("Le runtime central n'a pas encore été validé pour cette boutique.", 409, origin);
    }

    const tables: Record<string, string> = {
      products: "tenant_products",
      categories: "tenant_categories",
      orders: "tenant_orders",
      settings: "tenant_settings",
      drivers: "tenant_business_records",
      payments: "tenant_business_records",
      reviews: "tenant_business_records",
      referrals: "tenant_business_records",
      notifications: "tenant_business_records",
    };
    const table = tables[resource];
    if (!table) return fail("Ressource inconnue.", 400, origin);

    // V48 : espace de stockage métier tenant-aware pour les modules historiques
    // non encore migrés. Le type de ressource est allowlisté et le tenant
    // provient exclusivement du membership résolu ci-dessus.
    const businessResources = ["drivers", "payments", "reviews", "referrals", "notifications"];
    if (businessResources.includes(resource)) {
      if (action === "list") {
        const { data, error } = await db.from("tenant_business_records")
          .select("id,donnees,cree_le,maj_le")
          .eq("boutique_id", boutique.id).eq("ressource", resource)
          .order("maj_le", { ascending: false }).limit(300);
        if (error) throw error;
        return json({ items: data ?? [] }, 200, origin);
      }
      const recordId = str(body.id || (isObject(body.data) ? body.data.id : ""), 120);
      if (!recordId || !validRecordId(recordId)) return fail("Identifiant métier invalide.", 400, origin);
      if (action === "delete") {
        const { data, error } = await db.from("tenant_business_records").delete()
          .eq("boutique_id", boutique.id).eq("ressource", resource).eq("id", recordId)
          .select("id").maybeSingle();
        if (error) throw error;
        if (!data) return fail("Enregistrement introuvable dans cette boutique.", 404, origin);
        return json({ deleted: true }, 200, origin);
      }
      if (action === "save") {
        if (!isObject(body.data) || jsonBytes(body.data) > 12000) {
          return fail("Données métier invalides ou trop volumineuses.", 400, origin);
        }
        const payload = { ...body.data };
        delete payload.boutique_id;
        delete payload.ressource;
        payload.id = recordId;
        const { data, error } = await db.from("tenant_business_records").upsert({
          boutique_id: boutique.id, ressource: resource, id: recordId,
          donnees: payload, maj_le: now(),
        }, { onConflict: "boutique_id,ressource,id" })
          .select("id,donnees,cree_le,maj_le").single();
        if (error) throw error;
        return json({ item: data }, 200, origin);
      }
      return fail("Action métier non prise en charge.", 400, origin);
    }

    // Le client ne choisit jamais la table ni le boutique_id : ces valeurs
    // sont résolues et imposées exclusivement côté serveur.
    if (resource === "settings") {
      if (action === "get") {
        const { data, error } = await db.from(table).select("donnees,version,maj_le")
          .eq("boutique_id", boutique.id).maybeSingle();
        if (error) throw error;
        return json({ settings: data ?? { donnees: {}, version: 1, maj_le: null } }, 200, origin);
      }
      if (action === "save") {
        if (!isObject(body.data) || jsonBytes(body.data) > 12000) return fail("Réglages invalides ou trop volumineux.", 400, origin);
        if (body.data.catalogue_medias !== undefined) {
          if (!Array.isArray(body.data.catalogue_medias) || body.data.catalogue_medias.length > 20) {
            return fail("Les médias du catalogue sont limités à 20 éléments.", 400, origin);
          }
          for (const [index, media] of body.data.catalogue_medias.entries()) {
            if (!isObject(media) || !["image", "video"].includes(str(media.type, 8))) return fail(`Média catalogue ${index + 1} invalide.`, 400, origin);
            const path = str(media.path, 500);
            if (!path.startsWith(`${boutique.id}/catalog/`) || path.includes("..")) return fail(`Chemin du média catalogue ${index + 1} invalide.`, 400, origin);
            const { data: publicData } = db.storage.from("corner69-tenant-media").getPublicUrl(path);
            media.url = publicData.publicUrl;
            media.name = str(media.name, 180);
          }
        }
        // La sauvegarde et la purge GPS sont exécutées dans une seule
        // transaction SQL. Évite un état partiel (réglages sauvés, purge échouée).
        const { data, error } = await db.rpc("tenant_settings_save_atomic", {
          p_boutique_id: boutique.id,
          p_donnees: body.data,
        });
        if (error) throw error;
        if (!isObject(data) || !isObject(data.settings)) {
          throw new Error("Réponse invalide de la sauvegarde transactionnelle des réglages.");
        }
        return json({ settings: data.settings }, 200, origin);
      }
      return fail("Action non autorisée pour les réglages.", 400, origin);
    }

    if (action === "list") {
      const columns = resource === "orders"
        ? "id,ref,statut,client,lignes,totaux,cree_le,maj_le"
        : resource === "products"
          ? "id,nom,rayon,prix,stock,contenu,actif,cree_le,maj_le"
          : "id,nom,emoji,position,maj_le";
      let query = db.from(table).select(columns).eq("boutique_id", boutique.id);
      if (resource === "orders") query = query.order("cree_le", { ascending: false }).limit(200);
      else query = query.order(resource === "products" ? "nom" : "position", { ascending: true }).limit(500);
      const { data, error } = await query;
      if (error) throw error;
      return json({ items: data ?? [] }, 200, origin);
    }

    const id = str(body.id, 120);
    const data = isObject(body.data) ? body.data : {};
    if (id && !validRecordId(id)) return fail("Identifiant d'enregistrement invalide.", 400, origin);
    if (action === "delete" && resource !== "products" && resource !== "categories") {
      return fail("Suppression non autorisée pour cette ressource.", 400, origin);
    }
    if (action === "delete") {
      if (!id) return fail("Identifiant requis.", 400, origin);
      const { error } = await db.from(table).delete().eq("boutique_id", boutique.id).eq("id", id);
      if (error) throw error;
      return json({ deleted: true }, 200, origin);
    }

    if (resource === "products" && action === "save") {
      const productId = id || str(data.id, 120);
      const name = str(data.nom, 160);
      const price = Number(data.prix);
      if (!productId || !validRecordId(productId) || !name || !Number.isFinite(price) ||
          price < 0 || price > 10000000 || Math.round(price * 100) !== price * 100) {
        return fail("Produit invalide : identifiant, nom et prix (0 à 10 000 000 €, 2 décimales maximum) requis.", 400, origin);
      }
      if ((data.stock !== undefined && !isObject(data.stock)) ||
          (data.contenu !== undefined && !isObject(data.contenu))) return fail("Stock ou contenu invalide.", 400, origin);
      // Les variantes sont des données métier saisies par le commerçant :
      // validation serveur obligatoire, même si l'interface les contrôle déjà.
      const contenu = isObject(data.contenu) ? data.contenu : {};
      if (contenu.description !== undefined &&
          (typeof contenu.description !== "string" || contenu.description.length > 5000)) {
        return fail("Description invalide (5 000 caractères maximum).", 400, origin);
      }
      if (contenu.media_gallery !== undefined) {
        if (!Array.isArray(contenu.media_gallery) || contenu.media_gallery.length > 30) {
          return fail("Galerie invalide : 30 médias maximum par produit.", 400, origin);
        }
        for (const [index, media] of contenu.media_gallery.entries()) {
          if (!isObject(media) || !["image", "video"].includes(str(media.type, 8))) return fail(`Média produit ${index + 1} invalide.`, 400, origin);
          const path = str(media.path, 500);
          if (!path.startsWith(`${boutique.id}/products/${productId}/`) || path.includes("..")) return fail(`Chemin du média produit ${index + 1} invalide.`, 400, origin);
          const { data: publicData } = db.storage.from("corner69-tenant-media").getPublicUrl(path);
          media.url = publicData.publicUrl;
          media.name = str(media.name, 180);
        }
      }
      if (contenu.options !== undefined) {
        if (!Array.isArray(contenu.options) || contenu.options.length > 100) {
          return fail("Variantes invalides : un tableau de 100 éléments maximum est requis.", 400, origin);
        }
        const optionIds = new Set<string>();
        for (const [index, option] of contenu.options.entries()) {
          if (!isObject(option)) return fail(`Variante ${index + 1} invalide.`, 400, origin);
          const optionId = str(option.id, 120);
          const optionName = str(option.nom, 100);
          const optionPrice = Number(option.prix);
          if (!validRecordId(optionId) || !optionName ||
              !Number.isFinite(optionPrice) || optionPrice < 0 || optionPrice > 10000000 ||
              Math.round(optionPrice * 100) !== optionPrice * 100 || optionIds.has(optionId)) {
            return fail(`Variante ${index + 1} invalide : identifiant unique, nom et prix à deux décimales maximum requis.`, 400, origin);
          }
          optionIds.add(optionId);
        }
      }
      const row = {
        boutique_id: boutique.id, id: productId, nom: name,
        rayon: str(data.rayon, 80) || "divers", prix: price,
        stock: data.stock ?? {},
        contenu: data.contenu ?? {},
        actif: data.actif !== false, maj_le: now(),
      };
      const { data: saved, error } = await db.from(table).upsert(row, { onConflict: "boutique_id,id" }).select("*").single();
      if (error) throw error;
      return json({ item: saved }, 200, origin);
    }

    if (resource === "categories" && action === "save") {
      const categoryId = id || str(data.id, 120);
      const name = str(data.nom, 100);
      if (!categoryId || !validRecordId(categoryId) || !name) return fail("Catégorie invalide : identifiant et nom requis.", 400, origin);
      const position = data.position === undefined ? 0 : Number(data.position);
      if (!Number.isInteger(position) || position < -10000 || position > 10000) return fail("Position de catégorie invalide.", 400, origin);
      const { data: saved, error } = await db.from(table).upsert({
        boutique_id: boutique.id, id: categoryId, nom: name,
        emoji: str(data.emoji, 16), position,
        maj_le: now(),
      }, { onConflict: "boutique_id,id" }).select("*").single();
      if (error) throw error;
      return json({ item: saved }, 200, origin);
    }

    if (resource === "orders" && action === "set-status") {
      const allowed = ["en_cours", "confirmee", "preparee", "expediee", "livree", "annulee", "archivee"];
      const status = str(data.statut, 24);
      if (!id || !allowed.includes(status)) return fail("Statut de commande invalide.", 400, origin);

      // V99 : la transition propriétaire partage le verrou boutique du GPS,
      // de la tournée et des lectures commerçant. Aucun statut terminal ne
      // peut donc changer en parallèle d'une validation d'affectation/position.
      const { data: result, error } = await db.rpc("tenant_business_order_set_status_atomic_v99", {
        p_boutique_id: boutique.id,
        p_order_id: id,
        p_new_status: status,
      });
      if (error) {
        if (["22023", "P0001"].includes(String(error.code))) {
          return fail("Transition refusée ou commande modifiée. Actualisez la liste avant de réessayer.", 409, origin);
        }
        throw error;
      }
      if (!isObject(result)) throw new Error("Réponse invalide de la transition atomique de commande.");
      if (result.reason === "not_found") return fail("Commande introuvable dans cette boutique.", 404, origin);
      if (result.reason === "invalid_transition") {
        return fail("Transition refusée : " + str(result.previous, 24) + " → " + status + ". Suivez les étapes de traitement dans l'ordre.", 409, origin);
      }
      if (!isObject(result.item)) throw new Error("Commande non retournée après transition atomique.");
      return json({ item: result.item }, 200, origin);
    }

    return fail("Action non prise en charge.", 400, origin);
  } catch (error) {
    console.error("tenant-business-api", error);
    return fail("Erreur interne du service métier.", 500, origin);
  }
});
