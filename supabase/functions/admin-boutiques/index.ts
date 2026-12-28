import { createClient } from "npm:@supabase/supabase-js@2";

// Correctif V48.2 : l'origine est normalisée (espaces et "/" final retirés), comme dans les
// autres fonctions. Sans cela, "https://site.github.io/" ne correspond jamais à l'en-tête
// Origin du navigateur et la requête est bloquée par CORS ("Load failed").
const rawAdminOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const adminOrigin = rawAdminOrigin === "*" ? "" : rawAdminOrigin;
const cors = {
  "Access-Control-Allow-Origin": adminOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const required = (key: string) => {
  const value = Deno.env.get(key);
  if (!value) throw new Error(`Secret serveur manquant : ${key}`);
  return value;
};
const cleanEmail = (value: unknown) => String(value ?? "").trim().toLowerCase();
const validHost = (value: string) => value.length <= 253 && value.length >= 4 &&
  !value.includes("/") && !value.includes("@") && !value.includes(":") &&
  value.split(".").length >= 2 && value.split(".").every(label =>
    label.length >= 1 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label));

async function cryptoKey() {
  const raw = required("PLATFORM_ENCRYPTION_KEY");
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("PLATFORM_ENCRYPTION_KEY doit être une clé base64 de 32 octets.");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt"]);
}
async function hashSecret(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}
function randomSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function encryptSecret(value: string) {
  if (!value) return { cipher: "", iv: "" };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(), new TextEncoder().encode(value));
  const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
  return { cipher: b64(new Uint8Array(cipher)), iv: b64(iv) };
}

