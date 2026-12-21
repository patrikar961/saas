import { createClient } from "npm:@supabase/supabase-js@2";
import { lireGarde, validerGarde } from "./garde.ts";
import { boutonsSuivi, esc, messagePerso, notifyClient, prenomClient, reglagesBot, resolveBot, sendTelegram, signatureBot } from "./notify.ts";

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
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256hex = async (v: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
async function encryptToken(token: string) {
  const raw = Uint8Array.from(atob(Deno.env.get("PLATFORM_ENCRYPTION_KEY") ?? ""), (c) => c.charCodeAt(0));
  if (raw.length !== 32) throw new Error("no_key");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(token)));
  const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
  return { cipher: b64(cipher), iv: b64(iv) };
}
// V188 : le bot du commerçant est branché sur ShopTavitrine (même gestion des commandes que le bot partagé).
// Adresse dédiée à la boutique + clé propre à la boutique : un bot ne peut agir que sur SA boutique.
async function brancherBotPropre(token: string, boutiqueId: string): Promise<boolean> {
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "", base = Deno.env.get("SUPABASE_URL") ?? "";
  if (secret.length < 16 || !base) return false;
  const appel = (m: string, corps: unknown) => fetch(`https://api.telegram.org/bot${token}/${m}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps),
  }).then((r) => r.json()).catch(() => ({ ok: false }));
  const w = await appel("setWebhook", {
    url: `${base}/functions/v1/telegram-link?b=${boutiqueId}`, secret_token: await sha256hex("own:" + boutiqueId + ":" + secret),
    allowed_updates: ["message", "callback_query"], drop_pending_updates: true,
  });
  await appel("setMyCommands", { commands: [{ command: "start", description: "Démarrer" }, { command: "commandes", description: "Mes commandes (commerçant)" }] });
  return !!w.ok;
}
const ETAPES_CLIENT: Record<string, string> = {
  confirmee: "✅ Commande confirmée", preparee: "📦 Votre commande est prête, elle part bientôt en livraison.", expediee: "🚚 Votre commande est en route.",
  livree: "🎯 Commande livrée. Merci de votre confiance !", annulee: "❌ Commande annulée",
};
// V166 : le message suit le mode de la commande (retrait, envoi de colis ou livraison).
const ETAPES_MODE: Record<string, Record<string, string>> = {
  meetup: { preparee: "🛍️ Votre commande est prête : vous pouvez venir la chercher.", expediee: "🤝 La boutique vous attend au point de rendez-vous.",
    livree: "🎯 Commande remise. Merci et à bientôt !" },
  envoi: { preparee: "📦 Votre colis est prêt, il part bientôt.", expediee: "📦 Votre colis a été expédié.", livree: "🎯 Colis livré. Merci de votre confiance !" },
};
const messageEtape = (status: string, mode: unknown) => (ETAPES_MODE[String(mode)] ?? {})[status] ?? ETAPES_CLIENT[status];
// V170 : parcours par métier — même table que docs/parcours-metier.js (vocabulaire « cuisine » / « confection »).
const VOCABULAIRE_METIER: Record<string, string> = { cafe: "cuisine", restaurant: "cuisine", fleuriste: "confection", artisanat: "confection", bijoux: "confection" };
const ETAPES_VOCABULAIRE: Record<string, Record<string, string>> = {
  cuisine: { confirmee: "👨‍🍳 Commande acceptée : nous la préparons." },
  confection: { confirmee: "✂️ Commande acceptée : nous la confectionnons." },
};
function vocabulaireBoutique(donnees: unknown): string {
  const d = isObject(donnees) ? donnees : {};
  const v = typeof d.vocabulaire === "string" ? d.vocabulaire : "auto";
  if (v === "standard" || ETAPES_VOCABULAIRE[v]) return v;
  const secteur = isObject(d.infos) && typeof d.infos.secteur === "string" ? d.infos.secteur : "";
  return VOCABULAIRE_METIER[secteur] ?? "standard";
}
// deno-lint-ignore no-explicit-any
async function prevenirClient(db: any, boutiqueId: string, item: any, titre: string, libelle = "Commande", slug = "", signature = "") {
  const cl = item && typeof item.client === "object" && item.client ? item.client : {};
  if (cl.contact_canal !== "telegram" || !/^[1-9][0-9]{4,19}$/.test(String(cl.contact_valeur ?? ""))) return;
  // V184 : bouton « Suivre ma commande » sous le message (commandes seulement, pas les rendez-vous).
  const boutons = libelle === "Commande" && slug ? boutonsSuivi(slug, String(item.ref ?? "")) : undefined;
  await notifyClient(db, boutiqueId, String(cl.contact_valeur), `${titre}\n${libelle} <code>${esc(item.ref)}</code>${signature}`, boutons);
}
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
    return new Response(origin ? null : "ok", { headers: corsHeaders(origin), status: origin ? 204 : 200 });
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
      orders: ["list", "set-status", "set-payment", "pcs-codes", "verif-client", "stats", "export"],
      settings: ["get", "save"],
      drivers: ["list", "save", "delete"],
      payments: ["list", "save", "delete"],
      reviews: ["list", "save", "delete"],
      referrals: ["list"],
      notifications: ["list", "save", "delete"],
      telegram: ["get", "save", "link-code", "test"],
      bookings: ["list", "set-status"],
      assistance: ["get", "autoriser", "arreter"],
    };
    if (!allowedActions[resource] || !allowedActions[resource].includes(action)) {
      return fail("Action non autorisée pour cette ressource.", 400, origin);
    }
    if (body.data !== undefined && !isObject(body.data)) return fail("Données invalides.", 400, origin);
    if (body.data !== undefined && jsonBytes(body.data) > 16000) return fail("Données trop volumineuses.", 413, origin);

    const { data: boutique, error: boutiqueError } = await db.from("platform_boutiques")
      .select("id,nom,statut,central_runtime_status").eq("slug", slug).maybeSingle();
    if (boutiqueError) throw boutiqueError;
    if (!boutique || boutique.statut !== "active") return fail("Boutique indisponible.", 404, origin);

    const { data: membership, error: membershipError } = await db.from("platform_boutique_memberships")
      .select("role,statut").eq("boutique_id", boutique.id).eq("user_id", user.id).maybeSingle();
    if (membershipError) throw membershipError;
    /* V224 : accès assistance — un administrateur ShopTavitrine (ADMIN_USER_IDS) peut gérer la boutique
       seulement si le commerçant l'a autorisé et que l'autorisation est encore valide. Jamais d'identifiants partagés. */
    const proprietaire = !!membership && membership.statut === "active" && membership.role === "owner";
    let assistanceFin: string | null = null;
    if (!proprietaire) {
      const admins = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      if (admins.includes(user.id)) {
        const { data: fin, error: fe } = await db.rpc("platform_assistance_fin_v224", { p_boutique_id: boutique.id });
        if (fe) throw fe;
        assistanceFin = fin ? String(fin) : null;
      }
      if (!assistanceFin) return fail("Vous n'êtes pas autorisé à gérer cette boutique.", 403, origin);
    }
    const assistance = !proprietaire;
    if (assistance) {
      // Ni Telegram (les alertes du commerçant ne doivent jamais partir chez l'assistance), ni gestion des autorisations.
      if ((resource === "telegram" && action !== "get") || (resource === "assistance" && action !== "get")) {
        return fail("Cette action est réservée au commerçant.", 403, origin);
      }
      if (!["list", "get", "stats"].includes(action)) {
        const { error: je } = await db.from("platform_support_journal").insert({ boutique_id: boutique.id, admin_id: user.id, ressource: resource, action });
        if (je) throw je;
      }
    }

    /* ---------- V224 : autorisation d'assistance (le commerçant décide, l'assistance consulte seulement) ---------- */
    if (resource === "assistance") {
      if (action === "autoriser") {
        const d = isObject(body.data) ? body.data : {};
        const heures = Number(d.heures);
        if (![24, 168, 720].includes(heures)) return fail("Durée invalide.", 400, origin);
        const maintenant = new Date();
        const { error: ue } = await db.from("platform_support_access").upsert({ boutique_id: boutique.id, accorde_par: user.id,
          accorde_le: maintenant.toISOString(), fin: new Date(maintenant.getTime() + heures * 3600_000).toISOString(), revoque_le: null });
        if (ue) throw ue;
      } else if (action === "arreter") {
        const { error: ue } = await db.from("platform_support_access").update({ revoque_le: new Date().toISOString() }).eq("boutique_id", boutique.id);
        if (ue) throw ue;
      }
      const { data: fin } = await db.rpc("platform_assistance_fin_v224", { p_boutique_id: boutique.id });
      const { data: journal } = await db.from("platform_support_journal").select("ressource,action,cree_le")
        .eq("boutique_id", boutique.id).order("cree_le", { ascending: false }).limit(20);
      return json({ assistance: { role: assistance ? "assistance" : "proprietaire", fin: fin ?? null, journal: journal ?? [] } }, 200, origin);
    }
    if (boutique.central_runtime_status !== "ready") {
      return fail("La boutique n'est pas encore ouverte.", 409, origin);
    }

    /* ---------- V122 : notifications Telegram de la boutique (propriétaire uniquement) ---------- */
    if (resource === "telegram") {
      const sharedAvailable = !!(Deno.env.get("TELEGRAM_SHARED_TOKEN"));
      const colonnes = "telegram_mode,telegram_active,telegram_chat_id,telegram_bot_username,telegram_token_cipher,telegram_shared_allowed,telegram_garde";
      const { data: b, error: be } = await db.from("platform_boutiques").select(colonnes).eq("id", boutique.id).single();
      if (be) throw be;
      const vue = (x: Record<string, unknown>) => ({
        mode: x.telegram_mode, chat_id: x.telegram_chat_id || "", token_enregistre: !!x.telegram_token_cipher,
        bot_username: x.telegram_bot_username || "", partage_disponible: sharedAvailable && x.telegram_shared_allowed !== false,
        partage_bot: Deno.env.get("TELEGRAM_SHARED_BOT_USERNAME") ?? "",
        garde: lireGarde(x.telegram_garde),
      });
      // V187 : bot et notifications réservés à la formule Complète (la consultation reste possible).
      const { data: offreTg } = await db.rpc("platform_offre_v187", { p_boutique_id: boutique.id });
      const complete = offreTg === "complete";
      if (action === "get") return json({ telegram: { ...vue(b), offre: String(offreTg ?? "") } }, 200, origin);
      const d = isObject(body.data) ? body.data : {};
      const versOff = action === "save" && str(d.mode, 8) === "off";
      if (!complete && !versOff) return fail("Le bot Telegram et les notifications de suivi sont inclus dans la formule Complète.", 403, origin);
      if (action === "save") {
        const mode = str(d.mode, 8);
        if (!["off", "own", "shared"].includes(mode)) return fail("Mode de notification invalide.", 400, origin);
        const chat = str(d.chat_id, 20);
        if (chat && !/^-?[0-9]{5,20}$/.test(chat)) return fail("L'identifiant de chat est un nombre (négatif pour un groupe).", 400, origin);
        const patch: Record<string, unknown> = { telegram_mode: mode };
        if (chat || d.chat_id === "") patch.telegram_chat_id = chat;
        const token = str(d.bot_token, 100);
        if (token) {
          if (!/^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$/.test(token)) return fail("Token de bot invalide (format attendu : 123456789:AA...).", 400, origin);
          const me = await fetch(`https://api.telegram.org/bot${token}/getMe`).then((r) => r.json()).catch(() => null);
          if (!me || !me.ok) return fail("Telegram refuse ce token : vérifiez-le auprès de @BotFather.", 400, origin);
          try { const e = await encryptToken(token); patch.telegram_token_cipher = e.cipher; patch.telegram_token_iv = e.iv; }
          catch { return fail("L'enregistrement du token est indisponible pour le moment. Réessayez plus tard ou utilisez le bot de la plateforme.", 503, origin); }
          patch.telegram_bot_username = str(me.result?.username, 64); patch.telegram_active = true;
        }
        // V247 : un canal non vérifié ne doit pas empêcher l'enregistrement du CAPTCHA.
        // Le canal reste désactivé tant que Telegram ne confirme pas que le bot est administrateur.
        let gardeAvertissement = "";
        if (d.garde !== undefined) {
          if (mode !== "own") return fail("La protection d'entrée est réservée à votre propre bot.", 400, origin);
          const v = validerGarde(d.garde);
          if (!v.ok) return fail(v.erreur, 400, origin);
          let gardeEnregistree = v.garde;
          if (v.garde.canal) {
            const tokenVerif = token || (await resolveBot(db, boutique.id))?.token || "";
            if (!tokenVerif) {
              gardeEnregistree = { captcha: v.garde.captcha, canal: "", lien: "" };
              gardeAvertissement = "CAPTCHA enregistré. Canal non activé : enregistrez le token du bot puis vérifiez à nouveau le canal.";
            } else {
              const r = await fetch(`https://api.telegram.org/bot${tokenVerif}/getChatMember`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chat_id: v.garde.canal, user_id: Number(tokenVerif.split(":")[0]) }),
              }).then((x) => x.json()).catch(() => null);
              if (!r?.ok || !["administrator", "creator"].includes(String(r.result?.status))) {
                gardeEnregistree = { captcha: v.garde.captcha, canal: "", lien: "" };
                gardeAvertissement = "CAPTCHA enregistré. Canal non activé : Telegram ne confirme pas encore les droits administrateur du bot.";
              }
            }
          }
          patch.telegram_garde = gardeEnregistree;
        }
        if (mode === "own" && !token && !b.telegram_token_cipher) return fail("Le mode « Mon propre bot » demande le token de votre bot.", 400, origin);
        if (mode === "shared" && !(sharedAvailable && b.telegram_shared_allowed !== false)) return fail("Le bot partagé n'est pas disponible pour cette boutique.", 409, origin);
        if (mode === "own") patch.telegram_active = true;
        const { data: nb, error } = await db.from("platform_boutiques").update(patch).eq("id", boutique.id).select(colonnes).single();
        if (error) throw error;
        // V188 : un nouveau token de bot propre → le bot est branché tout de suite (commandes, suivi, messages clients).
        const branche = mode === "own" && token ? await brancherBotPropre(token, boutique.id) : undefined;
        return json({ telegram: vue(nb), ...(branche === undefined ? {} : { bot_branche: branche }), ...(gardeAvertissement ? { garde_avertissement: gardeAvertissement } : {}) }, 200, origin);
      }
      if (action === "link-code") {
        // V188 : le code sert aussi à relier son PROPRE bot (« /start CODE » envoyé à ce bot).
        const pourBotPropre = str(d.bot, 8) === "own";
        if (pourBotPropre && !(b.telegram_mode === "own" && b.telegram_token_cipher)) return fail("Enregistrez d'abord le token de votre bot.", 409, origin);
        if (!pourBotPropre && !(sharedAvailable && b.telegram_shared_allowed !== false)) return fail("Le bot partagé n'est pas disponible pour cette boutique.", 409, origin);
        const code = hex(crypto.getRandomValues(new Uint8Array(5))).toUpperCase();
        await db.from("platform_telegram_links").delete().eq("boutique_id", boutique.id).is("used_at", null);
        const { error } = await db.from("platform_telegram_links").insert({
          code_hash: await sha256hex(code), boutique_id: boutique.id, expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
        });
        if (error) throw error;
        return json({ code, valable_minutes: 15, bot: pourBotPropre ? String(b.telegram_bot_username ?? "") : Deno.env.get("TELEGRAM_SHARED_BOT_USERNAME") ?? "" }, 200, origin);
      }
      if (action === "test") {
        const bot = await resolveBot(db, boutique.id);
        if (!bot || !bot.chat) return fail("Notifications non configurées : choisissez un mode et renseignez le chat.", 409, origin);
        const ok = await sendTelegram(bot.token, bot.chat, "✈️ Test réussi : les notifications de votre boutique fonctionnent.");
        if (!ok) return fail("Telegram n'a pas accepté le message : vérifiez le token et l'identifiant de chat (le bot doit avoir reçu un message de votre part).", 502, origin);
        return json({ ok: true }, 200, origin);
      }
    }

    /* ---------- V171 : rendez-vous (agenda du commerçant) ---------- */
    if (resource === "bookings") {
      if (action === "list") {
        const depuis = new Date(Date.now() - 60 * 86400_000).toISOString();
        const { data, error } = await db.from("tenant_bookings").select("id,ref,prestation_id,prestation,debut,fin,statut,client,cree_le,maj_le")
          .eq("boutique_id", boutique.id).gte("debut", depuis).order("debut", { ascending: true }).limit(400);
        if (error) throw error;
        return json({ items: data ?? [] }, 200, origin);
      }
      const bid = str(body.id, 40);
      const d = isObject(body.data) ? body.data : {};
      const statut = str(d.statut, 12);
      if (!/^[0-9a-f-]{36}$/i.test(bid) || !["confirmee", "annulee", "terminee", "absent"].includes(statut)) return fail("Demande invalide.", 400, origin);
      const { data: r, error } = await db.rpc("tenant_booking_set_status_v171", { p_boutique_id: boutique.id, p_id: bid, p_status: statut });
      if (error) { if (["22023", "22P02"].includes(String(error.code))) return fail("Demande invalide.", 400, origin); throw error; }
      const res = isObject(r) ? r : {};
      if (res.ok !== true) {
        if (res.reason === "not_found") return fail("Rendez-vous introuvable dans cette boutique.", 404, origin);
        return fail("Changement impossible depuis l'état actuel. Actualisez l'agenda.", 409, origin);
      }
      const item = isObject(res.item) ? res.item : {};
      const quand = (() => { try { return new Date(String(item.debut)).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } })();
      const nomP = isObject(item.prestation) ? str(item.prestation.nom, 160) : "";
      const titres: Record<string, string> = {
        confirmee: `📅 Rendez-vous confirmé : ${esc(nomP)} — ${esc(quand)}`,
        annulee: `❌ Rendez-vous annulé par la boutique : ${esc(nomP)} — ${esc(quand)}. N'hésitez pas à en reprendre un autre.`,
        terminee: "🙏 Merci de votre visite, à bientôt !",
      };
      if (titres[statut]) await prevenirClient(db, boutique.id, item, titres[statut], "Rendez-vous");
      return json({ item }, 200, origin);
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
    if (resource === "referrals") {
      // V124 : les parrainages sont produits par les commandes (lecture seule pour le commerçant).
      const { data, error } = await db.rpc("tenant_business_referrals_v124", { p_boutique_id: boutique.id });
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      return json({ items: rows.map((r: Record<string, unknown>) => ({ id: String(r.commande), donnees: r, cree_le: r.date, maj_le: r.date })) }, 200, origin);
    }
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
        // V189 : le modèle de vitrine doit faire partie des modèles proposés à cette boutique
        // (le modèle déjà en place et « Automatique » restent toujours acceptés).
        if (isObject(body.data.infos) && body.data.infos.template_id !== undefined) {
          const tpl = str(body.data.infos.template_id, 100);
          const { data: tplOk, error: tplError } = await db.rpc("platform_modele_ok_v189", { p_boutique_id: boutique.id, p_template_id: tpl });
          if (tplError) console.error("modele", tplError.message);
          else if (tplOk === false) return fail("Ce modèle de vitrine n'est pas proposé pour votre boutique. Choisissez-en un autre dans la galerie.", 400, origin);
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

    /* ---------- V280 : statistiques et sauvegarde des données du commerçant ----------
       stats : commandes de la période demandée (au plus 800 jours — deux périodes de 12 mois pour comparer —, 20 000 commandes), réduites au nécessaire
               (aucun nom, téléphone ni adresse : le client est remplacé par une empreinte pour compter les clients).
       export : sauvegarde complète (commandes, produits, catégories, réglages) — réservée au commerçant, jamais à l'assistance. */
    if (resource === "orders" && (action === "stats" || action === "export")) {
      if (action === "export" && assistance) return fail("Le téléchargement des données est réservé au commerçant.", 403, origin);
      const jours = action === "stats" ? Math.min(800, Math.max(1, Math.floor(Number((isObject(body.data) && body.data.jours) || body.jours) || 30))) : 0;
      const depuis = jours ? new Date(Date.now() - jours * 86400000).toISOString() : "";
      const max = 20000;
      const lignesCmd: Array<Record<string, unknown>> = [];
      for (let debut = 0; debut < max; debut += 1000) {
        let q = db.from("tenant_orders").select(action === "stats" ? "ref,statut,client,lignes,totaux,cree_le" : "id,ref,statut,client,lignes,totaux,cree_le,maj_le")
          .eq("boutique_id", boutique.id).order("cree_le", { ascending: false }).range(debut, debut + 999);
        if (depuis) q = q.gte("cree_le", depuis);
        const { data, error } = await q;
        if (error) throw error;
        lignesCmd.push(...((data ?? []) as Array<Record<string, unknown>>));
        if (!data || data.length < 1000) break;
      }
      if (action === "stats") {
        const items = await Promise.all(lignesCmd.map(async (o) => {
          const c = isObject(o.client) ? o.client : {};
          const cle = str(c.tel, 40).replace(/\D/g, "") || str(c.contact_valeur, 80).toLowerCase() || str(c.nom, 80).toLowerCase();
          const t = isObject(o.totaux) ? o.totaux : {};
          return {
            ref: o.ref, statut: o.statut, cree_le: o.cree_le, mode: str(c.mode, 20),
            total: Number(t.total ?? t.total_ttc ?? t.montant) || 0,
            client: cle ? (await sha256hex(boutique.id + ":" + cle)).slice(0, 16) : "",
            lignes: (Array.isArray(o.lignes) ? o.lignes : []).slice(0, 60).map((l) => isObject(l)
              ? { nom: str(l.nom ?? l.name, 120), qte: Number(l.qte ?? l.quantite ?? l.quantity) || 1, prix: Number(l.prix) || 0 } : null).filter(Boolean),
          };
        }));
        return json({ items, jours, complet: lignesCmd.length < max }, 200, origin);
      }
      for (const row of lignesCmd) {
        if (isObject(row.client) && row.client.codes_pcs) { const c = { ...row.client } as Record<string, unknown>; delete c.codes_pcs; row.client = c; }
      }
      const [{ data: produits, error: pe }, { data: categories, error: ce }, { data: reglages, error: re }] = await Promise.all([
        db.from("tenant_products").select("id,nom,rayon,prix,stock,contenu,actif,cree_le,maj_le").eq("boutique_id", boutique.id).order("nom").limit(5000),
        db.from("tenant_categories").select("id,nom,emoji,position").eq("boutique_id", boutique.id).order("position").limit(1000),
        db.from("tenant_settings").select("donnees").eq("boutique_id", boutique.id).maybeSingle(),
      ]);
      if (pe) throw pe; if (ce) throw ce; if (re) throw re;
      return json({ boutique: { slug, nom: boutique.nom }, exporte_le: now(), commandes: lignesCmd, produits: produits ?? [], categories: categories ?? [],
        reglages: (reglages && reglages.donnees) || {}, complet: lignesCmd.length < max }, 200, origin);
    }

    if (action === "list") {
      const columns = resource === "orders"
        ? "id,ref,statut,client,lignes,totaux,cree_le,maj_le"
        : resource === "products"
          ? "id,nom,rayon,prix,stock,contenu,actif,cree_le,maj_le"
          : resource === "categories" ? "id,nom,emoji,icon_url,icon_path,position,maj_le" : "id,nom,emoji,position,maj_le";
      let query = db.from(table).select(columns).eq("boutique_id", boutique.id);
      if (resource === "orders") query = query.order("cree_le", { ascending: false }).limit(200);
      else query = query.order(resource === "products" ? "nom" : "position", { ascending: true }).limit(500);
      const { data, error } = await query;
      if (error) throw error;
      if (resource === "orders") {
        // V120 : les codes PCS valent de l'argent, ils ne sortent que sur demande (action pcs-codes).
        for (const row of (data ?? []) as unknown as Array<Record<string, unknown>>) {
          if (isObject(row.client) && row.client.codes_pcs) {
            const c = { ...row.client } as Record<string, unknown>; delete c.codes_pcs; c.codes_pcs_declares = true; row.client = c;
          }
        }
      }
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
      let categoryIconPath = "";
      if (resource === "categories") {
        const { data: category } = await db.from(table).select("icon_path").eq("boutique_id", boutique.id).eq("id", id).maybeSingle();
        categoryIconPath = str(category?.icon_path, 500);
      }
      const { error } = await db.from(table).delete().eq("boutique_id", boutique.id).eq("id", id);
      if (error) throw error;
      if (categoryIconPath && categoryIconPath.startsWith(`${boutique.id}/categories/`) && !categoryIconPath.includes("..")) {
        await db.storage.from("corner69-tenant-media").remove([categoryIconPath]);
      }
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
      const iconPath = str(data.icon_path, 500);
      if (iconPath && (!iconPath.startsWith(`${boutique.id}/categories/${categoryId}/`) || iconPath.includes(".."))) {
        return fail("Chemin de l’icône invalide pour cette catégorie.", 400, origin);
      }
      const iconUrl = iconPath
        ? db.storage.from("corner69-tenant-media").getPublicUrl(iconPath).data.publicUrl
        : "";
      const { data: saved, error } = await db.from(table).upsert({
        boutique_id: boutique.id, id: categoryId, nom: name,
        emoji: str(data.emoji, 16), icon_path: iconPath || null, icon_url: iconUrl || null, position,
        maj_le: now(),
      }, { onConflict: "boutique_id,id" }).select("*").single();
      if (error) throw error;
      return json({ item: saved }, 200, origin);
    }

    if (resource === "orders" && action === "set-payment") {
      if (!id) return fail("Commande invalide.", 400, origin);
      const { data: r, error } = await db.rpc("tenant_business_order_set_payment_v120", {
        p_boutique_id: boutique.id, p_order_id: id, p_recu: data.recu === true,
      });
      if (error) { if (["22023", "22P02"].includes(String(error.code))) return fail("Commande invalide.", 400, origin); throw error; }
      const res = isObject(r) ? r : {};
      if (res.ok !== true) {
        const msg: Record<string, string> = {
          not_found: "Commande introuvable dans cette boutique.", not_declarative: "Seules les commandes d'envoi se valident ainsi.",
          order_closed: "Commande clôturée.", already_shipped: "Le colis est déjà expédié : le paiement ne peut plus être annulé.",
        };
        return fail(msg[String(res.reason)] ?? "Action refusée.", res.reason === "not_found" ? 404 : 409, origin);
      }
      if (res.paye_etat === "recu") {
        const { data: oc } = await db.from("tenant_orders").select("ref,client").eq("boutique_id", boutique.id).eq("id", id).maybeSingle();
        if (oc) await prevenirClient(db, boutique.id, oc, "💶 Paiement confirmé : votre colis va être préparé.", "Commande", slug);
      }
      return json({ paye_etat: res.paye_etat }, 200, origin);
    }

    /* V172 : décision du commerçant sur l'identité d'un nouveau client (pièce + selfie reçus sur WhatsApp/Telegram). */
    if (resource === "orders" && action === "verif-client") {
      if (!/^[0-9a-f-]{36}$/i.test(id) || typeof data.verifie !== "boolean") return fail("Demande invalide.", 400, origin);
      if (data.verifie !== true) {
        // Annuler d'abord : ne jamais marquer le client refusé ni annoncer une annulation si la transition est impossible.
        const { data: annulation, error: ae } = await db.rpc("tenant_business_order_set_status_atomic_v99", {
          p_boutique_id: boutique.id, p_order_id: id, p_new_status: "annulee",
        });
        if (ae) {
          if (["22023", "P0001"].includes(String(ae.code))) return fail("Annulation refusée : actualisez la commande avant de réessayer.", 409, origin);
          throw ae;
        }
        const annulationResult = isObject(annulation) ? annulation : {};
        if (annulationResult.reason === "not_found") return fail("Commande introuvable dans cette boutique.", 404, origin);
        if (annulationResult.reason === "invalid_transition") return fail("Cette commande ne peut plus être annulée à cette étape. Actualisez la liste.", 409, origin);
        if (!isObject(annulationResult.item)) throw new Error("La commande n’a pas été annulée : réponse invalide.");
      }
      const { data: r, error } = await db.rpc("tenant_order_verify_client_v172", { p_boutique_id: boutique.id, p_order_id: id, p_verifie: data.verifie });
      if (error) { if (["22023", "22P02"].includes(String(error.code))) return fail("Demande invalide.", 400, origin); throw error; }
      const res = isObject(r) ? r : {};
      if (res.ok !== true) {
        if (res.reason === "not_found") return fail("Commande introuvable dans cette boutique.", 404, origin);
        return fail("Cette commande n'attend pas de vérification. Actualisez la liste.", 409, origin);
      }
      const { data: oc } = await db.from("tenant_orders").select("ref,client").eq("boutique_id", boutique.id).eq("id", id).maybeSingle();
      if (oc) await prevenirClient(db, boutique.id, oc, data.verifie === true
        ? "🪪 Identité vérifiée, merci ! Votre commande va être confirmée."
        : "❌ Vérification d'identité refusée : la commande est annulée. Contactez la boutique pour en savoir plus.", "Commande", data.verifie === true ? slug : "");
      return json({ verification: res.verification }, 200, origin);
    }

    if (resource === "orders" && action === "pcs-codes") {
      if (!id) return fail("Commande invalide.", 400, origin);
      const { data: r, error } = await db.rpc("tenant_business_order_pcs_codes_v120", { p_boutique_id: boutique.id, p_order_id: id });
      if (error) { if (["22023", "22P02"].includes(String(error.code))) return fail("Commande invalide.", 400, origin); throw error; }
      const res = isObject(r) ? r : {};
      if (res.ok !== true) return fail("Aucun coupon PCS pour cette commande.", 404, origin);
      return json({ codes: str(res.codes, 500) }, 200, origin);
    }

    if (resource === "orders" && action === "set-status") {
      const allowed = ["en_cours", "confirmee", "preparee", "expediee", "livree", "annulee", "archivee"];
      const status = str(data.statut, 24);
      if (!id || !allowed.includes(status)) return fail("Statut de commande invalide.", 400, origin);

      // V99 : la transition propriétaire partage le verrou boutique du GPS,
      // de la tournée et des lectures commerçant. Aucun statut terminal ne
      // peut donc changer en parallèle d'une validation d'affectation/position.
      const { data: avant } = await db.from("tenant_orders").select("ref,statut,client,totaux").eq("boutique_id", boutique.id).eq("id", id).maybeSingle();
      // V172 : un nouveau client dont l'identité n'est pas encore vérifiée ne peut pas voir sa commande avancer (annuler reste possible).
      if (avant && isObject(avant.client) && avant.client.verification === "a_faire" && !["annulee", "archivee", "en_cours"].includes(status)) {
        return fail("Nouveau client : vérifiez d'abord son identité (pièce d'identité et selfie vidéo) avant de confirmer.", 409, origin);
      }
      const { data: result, error } = await db.rpc("tenant_business_order_set_status_atomic_v99", {
        p_boutique_id: boutique.id,
        p_order_id: id,
        p_new_status: status,
      });
      if (error) {
        if (String(error.code) === "P0001" && String(error.message).includes("payment_required")) {
          return fail("Paiement non reçu : validez d'abord la réception des fonds avant d'expédier un envoi.", 409, origin);
        }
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
      // V166 : la transition ne renvoie pas le client ; on l'a relu juste avant pour pouvoir le prévenir
      // (avant : jamais prévenu), et seulement si l'étape change vraiment.
      if (ETAPES_CLIENT[status] && avant && avant.statut !== status) {
        let titre = messageEtape(status, isObject(avant.client) ? avant.client.mode : "");
        if (ETAPES_VOCABULAIRE.cuisine[status] || ETAPES_VOCABULAIRE.confection[status]) {
          const { data: reg } = await db.from("tenant_settings").select("donnees").eq("boutique_id", boutique.id).maybeSingle();
          titre = (ETAPES_VOCABULAIRE[vocabulaireBoutique(reg?.donnees)] ?? {})[status] ?? titre;
        }
        // V188 : texte, silence et signature réglés par le commerçant.
        const botR = await reglagesBot(db, boutique.id);
        const perso = messagePerso(botR, status, titre, {
          client: prenomClient(avant.client), ref: String(avant.ref ?? ""), boutique: String(boutique.nom ?? ""),
          total: `${(Number(isObject(avant.totaux) ? avant.totaux.total : 0) || 0).toFixed(2).replace(".", ",")} €`,
        });
        if (perso) await prevenirClient(db, boutique.id, avant, perso, "Commande", slug, signatureBot(botR));
      }
      return json({ item: result.item }, 200, origin);
    }

    return fail("Action non prise en charge.", 400, origin);
  } catch (error) {
    console.error("tenant-business-api", error);
    return fail("Erreur interne du service métier.", 500, origin);
  }
});
