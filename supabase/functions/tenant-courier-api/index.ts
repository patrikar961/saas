// CORNER69 V50 — API livreurs / tournées / notes (central, multi-boutique).
// Secrets serveur requis : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN,
// COURIER_SECRET_PEPPER (≥ 32 caractères aléatoires). Aucun secret côté navigateur.
//
// Trois audiences, toutes vérifiées ICI, jamais par le navigateur :
//  - owner   : JWT Supabase du commerçant + membership "owner" de la boutique.
//  - courier : jeton de session livreur (émis par "login"). L'identité du livreur
//              vient UNIQUEMENT de la session ; un identifiant fourni par le client est ignoré.
//  - public  : lecture des notes d'une commande avec le jeton de suivi du client.
import { createClient } from "npm:@supabase/supabase-js@2";
import { boutonsSuivi, esc, messagePerso, notifyClient, notifyOwner, prenomClient, reglagesBot, signatureBot } from "./notify.ts";

const configuredOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/$/, "");
const pepper = Deno.env.get("COURIER_SECRET_PEPPER") ?? "";
const SESSION_HOURS = 12;
const LINK_HOURS = 24;

const cors = (origin: string | null) => ({
  ...(origin && configuredOrigin && origin === configuredOrigin
    ? { "Access-Control-Allow-Origin": configuredOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), {
    status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
const fail = (message: string, status = 400, origin: string | null = null) => json({ ok: false, error: message }, status, origin);

const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isUuid = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const enc = new TextEncoder();

async function sha256(s: string) { return hex(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
const secretLookup = (boutiqueId: string, secret: string) => hmac(pepper, boutiqueId + ":" + secret);

function randomString(len: number, alphabet: string) {
  const out: string[] = [];
  const limit = 256 - (256 % alphabet.length);
  while (out.length < len) {
    const bytes = crypto.getRandomValues(new Uint8Array(len * 2));
    for (const b of bytes) { if (b < limit && out.length < len) out.push(alphabet[b % alphabet.length]); }
  }
  return out.join("");
}
const genCode = () => randomString(6, "0123456789");
const genPassword = () => randomString(12, "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789");
const genLinkToken = () => randomString(40, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");

/* V164 : limite d'essais à la connexion livreur (code à 6 chiffres = 1 million de possibilités).
   Compteur en base partagé avec la vitrine (V128). En cas de panne du compteur on laisse passer :
   il freine les essais en rafale, il ne doit jamais empêcher un livreur de travailler. */
// deno-lint-ignore no-explicit-any
async function limite(db: any, bid: string, cle: string, max: number, secondes: number): Promise<boolean> {
  try {
    const { data, error } = await db.rpc("tenant_rate_limit_hit_v128", { p_boutique_id: bid, p_key: cle, p_max: max, p_window_seconds: secondes });
    if (error) { console.error("rate-limit", error.message); return true; }
    return data !== false;
  } catch { return true; }
}
/* Étapes : en_cours=0 reçue, confirmee=1, preparee=2 (prête), expediee=3 (en route), livree=4. */
const ETAPE: Record<string, number> = { en_cours: 0, confirmee: 1, preparee: 2, expediee: 3, livree: 4 };

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!configuredOrigin || configuredOrigin === "*") return fail("Origine frontend non configurée côté serveur.", 503, origin);
  if (origin && origin !== configuredOrigin) return fail("Origine non autorisée.", 403, origin);
  if (req.method === "OPTIONS") return new Response(origin ? null : "ok", { headers: cors(origin), status: origin ? 204 : 200 });
  if (req.method !== "POST") return fail("Méthode non autorisée.", 405, origin);
  if (pepper.length < 32) return fail("Service livreur non configuré.", 503, origin);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return fail("Service central non configuré.", 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });

    const raw = await req.text();
    if (enc.encode(raw).byteLength > 16384) return fail("Requête trop volumineuse.", 413, origin);
    let body: Record<string, unknown>;
    try { const p = JSON.parse(raw); if (!isObj(p)) return fail("Corps JSON invalide.", 400, origin); body = p; }
    catch { return fail("Corps JSON invalide.", 400, origin); }

    const slug = str(body.slug, 49).toLowerCase();
    const scope = str(body.scope, 10);
    const action = str(body.action, 24);
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return fail("Identifiant de boutique invalide.", 400, origin);

    const { data: boutique, error: be } = await db.from("platform_boutiques")
      .select("id,statut,central_runtime_status").eq("slug", slug).maybeSingle();
    if (be) throw be;
    if (!boutique || boutique.statut !== "active") return fail("Boutique indisponible.", 404, origin);
    if (boutique.central_runtime_status !== "ready") return fail("La boutique n'est pas encore ouverte.", 409, origin);
    const bid: string = boutique.id;
    const bearer = (req.headers.get("Authorization") ?? "");
    const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";

    /* ====================== PUBLIC ====================== */
    if (scope === "public" && action === "tracking-gps") {
      const ref = str(body.ref, 40).toUpperCase();
      const suivi = str(body.token, 200);
      if (!ref || suivi.length < 16) return fail("Suivi invalide.", 400, origin);
      // Contrôle du jeton, état de la commande, opt-in, purge et lecture de la
      // position sont sérialisés dans PostgreSQL avec le OFF commerçant.
      const { data: tracking, error } = await db.rpc("tenant_courier_tracking_gps_read_v88", {
        p_boutique_id: bid,
        p_order_ref: ref,
        p_tracking_hash: await sha256(suivi),
      });
      if (error) throw error;
      if (!tracking) return fail("Suivi introuvable.", 404, origin);
      return json(tracking, 200, origin);
    }

    if (scope === "public" && action === "tracking-notes") {
      const ref = str(body.ref, 40).toUpperCase();
      const suivi = str(body.token, 200);
      if (!ref || suivi.length < 16) return fail("Suivi invalide.", 400, origin);
      // Validation du jeton et lecture des notes dans une transaction SQL unique :
      // une rotation du jeton ou une note concurrente ne coupe plus la réponse en deux.
      const { data: trackingNotes, error } = await db.rpc("tenant_courier_tracking_notes_read_v95", {
        p_boutique_id: bid,
        p_order_ref: ref,
        p_tracking_hash: await sha256(suivi),
      });
      if (error) throw error;
      if (!trackingNotes) return fail("Suivi introuvable.", 404, origin);
      return json(trackingNotes, 200, origin);
    }

    /* ====================== LIVREUR ====================== */
    if (scope === "courier") {
      if (action === "login") {
        const secret = str(body.secret, 120);
        if (secret.length < 4) return fail("Accès refusé.", 401, origin);
        const ipBrute = (req.headers.get("cf-connecting-ip") ?? (req.headers.get("x-forwarded-for") ?? "").split(",")[0] ?? "").trim() || "inconnue";
        const ipCle = hex(await crypto.subtle.digest("SHA-256", enc.encode(ipBrute))).slice(0, 24);
        if (!(await limite(db, bid, "cl:ip:" + ipCle, 8, 600)) || !(await limite(db, bid, "cl:boutique", 40, 600))) {
          return fail("Trop de tentatives. Réessayez dans quelques minutes.", 429, origin);
        }
        const lookup = await secretLookup(bid, secret);
        const { data: c, error } = await db.from("tenant_couriers").select("*")
          .eq("boutique_id", bid).eq("secret_lookup", lookup).maybeSingle();
        if (error) throw error;
        // Message unique : on ne révèle pas pourquoi (inconnu, coupé, lien périmé ou déjà utilisé).
        if (!c || !c.actif) return fail("Accès refusé.", 401, origin);
        const sessionToken = randomString(48, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
        const exp = new Date(Date.now() + SESSION_HOURS * 3600_000).toISOString();
        await db.from("tenant_courier_sessions").delete().eq("boutique_id", bid).lt("expire_le", new Date().toISOString());
        // Le RPC vérifie le secret courant, l'état actif et, pour un lien,
        // consomme le lien non expiré + crée la session dans une transaction unique.
        const { data: created, error: se } = await db.rpc("tenant_courier_session_create_v87", {
          p_boutique_id: bid, p_courier_id: c.id,
          p_token_hash: await sha256(sessionToken), p_expire_at: exp,
          p_expected_secret_lookup: lookup, p_expected_mode: c.mode_acces,
          p_consume_one_time_link: c.mode_acces === "link"
        });
        if (se) throw se;
        if (created !== true) return fail("Accès refusé.", 401, origin);
        return json({ ok: true, session: sessionToken, expire_le: exp, livreur: c.nom }, 200, origin);
      }

      // Toutes les autres actions : identité = session serveur, droits relus à CHAQUE requête.
      if (token.length < 20) return fail("Session expirée.", 401, origin);
      const { data: sess } = await db.from("tenant_courier_sessions").select("courier_id,expire_le")
        .eq("token_hash", await sha256(token)).eq("boutique_id", bid).maybeSingle();
      if (!sess || new Date(sess.expire_le) < new Date()) return fail("Session expirée.", 401, origin);
      const { data: me } = await db.from("tenant_couriers").select("*")
        .eq("boutique_id", bid).eq("id", sess.courier_id).maybeSingle();
      if (!me || !me.actif) return fail("Accès désactivé.", 403, origin);

      const myOrder = async (ref: string) => {
        const { data: o } = await db.from("tenant_orders").select("id,ref,statut,client,lignes,totaux,cree_le")
          .eq("boutique_id", bid).eq("ref", ref).maybeSingle();
        if (!o) return null;
        const { data: a } = await db.from("tenant_order_assignments").select("courier_id,position")
          .eq("boutique_id", bid).eq("order_id", o.id).maybeSingle();
        if (!a || a.courier_id !== me.id) return null; // « introuvable » : pas de fuite d'existence
        return { o, a };
      };

      if (action === "tour") {
        // Lecture transactionnelle unique : session, livreur, affectations,
        // commandes, notes, géocodage et réglage GPS sont assemblés sous le
        // verrou boutique partagé par toutes les mutations sensibles.
        const { data: tour, error: tourError } = await db.rpc("tenant_courier_tour_read_v169", { // V169 : v96 + destinataire et date souhaitée (parcours par métier)
          p_boutique_id: bid,
          p_courier_id: me.id,
          p_session_token_hash: await sha256(token),
        });
        if (tourError) throw tourError;
        if (!tour) return fail("Session expirée ou accès désactivé.", 401, origin);
        return json(tour, 200, origin);
      }

      if (action === "mark") {
        const etape = Number(body.etape);
        if (![3, 4].includes(etape)) return fail("Le livreur ne peut marquer que « parti » ou « livrée ».", 400, origin);
        const found = await myOrder(str(body.ref, 40).toUpperCase());
        if (!found) return fail("Commande introuvable.", 404, origin);
        const cur = ETAPE[found.o.statut] ?? 0;
        if ((found.o.client?.mode ?? "livraison") !== "livraison") return fail("Cette commande n'est pas une livraison.", 409, origin);
        if (cur >= 4) return fail("Cette commande est déjà livrée.", 409, origin);
        if (etape === 3 && cur < 2) return fail("La boutique doit d'abord préparer la commande.", 409, origin);
        if (etape > cur + 1) return fail("Étape trop loin : avancez une marche à la fois.", 409, origin);
        const statut = etape === 4 ? "livree" : "expediee";
        // Le statut et la purge GPS sont une seule transaction SQL. Le verrou
        // boutique sérialise cette transition avec geo-live et la lecture client.
        const { data: changed, error } = await db.rpc("tenant_courier_order_mark_v90", {
          p_boutique_id: bid, p_order_id: found.o.id, p_courier_id: me.id,
          p_session_token_hash: await sha256(token),
          p_expected_status: found.o.statut, p_new_status: statut
        });
        if (error) throw error;
        if (changed !== true) return fail("La commande a changé entre-temps, rechargez.", 409, origin);
        // V125 : la boutique et le client (s'il a choisi Telegram) sont prévenus. Jamais bloquant.
        const cl = (found.o.client ?? {}) as Record<string, unknown>;
        const alertes: Promise<boolean>[] = [
          notifyOwner(db, bid, `🛵 ${esc(me.nom)} : commande <code>${esc(found.o.ref)}</code> ${etape === 4 ? "livrée ✅" : "partie en livraison 🚚"}.`),
        ];
        // V188 : texte, silence et signature réglés par le commerçant.
        const botC = await reglagesBot(db, bid);
        const persoC = messagePerso(botC, statut,
          etape === 4 ? "🎯 Commande livrée. Merci de votre confiance !" : "🚚 Votre commande est en route",
          { client: prenomClient(cl), ref: String(found.o.ref ?? ""), boutique: "", total: "" });
        if (persoC && cl.contact_canal === "telegram" && /^[1-9][0-9]{4,19}$/.test(String(cl.contact_valeur ?? ""))) {
          alertes.push(notifyClient(db, bid, String(cl.contact_valeur),
            `${persoC}\nCommande <code>${esc(found.o.ref)}</code>${signatureBot(botC)}`,
            // V184 : en route, le client peut suivre le livreur en direct depuis le bouton.
            etape === 4 ? undefined : boutonsSuivi(slug, String(found.o.ref))));
        }
        await Promise.race([Promise.allSettled(alertes), new Promise((r) => setTimeout(r, 4500))]);
        return json({ ok: true, ref: found.o.ref, etape, statut }, 200, origin);
      }

      if (action === "note") {
        const texte = str(body.texte, 400);
        if (!texte) return fail("Écrivez un message.", 400, origin);
        const found = await myOrder(str(body.ref, 40).toUpperCase());
        if (!found) return fail("Commande introuvable.", 404, origin);
        // La session et l'affectation sont revérifiées sous le verrou SQL au
        // moment de l'insertion : une requête déjà partie ne peut pas poster
        // une note après révocation ou réaffectation.
        const { data: createdAt, error } = await db.rpc("tenant_courier_order_note_create_v91", {
          p_boutique_id: bid, p_order_id: found.o.id, p_courier_id: me.id,
          p_session_token_hash: await sha256(token), p_texte: texte
        });
        if (error) throw error;
        if (!createdAt) return fail("La session ou l'affectation a changé. Rechargez.", 409, origin);
        return json({ ok: true, date: createdAt }, 200, origin);
      }

      if (action === "geo-stop") {
        // Même verrou que geo-live et le OFF commerçant : l'arrêt serveur
        // passe après toute écriture GPS concurrente déjà engagée.
        const { data: stopped, error } = await db.rpc("tenant_courier_gps_live_stop_v84", {
          p_boutique_id: bid, p_courier_id: me.id, p_session_hash: await sha256(token)
        });
        if (error) throw error;
        return json({ ok: true, stopped: stopped === true }, 200, origin);
      }

      if (action === "geo-live") {
        const found = await myOrder(str(body.ref, 40).toUpperCase());
        if (!found) return fail("Commande introuvable.", 404, origin);
        if (found.o.statut !== "expediee") return fail("Le partage GPS n'est permis que pendant une livraison en cours.", 409, origin);
        const lat = Number(body.lat), lng = Number(body.lng), precision = Number(body.precision_m);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
          return fail("Coordonnées GPS invalides.", 400, origin);
        const precisionM = Number.isFinite(precision) ? Math.max(0, Math.min(precision, 5000)) : null;
        // Réglage, affectation, statut ET anti-throttle sont validés sous le
        // même verrou SQL : aucun retour "throttled" ne contourne la révocation.
        const { data: saved, error: saveError } = await db.rpc("tenant_courier_gps_live_save_v83", {
          p_boutique_id: bid, p_order_id: found.o.id, p_courier_id: me.id,
          p_session_hash: await sha256(token), p_lat: lat, p_lng: lng, p_precision_m: precisionM
        });
        if (saveError) throw saveError;
        if (saved === "inactive") {
          return json({ ok: true, active: false, reason: "disabled_or_not_assigned" }, 200, origin);
        }
        if (saved === "throttled") return json({ ok: true, active: true, throttled: true }, 200, origin);
        if (saved !== "saved") throw new Error("Réponse GPS serveur inattendue.");
        return json({ ok: true, active: true }, 200, origin);
      }

      if (action === "geo") {
        const lat = Number(body.lat), lng = Number(body.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
          return fail("Coordonnées invalides.", 400, origin);
        const ref = str(body.ref, 40).toUpperCase();
        if (!ref) return fail("Commande introuvable.", 404, origin);
        const { data: order, error: orderError } = await db.from("tenant_orders").select("id")
          .eq("boutique_id", bid).eq("ref", ref).maybeSingle();
        if (orderError) throw orderError;
        if (!order) return fail("Commande introuvable.", 404, origin);
        const { data: saved, error: saveError } = await db.rpc("tenant_courier_order_geo_save_v97", {
          p_boutique_id: bid,
          p_order_id: order.id,
          p_courier_id: me.id,
          p_session_token_hash: await sha256(token),
          p_lat: lat,
          p_lng: lng,
          p_adresse_hash: str(body.adresse_hash, 64),
        });
        if (saveError) throw saveError;
        if (saved !== true) return fail("La session ou l'affectation a changé. Rechargez la tournée.", 409, origin);
        return json({ ok: true }, 200, origin);
      }
      return fail("Action non autorisée.", 400, origin);
    }

    /* ====================== COMMERÇANT ====================== */
    if (scope === "owner") {
      if (!token) return fail("Authentification requise.", 401, origin);
      const { data: au, error: ae } = await db.auth.getUser(token);
      if (ae || !au?.user) return fail("Session invalide ou expirée.", 401, origin);
      const { data: m } = await db.from("platform_boutique_memberships").select("role,statut")
        .eq("boutique_id", bid).eq("user_id", au.user.id).maybeSingle();
      // V224 : propriétaire, ou assistance ShopTavitrine autorisée par le commerçant (et encore valide).
      if (!m || m.statut !== "active" || m.role !== "owner") {
        const admins = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
        const { data: fin } = admins.includes(au.user.id) ? await db.rpc("platform_assistance_fin_v224", { p_boutique_id: bid }) : { data: null };
        if (!fin) return fail("Vous n'êtes pas autorisé à gérer cette boutique.", 403, origin);
        if (!/list$/.test(action)) {
          const { error: je } = await db.from("platform_support_journal").insert({ boutique_id: bid, admin_id: au.user.id, ressource: "livreurs", action: action.slice(0, 24) });
          if (je) throw je;
        }
      }

      const publicCourier = (c: Record<string, unknown>) => ({
        id: c.id, nom: c.nom, vehicule: c.vehicule, mode_acces: c.mode_acces, actif: c.actif,
        voir_montants: c.voir_montants, voir_articles: c.voir_articles,
        lien_expire_le: c.lien_expire_le, lien_utilise_le: c.lien_utilise_le,
      });

      if (action === "couriers-list") {
        const { data, error } = await db.from("tenant_couriers").select("*").eq("boutique_id", bid).order("cree_le", { ascending: true }).limit(100);
        if (error) throw error;
        return json({ ok: true, livreurs: (data ?? []).map(publicCourier) }, 200, origin);
      }

      if (action === "courier-save" || action === "courier-secret") {
        const mode = str(body.mode_acces, 10) || "code";
        if (!["code", "password", "link"].includes(mode)) return fail("Mode d'accès invalide.", 400, origin);
        let id = body.id ? str(body.id, 40) : "";
        if (id && !isUuid(id)) return fail("Livreur invalide.", 400, origin);
        const fields: Record<string, unknown> = { maj_le: new Date().toISOString() };
        if (action === "courier-save") {
          const nom = str(body.nom, 80);
          if (!nom) return fail("Indiquez un nom.", 400, origin);
          Object.assign(fields, {
            nom, vehicule: str(body.vehicule, 60),
            voir_montants: body.voir_montants === true, voir_articles: body.voir_articles === true,
            actif: body.actif !== false,
          });
        }
        // (Re)génération du secret : à la création, sur demande, ou si le mode change.
        let secret = "";
        let secretOut = "";
        const wantsSecret = action === "courier-secret" || !id || body.regenerer === true;
        if (wantsSecret) {
          if (mode === "code") {
            const supplied = str(body.code, 12);
            if (supplied && !/^\d{4,12}$/.test(supplied)) return fail("Le code livreur doit contenir 4 à 12 chiffres.", 400, origin);
            secret = supplied || genCode();
          } else if (mode === "password") secret = genPassword();
          else secret = genLinkToken();
          fields.mode_acces = mode;
          fields.secret_lookup = await secretLookup(bid, secret);
          fields.lien_utilise_le = null;
          fields.lien_expire_le = mode === "link" ? new Date(Date.now() + LINK_HOURS * 3600_000).toISOString() : null;
          secretOut = secret;
        }
        let row;
        if (id && fields.actif === false) {
          const { data: revoked, error: revokeError } = await db.rpc("tenant_courier_disable_atomic_v82", {
            p_boutique_id: bid, p_courier_id: id
          });
          if (revokeError) throw revokeError;
          if (revoked !== true) return fail("Livreur introuvable dans cette boutique.", 404, origin);
        }
        if (id) {
          const { data, error } = await db.from("tenant_couriers").update(fields).eq("boutique_id", bid).eq("id", id).select("*").maybeSingle();
          if (error) { if (String(error.code) === "23505") return fail("Ce code est déjà utilisé.", 409, origin); throw error; }
          if (!data) return fail("Livreur introuvable dans cette boutique.", 404, origin);
          row = data;
        } else {
          const { data, error } = await db.from("tenant_couriers").insert({ boutique_id: bid, ...fields }).select("*").single();
          if (error) { if (String(error.code) === "23505") return fail("Ce code est déjà utilisé.", 409, origin); throw error; }
          row = data;
        }
        // Le secret en clair n'est renvoyé QU'ICI, une seule fois.
        return json({ ok: true, livreur: publicCourier(row), secret: secretOut || undefined }, 200, origin);
      }

      if (action === "courier-delete") {
        const id = str(body.id, 40);
        if (!isUuid(id)) return fail("Livreur invalide.", 400, origin);
        // Le serveur vérifie l'historique et supprime sous les mêmes verrous
        // que les tournées et le GPS : aucune affectation concurrente perdue.
        const { data: deleted, error: deleteError } = await db.rpc("tenant_courier_delete_if_unused_v82", {
          p_boutique_id: bid, p_courier_id: id
        });
        if (deleteError) throw deleteError;
        if (deleted === "has_history")
          return fail("Ce livreur possède un historique. Désactivez-le plutôt que de le supprimer.", 409, origin);
        if (deleted === "not_found") return fail("Livreur introuvable.", 404, origin);
        if (deleted !== "deleted") throw new Error("Réponse de suppression livreur inattendue.");
        return json({ ok: true }, 200, origin);
      }

      if (action === "tour-list") {
        // Instantané unique : les affectations et références ne peuvent plus
        // provenir de deux états différents pendant une réaffectation.
        const { data, error } = await db.rpc("tenant_courier_owner_tour_list_read_v98", {
          p_boutique_id: bid,
        });
        if (error) throw error;
        return json({ ok: true, affectations: Array.isArray(data) ? data : [] }, 200, origin);
      }

      // Affecter / réaffecter / retirer / réordonner : liste complète d'un coup, validée.
      if (action === "tour-set") {
        if (!Array.isArray(body.items)) return fail("Liste d'arrêts invalide.", 400, origin);
        if (body.items.length > 200) return fail("Une tournée ne peut pas dépasser 200 arrêts.", 413, origin);
        const items = body.items;
        const { data: cs, error: ce } = await db.from("tenant_couriers").select("id,actif").eq("boutique_id", bid);
        if (ce) throw ce;
        const okCouriers = new Set((cs ?? []).filter((c: { id: string; actif: boolean }) => c.actif).map((c: { id: string }) => c.id));
        const refs = items.map((i) => str((i as Record<string, unknown>)?.ref, 40).toUpperCase());
        if (refs.some((r) => !r) || new Set(refs).size !== refs.length)
          return fail("Chaque commande doit apparaître une seule fois dans la tournée.", 400, origin);
        const { data: os, error: oe } = await db.from("tenant_orders").select("id,ref,client,statut").eq("boutique_id", bid).in("ref", refs);
        if (oe) throw oe;
        const byRef = new Map<string, { id: string; ref: string; client: Record<string, unknown>; statut: string }>((os ?? []).map((o: { id: string; ref: string; client: Record<string, unknown>; statut: string }) => [o.ref, o]));
        const toUpsert: Record<string, unknown>[] = [];
        const toRemove: string[] = [];
        const positions = new Set<string>();
        for (const raw of items) {
          const it = isObj(raw) ? raw : {};
          const o = byRef.get(str(it.ref, 40).toUpperCase());
          if (!o) return fail("Commande introuvable dans cette boutique : " + str(it.ref, 40), 404, origin);
          if (it.courier_id === null || it.courier_id === "" || it.courier_id === undefined) { toRemove.push(o.id); continue; }
          if (!isUuid(it.courier_id) || !okCouriers.has(String(it.courier_id))) return fail("Livreur inconnu dans cette boutique.", 404, origin);
          if ((o.client?.mode ?? "livraison") !== "livraison") return fail("Seules les livraisons à domicile se mettent en tournée : " + o.ref, 409, origin);
          const position = Number(it.position);
          if (!Number.isInteger(position) || position < 1 || position > 9999)
            return fail("Position de tournée invalide (entier de 1 à 9999 attendu).", 400, origin);
          const slot = String(it.courier_id) + ":" + position;
          if (positions.has(slot)) return fail("Deux commandes ne peuvent pas occuper la même position pour un livreur.", 409, origin);
          positions.add(slot);
          if (["annulee", "archivee", "livree"].includes(o.statut))
            return fail("Une commande annulée, archivée ou déjà livrée ne peut pas être mise en tournée.", 409, origin);
          toUpsert.push({ boutique_id: bid, order_id: o.id, courier_id: it.courier_id, position, maj_le: new Date().toISOString() });
        }
        // Une seule transaction SQL : aucune tournée partiellement enregistrée.
        const { data: saved, error: saveError } = await db.rpc("tenant_courier_tour_replace", {
          p_boutique_id: bid,
          p_upserts: toUpsert,
          p_remove_order_ids: toRemove,
        });
        if (saveError) {
          if (["23505", "23514", "P0001"].includes(String(saveError.code)))
            return fail("La tournée a changé ou contient un conflit. Rechargez-la puis réessayez.", 409, origin);
          throw saveError;
        }
        return json({ ok: true, ...(isObj(saved) ? saved : { enregistres: toUpsert.length, retires: toRemove.length }) }, 200, origin);
      }

      if (action === "notes-list") {
        const ref = str(body.ref, 40).toUpperCase();
        if (!ref) return fail("Référence de commande invalide.", 400, origin);
        // La résolution de référence et la lecture des notes partagent le même
        // verrou que l'ajout de note et les changements d'affectation.
        const { data, error } = await db.rpc("tenant_courier_owner_notes_read_v98", {
          p_boutique_id: bid,
          p_order_ref: ref,
        });
        if (error) throw error;
        if (data === null) return fail("Commande introuvable.", 404, origin);
        return json({ ok: true, notes: Array.isArray(data) ? data : [] }, 200, origin);
      }
      return fail("Action non autorisée.", 400, origin);
    }
    return fail("Portée non autorisée.", 400, origin);
  } catch (error) {
    console.error("tenant-courier-api", error instanceof Error ? error.message : "erreur");
    return fail("Erreur interne.", 500, origin);
  }
});
