// SHOPTAVITRINE V186 — notifications sur le téléphone, même application fermée (Web Push).
// Actions :
//   « cle »                 public : clé publique du serveur (créée au premier appel, clé privée chiffrée en base).
//   « abonner-client »      public : un client suit SA commande (référence + jeton de suivi vérifiés).
//   « abonner-commercant »  commerçant connecté : reçoit les nouvelles commandes de sa boutique.
//   « desabonner »          supprime un abonnement (adresse d'abonnement connue du seul téléphone).
//   « evenement »           appelé par la base (déclencheur) avec un secret interne : nouvelle commande, étape, inscription (V281).
//   « abonner-admin »       administrateur ShopTavitrine connecté (ADMIN_USER_IDS) : prévenu des inscriptions (V281).
//   « tester-admin »        administrateur : notification d'essai sur ses téléphones abonnés (V281).
//   « evenement » type « alerte » (V282) : message de la surveillance du site, envoyé aux téléphones de l'administrateur.
// Secrets utilisés (déjà présents) : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN. Aucun nouveau réglage.
import { createClient } from "npm:@supabase/supabase-js@2";
import { b64u, deb64u, envoyer, genererClesVapid, type Abonnement, type ClesVapid } from "./webpush.ts";

const origine = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const cors = (o: string | null) => ({
  ...(o && origine && o === origine ? { "Access-Control-Allow-Origin": origine } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
});
const json = (d: unknown, s = 200, o: string | null = null) =>
  new Response(JSON.stringify(d), { status: s, headers: { ...cors(o), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const str = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const egal = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const sha256 = async (v: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const eur = (v: unknown) => `${(Number(v) || 0).toFixed(2).replace(".", ",")} €`;

// Clé de chiffrement propre aux notifications, dérivée (HKDF) du secret serveur déjà présent :
// aucun réglage à faire. Si ce secret change un jour, la paire est recréée et les téléphones se réabonnent.
async function cleChiffrement() {
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (secret.length < 32) throw new Error("secret serveur absent");
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "HKDF", false, ["deriveKey"]);
  return await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("shoptavitrine-push"), info: new TextEncoder().encode("vapid-v1") },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// deno-lint-ignore no-explicit-any
async function clesVapid(db: any, retour = false): Promise<ClesVapid> {
  const { data: c, error } = await db.from("platform_push_config").select("public_key,private_cipher,private_iv").eq("id", 1).maybeSingle();
  if (error) throw error;
  if (c?.public_key && c.private_cipher && c.private_iv) {
    try {
      const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64u(c.private_iv) }, await cleChiffrement(), deb64u(c.private_cipher));
      return { publique: c.public_key, privee: JSON.parse(new TextDecoder().decode(clair)), sujet: "mailto:contact@shoptavitrine.fr" };
    } catch {
      // Clé illisible (secret serveur changé) : nouvelle paire ; les anciens abonnements ne peuvent plus servir.
      if (retour) throw new Error("clé de notification illisible");
      await db.from("tenant_push_subscriptions").delete().neq("audience", "");
      await db.from("platform_admin_push").delete().neq("endpoint", "");
      await db.from("platform_push_config").update({ public_key: null, private_cipher: null, private_iv: null }).eq("id", 1).eq("public_key", c.public_key);
      return await clesVapid(db, true);
    }
  }
  // Première utilisation : la paire est créée ici, la clé privée n'est stockée que chiffrée.
  const n = await genererClesVapid();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cleChiffrement(), new TextEncoder().encode(JSON.stringify(n.privee))));
  // Écriture seulement si personne ne l'a fait entre-temps ; on relit ensuite la valeur gagnante.
  await db.from("platform_push_config").update({ public_key: n.publique, private_cipher: b64u(chiffre), private_iv: b64u(iv) }).eq("id", 1).is("public_key", null);
  return await clesVapid(db, true);
}