async function findOrInviteOwner(db: ReturnType<typeof createClient>, email: string) {
  const { data: invited, error: inviteError } = await db.auth.admin.inviteUserByEmail(email);
  if (!inviteError && invited.user) return { user: invited.user, invitationSent: true };
  // Un compte existant peut déjà être présent dans Auth : on le rattache sans
  // créer de second utilisateur. La pagination est volontairement bornée.
  const { data: users, error: listError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw listError;
  const existing = users.users.find(user => user.email?.toLowerCase() === email);
  if (existing) return { user: existing, invitationSent: false };
  throw inviteError ?? new Error("Impossible d'inviter le compte client.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  // Correctif V48.1 : l'identité administrateur est vérifiée AVANT de lire ou de
  // mentionner un secret de configuration. Un appelant non admin ne reçoit jamais
  // le nom d'un secret manquant ni un message d'erreur interne.
  let isAdmin = false;
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Authentification requise." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const adminIds = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map(x => x.trim()).filter(Boolean);
    if (!url || !serviceKey || !adminIds.length) return json({ error: "Service d'administration non configuré." }, 503);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const token = auth.slice(7);
    const { data: authData, error: authError } = await db.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user || !adminIds.includes(user.id)) return json({ error: "Accès administrateur refusé." }, 403);
    isAdmin = true;
    const baseDomain = required("PLATFORM_BASE_DOMAIN").toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (!validHost(baseDomain)) return json({ error: "PLATFORM_BASE_DOMAIN invalide." }, 503);

    if (req.method === "GET") {
      const { data: boutiques, error } = await db.from("platform_boutiques").select(
        "id,slug,nom,secteur,template_id,modeles_autorises,bouton_ajout,liens_legaux,owner_email,telegram_bot_username,telegram_active,telegram_mode,telegram_shared_allowed,telegram_chat_id,statut,central_runtime_status,notes,cree_le,maj_le"
      ).order("cree_le", { ascending: false });
      if (error) throw error;
      // V189 : réglages de la galerie des modèles (proposé / conseillé).
      const { data: modeles, error: modelesError } = await db.from("platform_modeles").select("template_id,propose,conseille").order("template_id");
      if (modelesError) throw modelesError;
      const ids = (boutiques ?? []).map(b => b.id);
      if (!ids.length) return json({ boutiques: [], modeles: modeles ?? [], platform_base_domain: baseDomain });
      const [{ data: domains, error: domainError }, { data: memberships, error: membershipError }, { data: acces }] = await Promise.all([
        db.from("platform_boutique_domains").select("boutique_id,hostname,kind,statut,is_primary,verified_le").in("boutique_id", ids),
        db.from("platform_boutique_memberships").select("boutique_id,email,statut").in("boutique_id", ids),
        // V224 : autorisations d'assistance encore valides (accordées par chaque commerçant).
        db.from("platform_support_access").select("boutique_id,fin,revoque_le").in("boutique_id", ids).is("revoque_le", null).gt("fin", new Date().toISOString()),
      ]);
      if (domainError) throw domainError;
      if (membershipError) throw membershipError;
      const result = (boutiques ?? []).map(b => ({
        ...b,
        domains: (domains ?? []).filter(d => d.boutique_id === b.id),
        owner: (memberships ?? []).find(m => m.boutique_id === b.id) ?? null,
        assistance_fin: (acces ?? []).find((a: Record<string, unknown>) => a.boutique_id === b.id)?.fin ?? null,
      }));
      return json({ boutiques: result, modeles: modeles ?? [], platform_base_domain: baseDomain });
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Corps JSON invalide." }, 400);
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "Corps JSON invalide." }, 400);
    }
    // V261 : mise à jour atomique d'un seul lien légal (évite les écrasements entre interrupteurs).
    if (body.action === "liens_legaux") {
      const slugLegal = String(body.slug ?? "").trim().toLowerCase();
      const keyLegal = String(body.key ?? "");
      const enabledLegal = body.enabled;
      if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slugLegal)
        || !["mentions", "cgv", "confidentialite"].includes(keyLegal)
        || typeof enabledLegal !== "boolean") {
        return json({ error: "Réglage du lien légal invalide." }, 400);
      }
      const { data: liens, error: updateError } = await db.rpc("platform_admin_set_legal_link", {
        p_slug: slugLegal, p_key: keyLegal, p_enabled: enabledLegal,
      });
      if (updateError) throw updateError;
      if (!liens || typeof liens !== "object") throw new Error("Le serveur n'a pas retourné les réglages enregistrés.");
      return json({ slug: slugLegal, liens_legaux: liens });
    }
    // V189 : galerie des modèles — retirer un modèle de la liste proposée aux commerçants ou le conseiller.
    if (body.action === "modele") {
      const templateId = String(body.template_id ?? "");
      if (!/^c69-(0[1-9]|[1-9][0-9]|1[0-6][0-9]|170)$/.test(templateId)) return json({ error: "Modèle inconnu." }, 400);
      if (typeof body.propose !== "boolean" || typeof body.conseille !== "boolean") return json({ error: "Réglage du modèle invalide." }, 400);
      const { error: modeleError } = await db.from("platform_modeles").upsert({
        template_id: templateId, propose: body.propose, conseille: body.propose && body.conseille, maj_le: new Date().toISOString(),
      }, { onConflict: "template_id" });
      if (modeleError) throw modeleError;
      const { data: modeles, error: listError } = await db.from("platform_modeles").select("template_id,propose,conseille").order("template_id");
      if (listError) throw listError;
      return json({ modeles: modeles ?? [] });
    }
    const slug = String(body.slug ?? "").trim().toLowerCase();
    const nom = String(body.nom ?? "").trim();
    const ownerEmail = cleanEmail(body.owner_email);
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return json({ error: "Identifiant URL invalide (2 à 49 caractères)." }, 400);
    if (!nom || nom.length > 100) return json({ error: "Nom de boutique requis (100 caractères maximum)." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail) || ownerEmail.length > 254) return json({ error: "Adresse e-mail du propriétaire invalide." }, 400);
    const { data: existing, error: existingError } = await db.from("platform_boutiques")
      .select("id,statut,central_runtime_status,telegram_token_cipher,telegram_token_iv,telegram_active,telegram_webhook_secret_hash,telegram_bot_username,owner_email,liens_legaux")
      .eq("slug", slug).maybeSingle();
    if (existingError) throw existingError;
    // Correctif V48.1 : sans statut explicite, une boutique existante garde son statut.
    const statut = ["brouillon", "suspendue", "archivee", "active"].includes(String(body.statut))
      ? String(body.statut) : (existing?.statut ?? "brouillon");
    if (statut === "active" && existing?.statut !== "active") {
      if (existing?.central_runtime_status !== "ready") {
        return json({ error: "Activation bloquée : le runtime multi-boutique central n'a pas encore passé la recette RLS. La boutique peut être préparée en brouillon." }, 422);
      }
    }

    const botToken = String(body.telegram_bot_token ?? "").trim();
    let botUsername = "";
    let telegram = { cipher: "", iv: "" };
    if (botToken) {
      const check = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
      const result = await check.json();
      if (!check.ok || !result.ok) return json({ error: "Le token Telegram n'a pas été accepté par Telegram." }, 400);
      botUsername = result.result.username ?? "";
      telegram = await encryptSecret(botToken);
    }
    const customDomain = String(body.custom_domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
    let oldDomain: any = null;
    if (customDomain) {
      if (!validHost(customDomain) || customDomain === baseDomain || customDomain.endsWith(`.${baseDomain}`)) {
        return json({ error: "Domaine personnalisé invalide ou réservé au domaine CORNER69." }, 400);
      }
      const { data, error: oldDomainError } = await db.from("platform_boutique_domains")
        .select("id,boutique_id,verification_token_hash,statut").eq("hostname", customDomain).maybeSingle();
      if (oldDomainError) throw oldDomainError;
      oldDomain = data;
      if (oldDomain && oldDomain.boutique_id !== existing?.id) {
        return json({ error: "Ce domaine est déjà associé à une autre boutique." }, 409);
      }
    }
    const rotateWebhookSecret = !existing || !existing.telegram_webhook_secret_hash || body.rotate_webhook_secret === true;
    const webhookSecret = rotateWebhookSecret ? randomSecret() : "";
    const webhookSecretHash = rotateWebhookSecret ? await hashSecret(webhookSecret) : existing.telegram_webhook_secret_hash;
    const row: Record<string, unknown> = {
      slug, nom, secteur: String(body.secteur ?? "commerce").slice(0, 60),
      template_id: String(body.template_id ?? "").slice(0, 100),
      owner_email: ownerEmail,
      // Les champs Supabase client sont volontairement NULL : runtime central.
      supabase_url: null, supabase_publishable_key: null,
      telegram_bot_username: botToken ? botUsername : (existing?.telegram_bot_username || ""),
      telegram_chat_id: String(body.telegram_chat_id ?? "").trim().slice(0, 100),
      telegram_webhook_secret_hash: webhookSecretHash,
      telegram_token_cipher: telegram.cipher || existing?.telegram_token_cipher || "",
      telegram_token_iv: telegram.iv || existing?.telegram_token_iv || "",
      telegram_active: botToken ? true : (existing?.telegram_active ?? false),
      statut,
      notes: String(body.notes ?? "").slice(0, 2000), liens_legaux: existing?.liens_legaux ?? { mentions: true, cgv: true, confidentialite: true }, maj_le: new Date().toISOString(),
    };
    if (typeof body.telegram_active === "boolean") row.telegram_active = body.telegram_active;
    // V305 : une boutique NOUVELLE n'a aucune ancienne donnée à migrer : elle naît sur le runtime central « ready »,
    // comme une inscription autonome (platform_signup). Avant, elle restait « migration_pending » et son activation
    // était refusée (422) sans issue. Les boutiques existantes gardent leur état et la règle d'activation est inchangée.
    if (!existing) row.central_runtime_status = "ready";
    // V189 : modèles proposés au commerçant (tous / ceux de l'activité du modèle attribué / seulement le modèle attribué).
    if (["tous", "activite", "attribue"].includes(String(body.modeles_autorises))) row.modeles_autorises = String(body.modeles_autorises);
    // V193 : variante du bouton « + » du catalogue proposée par défaut (le commerçant peut en choisir une autre).
    if (typeof body.bouton_ajout === "string" && ["", "rond", "carre", "contour", "pilule", "panier", "plein", "texte"].includes(body.bouton_ajout)) row.bouton_ajout = body.bouton_ajout;
    // V129 : autorisation du bot partagé de la plateforme (réservée à l'administrateur, jamais au commerçant).
    if (typeof body.telegram_shared_allowed === "boolean") row.telegram_shared_allowed = body.telegram_shared_allowed;
    const { data: boutique, error: saveError } = await db.from("platform_boutiques").upsert(row, { onConflict: "slug" })
      .select("id,slug,nom,secteur,template_id,modeles_autorises,bouton_ajout,liens_legaux,owner_email,telegram_bot_username,telegram_active,telegram_mode,telegram_shared_allowed,telegram_chat_id,statut,central_runtime_status,notes,cree_le,maj_le").single();
    if (saveError) throw saveError;

    let ownerInvited = false;
    const { data: oldMembership, error: oldMembershipError } = await db.from("platform_boutique_memberships")
      .select("user_id,email").eq("boutique_id", boutique.id).maybeSingle();
    if (oldMembershipError) throw oldMembershipError;
    if (!oldMembership || oldMembership.email.toLowerCase() !== ownerEmail) {
      const ownerResult = await findOrInviteOwner(db, ownerEmail);
      const owner = ownerResult.user;
      const { error: memberError } = await db.from("platform_boutique_memberships").upsert({
        boutique_id: boutique.id, user_id: owner.id, email: ownerEmail, role: "owner",
        statut: owner.email_confirmed_at ? "active" : "invited", maj_le: new Date().toISOString(),
      }, { onConflict: "boutique_id" });
      if (memberError) throw memberError;
      ownerInvited = ownerResult.invitationSent;
    }

    const platformHost = `${slug}.${baseDomain}`;
    const { error: platformDomainError } = await db.from("platform_boutique_domains").upsert({
      boutique_id: boutique.id, hostname: platformHost, kind: "platform_subdomain", statut: "pending",
      is_primary: oldDomain?.statut !== "verified", verified_le: null,
    }, { onConflict: "hostname" });
    if (platformDomainError) throw platformDomainError;

    let customDomainChallenge: string | null = null;
    if (customDomain) {
      if (oldDomain && oldDomain.statut === "verified") {
        await db.from("platform_boutique_domains").update({ is_primary: false }).eq("boutique_id", boutique.id);
      } else {
        customDomainChallenge = randomSecret();
      }
      const tokenHash = customDomainChallenge ? await hashSecret(customDomainChallenge) : (oldDomain?.verification_token_hash ?? "");
      const { error: customError } = await db.from("platform_boutique_domains").upsert({
        boutique_id: boutique.id, hostname: customDomain, kind: "custom_domain",
        statut: oldDomain?.statut === "verified" ? "verified" : "pending",
        is_primary: oldDomain?.statut === "verified", verification_token_hash: tokenHash,
        verified_le: oldDomain?.statut === "verified" ? new Date().toISOString() : null,
      }, { onConflict: "hostname" });
      if (customError) throw customError;
    }

    const { data: domains, error: domainsError } = await db.from("platform_boutique_domains")
      .select("hostname,kind,statut,is_primary").eq("boutique_id", boutique.id);
    if (domainsError) throw domainsError;
    return json({
      boutique: { ...boutique, domains: domains ?? [] },
      owner_invited: ownerInvited,
      telegram_token_saved: Boolean(botToken),
      webhook_secret_created: rotateWebhookSecret,
      ...(rotateWebhookSecret ? { telegram_webhook_secret: webhookSecret } : {}),
      ...(customDomainChallenge ? { custom_domain_dns: { type: "TXT", name: `_corner69-verification.${customDomain}`, value: customDomainChallenge } } : {}),
      runtime_ready: boutique.central_runtime_status === "ready",
    });
  } catch (error) {
    console.error("admin-boutiques", error);
    return json({ error: isAdmin && error instanceof Error ? error.message : "Erreur serveur." }, 500);
  }
});