function abonnementValide(v: unknown): Abonnement | null {
  if (!isObj(v)) return null;
  const endpoint = str(v.endpoint, 1000);
  const keys = isObj(v.keys) ? v.keys : {};
  const p256dh = str(keys.p256dh, 120), auth = str(keys.auth, 40);
  if (!/^https:\/\/[^\s]+$/.test(endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,30}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

// Messages au client : mêmes textes que Telegram (selon le mode de la commande).
const ETAPES: Record<string, string> = {
  confirmee: "✅ Commande confirmée", preparee: "📦 Votre commande est prête, elle part bientôt en livraison.",
  expediee: "🚚 Votre commande est en route.", livree: "🎯 Commande livrée. Merci de votre confiance !", annulee: "❌ Commande annulée",
};
const ETAPES_MODE: Record<string, Record<string, string>> = {
  meetup: { preparee: "🛍️ Votre commande est prête : vous pouvez venir la chercher.", expediee: "🤝 La boutique vous attend au point de rendez-vous.", livree: "🎯 Commande remise. Merci et à bientôt !" },
  envoi: { preparee: "📦 Votre colis est prêt, il part bientôt.", expediee: "📦 Votre colis a été expédié.", livree: "🎯 Colis livré. Merci de votre confiance !" },
};

// deno-lint-ignore no-explicit-any
async function diffuser(db: any, abonnements: any[], donnees: Record<string, unknown>, table = "tenant_push_subscriptions") {
  if (!abonnements.length) return { envoyes: 0 };
  const cles = await clesVapid(db);
  let envoyes = 0;
  await Promise.all(abonnements.map(async (a) => {
    const code = await envoyer({ endpoint: a.endpoint, p256dh: a.p256dh, auth: a.auth }, donnees, cles);
    if (code >= 200 && code < 300) { envoyes++; await db.from(table).update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq("id", a.id); }
    else if (code === 404 || code === 410) await db.from(table).delete().eq("id", a.id); // abonnement expiré
    else {
      console.error("push", code);
      // Après 10 échecs d'affilée, l'abonnement est abandonné.
      if ((a.fail_count ?? 0) >= 9) await db.from(table).delete().eq("id", a.id);
      else await db.from(table).update({ fail_count: (a.fail_count ?? 0) + 1 }).eq("id", a.id);
    }
  }));
  return { envoyes };
}

Deno.serve(async (req) => {
  const o = req.headers.get("Origin");
  if (!origine || origine === "*") return json({ ok: false, error: "Service non configuré." }, 503, o);
  if (o && o !== origine) return json({ ok: false, error: "Origine non autorisée." }, 403, o);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(o) });
  if (req.method !== "POST") return json({ ok: false, error: "Méthode non autorisée." }, 405, o);
  try {
    const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return json({ ok: false, error: "Service non configuré." }, 503, o);
    const db = createClient(url, service, { auth: { persistSession: false } });
    const brut = await req.text();
    if (brut.length > 6000) return json({ ok: false, error: "Requête trop volumineuse." }, 413, o);
    let body: Record<string, unknown>;
    try { const p = JSON.parse(brut); if (!isObj(p)) throw 0; body = p; } catch { return json({ ok: false, error: "Corps JSON invalide." }, 400, o); }
    const action = str(body.action, 24);

    if (action === "cle") {
      const c = await clesVapid(db);
      return json({ ok: true, cle: c.publique }, 200, o);
    }

    if (action === "desabonner") {
      const endpoint = str(body.endpoint, 1000);
      if (!/^https:\/\//.test(endpoint)) return json({ ok: false, error: "Demande invalide." }, 400, o);
      await db.from("tenant_push_subscriptions").delete().eq("endpoint", endpoint);
      await db.from("platform_admin_push").delete().eq("endpoint", endpoint);
      return json({ ok: true }, 200, o);
    }

    /* ---------- Appel de la base : envoi des notifications ---------- */
    if (action === "evenement") {
      const { data: conf } = await db.from("platform_push_config").select("internal_secret").eq("id", 1).maybeSingle();
      const recu = req.headers.get("x-push-secret") ?? "";
      if (!conf?.internal_secret || !egal(recu, conf.internal_secret)) return json({ ok: false }, 401, o);
      const type = str(body.type, 12), oid = str(body.order_id, 40), bid = str(body.boutique_id, 40);
      /* V282 : alerte de la surveillance du site (service en panne / revenu) → téléphones de l'administrateur. */
      if (type === "alerte") {
        const { data: admins } = await db.from("platform_admin_push").select("id,endpoint,p256dh,auth,fail_count").limit(20);
        const siteB = /^https:\/\/[a-z0-9.-]+$/i.test(origine) ? origine : "";
        return json({ ok: true, ...(await diffuser(db, admins ?? [], {
          titre: str(body.titre, 80) || "⚠️ ShopTavitrine", corps: str(body.corps, 300),
          url: siteB ? `${siteB}/admin.html#surveillance` : "", tag: "surveillance",
        }, "platform_admin_push")) }, 200, o);
      }
      /* V281 : nouvelle inscription d'un commerçant → téléphones de l'administrateur. */
      if (type === "inscription") {
        const { data: bi } = await db.from("platform_boutiques").select("slug,nom,secteur,owner_email").eq("id", bid).maybeSingle();
        if (!bi) return json({ ok: true, envoyes: 0 }, 200, o);
        const { data: ab } = await db.from("platform_subscriptions").select("offre").eq("boutique_id", bid).maybeSingle();
        const { data: admins } = await db.from("platform_admin_push").select("id,endpoint,p256dh,auth,fail_count").limit(20);
        const siteA = /^https:\/\/[a-z0-9.-]+$/i.test(origine) ? origine : "";
        return json({ ok: true, ...(await diffuser(db, admins ?? [], {
          titre: "🆕 Nouvelle inscription",
          corps: `${str(bi.nom, 60)} · offre ${ab?.offre === "essentielle" ? "Essentielle" : "Complète"} · à encaisser\n${str(bi.owner_email, 80)}`,
          url: siteA ? `${siteA}/admin.html` : "", tag: "inscription-" + str(bi.slug, 49),
        }, "platform_admin_push")) }, 200, o);
      }
      const { data: cmd } = await db.from("tenant_orders").select("id,ref,statut,client,totaux").eq("boutique_id", bid).eq("id", oid).maybeSingle();
      const { data: b } = await db.from("platform_boutiques").select("slug,nom").eq("id", bid).maybeSingle();
      if (!cmd || !b) return json({ ok: true, envoyes: 0 }, 200, o);
      const { data: offreE } = await db.rpc("platform_offre_v187", { p_boutique_id: bid });
      if (offreE !== "complete") return json({ ok: true, envoyes: 0 }, 200, o);
      const site = /^https:\/\/[a-z0-9.-]+$/i.test(origine) ? origine : "";
      const cl = isObj(cmd.client) ? cmd.client : {};
      if (type === "nouvelle") {
        const { data: abos } = await db.from("tenant_push_subscriptions").select("id,endpoint,p256dh,auth,fail_count").eq("boutique_id", bid).eq("audience", "commercant").limit(50);
        return json({ ok: true, ...(await diffuser(db, abos ?? [], {
          titre: "🧾 Nouvelle commande", corps: `${str(cl.nom, 60)} · ${eur(isObj(cmd.totaux) ? cmd.totaux.total : 0)} · ${cmd.ref}`,
          url: site ? `${site}/gestion.html?boutique=${b.slug}` : "", tag: "cmd-" + cmd.ref,
        })) }, 200, o);
      }
      if (type === "etape") {
        const defaut = (ETAPES_MODE[String(cl.mode)] ?? {})[cmd.statut] ?? ETAPES[cmd.statut];
        if (!defaut) return json({ ok: true, envoyes: 0 }, 200, o);
        // V188 : texte, silence et signature réglés par le commerçant (sans HTML : notification en texte brut).
        const { data: reg } = await db.from("tenant_settings").select("donnees").eq("boutique_id", bid).maybeSingle();
        const bot = isObj(reg?.donnees) && isObj((reg!.donnees as Record<string, unknown>).bot) ? (reg!.donnees as Record<string, Record<string, unknown>>).bot : {};
        if (Array.isArray(bot.muets) && bot.muets.includes(cmd.statut)) return json({ ok: true, envoyes: 0 }, 200, o);
        const persoTxt = isObj(bot.messages) && typeof bot.messages[cmd.statut] === "string" ? String(bot.messages[cmd.statut]).trim().slice(0, 300) : "";
        const vars: Record<string, string> = { client: String(cl.nom ?? "").trim().split(/\s+/)[0] ?? "", ref: String(cmd.ref ?? ""), boutique: String(b.nom ?? ""),
          total: eur(isObj(cmd.totaux) ? cmd.totaux.total : 0) };
        const texte = (persoTxt || defaut).replace(/\{(client|ref|boutique|total)\}/g, (_m, k) => vars[k] ?? "");
        const { data: abos } = await db.from("tenant_push_subscriptions").select("id,endpoint,p256dh,auth,fail_count").eq("boutique_id", bid).eq("audience", "client").eq("order_ref", cmd.ref).limit(10);
        const res = await diffuser(db, abos ?? [], {
          // V227 : la commande en titre. Sur iPhone, iOS ajoute lui-même « from <nom de l'app> » sous le titre :
          // le nom de la boutique n'est plus répété, et le client voit tout de suite de quelle commande il s'agit.
          titre: `Commande ${cmd.ref}`, corps: `${texte}${typeof bot.signature === "string" && bot.signature.trim() ? "\n" + bot.signature.trim().slice(0, 120) : ""}`,
          url: site ? `${site}/index.html?boutique=${b.slug}&ref=${encodeURIComponent(cmd.ref)}#suivi` : "", tag: "suivi-" + cmd.ref,
        });
        // Commande terminée : plus rien à suivre, les abonnements de cette commande sont retirés.
        if (["livree", "annulee", "archivee"].includes(cmd.statut)) await db.from("tenant_push_subscriptions").delete().eq("boutique_id", bid).eq("audience", "client").eq("order_ref", cmd.ref);
        return json({ ok: true, ...res }, 200, o);
      }
      return json({ ok: true, envoyes: 0 }, 200, o);
    }

    /* ---------- V281 : téléphones de l'administrateur ShopTavitrine (prévenu des inscriptions) ---------- */
    if (action === "abonner-admin" || action === "tester-admin") {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return json({ ok: false, error: "Connexion requise." }, 401, o);
      const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
      if (ue || !ud?.user) return json({ ok: false, error: "Session expirée." }, 401, o);
      const admins = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      if (!admins.includes(ud.user.id)) return json({ ok: false, error: "Accès refusé." }, 403, o);
      if (action === "tester-admin") {
        const { data: subs } = await db.from("platform_admin_push").select("id,endpoint,p256dh,auth,fail_count").limit(20);
        if (!subs || !subs.length) return json({ ok: false, error: "Aucun téléphone n'est encore prévenu : activez d'abord les alertes." }, 409, o);
        return json({ ok: true, ...(await diffuser(db, subs, { titre: "🔔 Alertes actives", corps: "Vous serez prévenu ici à chaque nouvelle inscription.", url: "", tag: "admin-test" }, "platform_admin_push")) }, 200, o);
      }
      const aboA = abonnementValide(body.abonnement);
      if (!aboA) return json({ ok: false, error: "Abonnement invalide." }, 400, o);
      const { count } = await db.from("platform_admin_push").select("id", { count: "exact", head: true });
      if ((count ?? 0) >= 20) return json({ ok: false, error: "Trop d'appareils enregistrés." }, 429, o);
      const { error } = await db.from("platform_admin_push").upsert({ user_id: ud.user.id, ...aboA }, { onConflict: "endpoint" });
      if (error) throw error;
      return json({ ok: true }, 200, o);
    }

    /* ---------- Abonnements (boutique ouverte obligatoire) ---------- */
    const slug = str(body.slug, 49).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return json({ ok: false, error: "Boutique invalide." }, 400, o);
    const { data: boutique } = await db.from("platform_boutiques").select("id,statut,central_runtime_status").eq("slug", slug).maybeSingle();
    if (!boutique || boutique.statut !== "active" || boutique.central_runtime_status !== "ready") return json({ ok: false, error: "Boutique indisponible." }, 404, o);
    // V187 : notifications réservées à la formule Complète.
    const { data: offreB } = await db.rpc("platform_offre_v187", { p_boutique_id: boutique.id });
    if (offreB !== "complete") return json({ ok: false, error: "Les notifications sont incluses dans la formule Complète." }, 403, o);
    const abo = abonnementValide(body.abonnement);
    if (!abo) return json({ ok: false, error: "Abonnement invalide." }, 400, o);

    if (action === "abonner-client") {
      const ref = str(body.ref, 40).toUpperCase(), jeton = str(body.token, 200);
      if (!ref || jeton.length < 16) return json({ ok: false, error: "Suivi invalide." }, 400, o);
      const { data: cmd } = await db.from("tenant_orders").select("id,statut").eq("boutique_id", boutique.id).eq("ref", ref).eq("suivi_hash", await sha256(jeton)).maybeSingle();
      if (!cmd) return json({ ok: false, error: "Commande introuvable." }, 404, o);
      if (["livree", "annulee", "archivee"].includes(cmd.statut)) return json({ ok: false, error: "Cette commande est terminée." }, 409, o);
      const { count } = await db.from("tenant_push_subscriptions").select("id", { count: "exact", head: true }).eq("boutique_id", boutique.id).eq("audience", "client").eq("order_ref", ref);
      if ((count ?? 0) >= 5) return json({ ok: false, error: "Trop d'appareils pour cette commande." }, 429, o);
      const { error } = await db.from("tenant_push_subscriptions").upsert({ boutique_id: boutique.id, audience: "client", order_ref: ref, ...abo },
        { onConflict: "boutique_id,audience,endpoint,order_ref", ignoreDuplicates: true });
      if (error) throw error;
      return json({ ok: true }, 200, o);
    }

    if (action === "abonner-commercant") {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return json({ ok: false, error: "Connexion requise." }, 401, o);
      const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
      if (ue || !ud?.user) return json({ ok: false, error: "Session expirée." }, 401, o);
      const { data: m } = await db.from("platform_boutique_memberships").select("role,statut").eq("boutique_id", boutique.id).eq("user_id", ud.user.id).maybeSingle();
      if (!m || m.statut !== "active" || m.role !== "owner") return json({ ok: false, error: "Accès refusé." }, 403, o);
      const { count } = await db.from("tenant_push_subscriptions").select("id", { count: "exact", head: true }).eq("boutique_id", boutique.id).eq("audience", "commercant");
      if ((count ?? 0) >= 20) return json({ ok: false, error: "Trop d'appareils enregistrés pour cette boutique." }, 429, o);
      // Un même téléphone n'est enregistré qu'une fois (order_ref vide pour le commerçant).
      const { error } = await db.from("tenant_push_subscriptions").upsert({ boutique_id: boutique.id, audience: "commercant", order_ref: "", user_id: ud.user.id, ...abo },
        { onConflict: "boutique_id,audience,endpoint,order_ref", ignoreDuplicates: true });
      if (error) throw error;
      return json({ ok: true }, 200, o);
    }
    return json({ ok: false, error: "Action non autorisée." }, 400, o);
  } catch (e) {
    console.error("push-api", e instanceof Error ? e.message : "erreur");
    return json({ ok: false, error: "Erreur interne." }, 500, o);
  }
});
