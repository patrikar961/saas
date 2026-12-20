// CORNER69 V118/V120 (+ parcours par métier V169, rendez-vous V171, vérification clients V172, pages légales V175, abonnements V176) — API publique de la vitrine centrale (catalogue, commande, suivi).
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN, COURIER_SECRET_PEPPER (≥ 32).
// Aucun boutique_id n'est accepté du navigateur : le slug est résolu côté serveur.
// Prix, frais, stock et totaux sont recalculés en SQL (tenant_storefront_order_create_v124 → v118).
import { createClient } from "npm:@supabase/supabase-js@2";
import { boutonsSuivi, esc, notifyClient, notifyOwner } from "./notify.ts";

const configuredOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/$/, "");
const pepper = Deno.env.get("COURIER_SECRET_PEPPER") ?? "";
const cors = (origin: string | null) => ({
  ...(origin && configuredOrigin && origin === configuredOrigin ? { "Access-Control-Allow-Origin": configuredOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status = 200, origin: string | null = null) => new Response(JSON.stringify(body), {
  status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const fail = (message: string, status = 400, origin: string | null = null, extra: Record<string, unknown> = {}) =>
  json({ ok: false, error: message, ...extra }, status, origin);

const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
// V128 : limitation de débit serveur (fenêtre fixe, compteur en base). En cas d'erreur du limiteur on laisse passer :
// il protège contre l'énumération, il ne doit jamais couper la boutique.
// deno-lint-ignore no-explicit-any
async function limite(db: any, bid: string, cle: string, max: number, secondes: number): Promise<boolean> {
  try {
    const { data, error } = await db.rpc("tenant_rate_limit_hit_v128", { p_boutique_id: bid, p_key: cle, p_max: max, p_window_seconds: secondes });
    if (error) { console.error("rate-limit", error.message); return true; }
    return data !== false;
  } catch { return true; }
}
const TROP = "Trop de tentatives. Réessayez dans quelques minutes.";

function randomRef(len = 10) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const limit = 256 - (256 % alphabet.length);
  const out: string[] = [];
  while (out.length < len) {
    for (const b of crypto.getRandomValues(new Uint8Array(len * 2))) {
      if (b < limit && out.length < len) out.push(alphabet[b % alphabet.length]);
    }
  }
  return out.join("");
}

const CANAUX = ["whatsapp", "phone", "telegram", "sms"];
const REASONS: Record<string, [number, string]> = {
  mode_closed: [409, "Ce mode de réception n'est pas proposé par la boutique."],
  not_found: [404, "Commande introuvable."],
  not_delivered: [409, "Vous pourrez donner votre avis une fois la commande livrée."],
  already_reviewed: [409, "Vous avez déjà donné votre avis sur cette commande."],
  invalid_review: [400, "Choisissez une note de 1 à 5 et écrivez quelques mots."],
  not_declarable: [409, "Cette commande ne se règle pas par déclaration."],
  order_closed: [409, "Cette commande est clôturée."],
  already_received: [409, "Ce paiement est déjà confirmé."],
  wrong_method: [409, "Ce n'est pas le moyen de paiement de la commande."],
  invalid_hash: [400, "Le hash doit faire 64 caractères (avec ou sans « 0x » au début)."],
  invalid_codes: [400, "Codes invalides : au moins un chiffre, dix codes au maximum."],
  invalid_reference: [400, "Une référence courte : lettres, chiffres, tirets (4 à 60 caractères)."],
  payment_unsupported: [409, "Ce moyen de paiement n'est pas disponible pour ce mode."],
  referral_disabled: [409, "Le parrainage n'est pas proposé par cette boutique."],
  code_unknown: [404, "Code parrainage inconnu."],
  self_referral: [409, "Vous ne pouvez pas utiliser votre propre code."],
  referral_not_first: [409, "Le code parrainage est réservé à une première commande."],
  referral_minimum: [422, "Le montant minimum pour utiliser un code parrainage n'est pas atteint."],
  order_cancelled: [409, "Cette commande est annulée."],
  // V171 : rendez-vous
  rdv_closed: [409, "Les rendez-vous ne sont pas ouverts dans cette boutique."],
  service_unknown: [404, "Cette prestation n'est pas réservable."],
  slot_unavailable: [409, "Ce créneau vient d'être pris. Choisissez-en un autre."],
  too_late: [409, "Il est trop tard pour annuler en ligne : contactez la boutique."],
  cancel_disabled: [409, "L'annulation en ligne n'est pas proposée : contactez la boutique."],
  not_cancellable: [409, "Ce rendez-vous ne peut plus être annulé."],
  code_unavailable: [503, "Code indisponible, réessayez dans un instant."],
  invalid_item: [400, "Un article du panier est invalide."],
  invalid_quantity: [400, "Une quantité du panier est invalide."],
  product_unavailable: [409, "Un produit de votre panier n'est plus disponible. Actualisez la boutique."],
  out_of_stock: [409, "Un produit de votre panier est en rupture."],
  insufficient_stock: [409, "Stock insuffisant pour une quantité demandée."],
  option_required: [400, "Choisissez une variante pour un produit de votre panier."],
  minimum_not_reached: [422, "Le minimum de commande n'est pas atteint."],
  fees_not_configured: [409, "Les frais de livraison ne sont pas configurés : cette boutique ne peut pas livrer pour l'instant."],
};

// Sous-ensemble PUBLIC des réglages (liste blanche) : jamais de GPS, ni de clés internes.
function publicSettings(d: Record<string, unknown>, liensLegaux: unknown = null) {
  const liv = isObj(d.livraison) ? d.livraison : {};
  const modes = isObj(d.modes) ? d.modes : {};
  const livOk = typeof liv.frais === "number" && typeof liv.gratuiteAPartirDe === "number";
  const open = (k: string, dflt: boolean) => (modes[k] === undefined ? dflt : modes[k] === true);
  const pub = {
    meetup: open("meetup", true),
    livraison: open("livraison", true) && livOk, // pas de frais configurés = pas de livraison proposée
    envoi: open("envoi", false) && livOk,        // V120 : envoi ouvert seulement si demandé ET frais configurés
  };
  // V134 : le lieu de rendez-vous du meet-up (texte public) était saisi par le commerçant mais jamais transmis au client.
  const lieu = typeof modes.lieu_meetup === "string" ? modes.lieu_meetup.trim().slice(0, 120) : "";
  const ll = isObj(liensLegaux) ? liensLegaux : {};
  const out: Record<string, unknown> = { livraison: liv, modes: pub, modes_publics: lieu ? { ...pub, lieu_meetup: lieu } : pub,
    liens_legaux: { mentions: ll.mentions !== false, cgv: ll.cgv !== false, confidentialite: ll.confidentialite !== false } };
  // V120 : coordonnées de règlement affichées au client après une commande d'envoi (destinations publiques par nature).
  for (const k of ["crypto_adresse", "crypto_reseau", "iban", "titulaire"]) {
    if (typeof d[k] === "string" && d[k]) out[k] = (d[k] as string).slice(0, 120);
  }
  if (isObj(d.parrainage)) {
    const p = d.parrainage as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 ? v : 0);
    out.parrainage = { actif: p.actif === true, type: p.type === "fixe" ? "fixe" : "pct", filleul: n(p.filleul), parrain: n(p.parrain), minimum: n(p.minimum), max_remise: n(p.max_remise), avoir_jours: Math.min(3650, Math.trunc(n(p.avoir_jours))) };
  }
  for (const k of ["nom", "slogan", "baseline", "accroche", "contact", "accueil", "infos", "theme", "catalogue_layout", "catalogue_medias"]) {
    if (d[k] !== undefined) out[k] = d[k];
  }
  // Parcours par métier : questions posées au client (choix du commerçant, booléens seulement).
  const qc = questionsPubliques(d.questions_client);
  if (qc) out.questions_client = qc;
  // V171 : rendez-vous — sous-ensemble public (affichage et annulation ; le serveur revérifie tout).
  const rdv = rendezVousPublic(d.rendez_vous);
  if (rdv) out.rendez_vous = rdv;
  // V172 : vérification d'identité des nouveaux clients (texte à dire, canaux de la boutique).
  const vc = verificationPublique(d.verification_clients);
  if (vc) out.verification_clients = vc;
  // V175 : informations légales du vendeur (mentions, CGV, confidentialité) — textes bornés, publics par nature.
  const ml = mentionsPubliques(d.mentions_legales);
  if (ml) out.mentions_legales = ml;
  // V170 : vocabulaire des étapes (valeur fermée).
  if (typeof d.vocabulaire === "string" && ["auto", "standard", "cuisine", "confection"].includes(d.vocabulaire)) out.vocabulaire = d.vocabulaire;
  return out;
}
// Parcours par métier : réponses du client aux questions de la boutique. Texte borné, date au format AAAA-MM-JJ
// (aujourd'hui ou plus tard, dans l'année). Renvoie null s'il n'y a rien, ou { erreur } si la date est invalide.
function reponsesMetier(v: unknown): Record<string, unknown> | null | { erreur: string } {
  if (!isObj(v)) return null;
  const out: Record<string, unknown> = {};
  if (isObj(v.offrir)) {
    const o = { destinataire: str(v.offrir.destinataire, 80), tel: str(v.offrir.tel, 30), message: str(v.offrir.message, 300) };
    if (o.tel && !/^[0-9 +().-]{6,30}$/.test(o.tel)) return { erreur: "Le téléphone du destinataire est invalide." };
    if (o.destinataire || o.message) out.offrir = o;
  }
  const date = str(v.date, 10);
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + "T00:00:00Z"))) return { erreur: "La date souhaitée est invalide." };
    const hier = new Date(Date.now() - 36 * 3600_000).toISOString().slice(0, 10); // marge de fuseau horaire
    const max = new Date(Date.now() + 366 * 86400_000).toISOString().slice(0, 10);
    if (date < hier || date > max) return { erreur: "Choisissez une date à partir d'aujourd'hui (dans l'année)." };
    out.date = date;
  }
  const allergies = str(v.allergies, 300); if (allergies) out.allergies = allergies;
  const perso = str(v.perso, 120); if (perso) out.perso = perso;
  return Object.keys(out).length ? out : null;
}
function mentionsPubliques(v: unknown) {
  if (!isObj(v)) return undefined;
  const lim: Record<string, number> = { nom: 120, forme: 60, siret: 20, rcs: 80, capital: 30, adresse: 200, email: 120, telephone: 30,
    tva: 20, directeur: 120, mediateur_nom: 120, mediateur_site: 200 };
  const out: Record<string, unknown> = { statut: v.statut === "societe" ? "societe" : "entrepreneur", franchise_tva: v.franchise_tva === true };
  for (const k of Object.keys(lim)) out[k] = str(v[k], lim[k]);
  if (out.mediateur_site && !/^https?:\/\//i.test(String(out.mediateur_site))) out.mediateur_site = "";
  return out;
}
function verificationPublique(v: unknown) {
  if (!isObj(v) || v.actif !== true) return undefined;
  const canaux = (Array.isArray(v.canaux) ? v.canaux : []).filter((c) => c === "whatsapp" || c === "telegram" || c === "bot");
  return { actif: true, texte: str(v.texte, 200), canaux: canaux.length ? canaux : ["whatsapp"] };
}
function rendezVousPublic(v: unknown) {
  if (!isObj(v) || v.actif !== true) return undefined;
  const ent = (x: unknown, min: number, max: number, def: number) => (typeof x === "number" && Number.isInteger(x) ? Math.min(max, Math.max(min, x)) : def);
  const horaires: Record<string, { debut: string; fin: string }[]> = {};
  const h = isObj(v.horaires) ? v.horaires : {};
  for (const j of ["1", "2", "3", "4", "5", "6", "7"]) {
    const l = Array.isArray(h[j]) ? h[j] as unknown[] : [];
    horaires[j] = l.filter(isObj).map((p) => ({ debut: str(p.debut, 5), fin: str(p.fin, 5) }))
      .filter((p) => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(p.debut) && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(p.fin)).slice(0, 4);
  }
  return { actif: true, confirmation: v.confirmation === "manuelle" ? "manuelle" : "auto", delai_max_jours: ent(v.delai_max_jours, 1, 180, 30),
    annulation_client: v.annulation_client !== false, annulation_heures: ent(v.annulation_heures, 0, 168, 24), horaires };
}
const QUAND = (iso: unknown) => {
  try {
    return new Date(String(iso)).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  } catch { return String(iso ?? ""); }
};
function questionsPubliques(v: unknown) {
  if (!isObj(v)) return undefined;
  const q: Record<string, boolean> = {};
  for (const k of ["offrir", "date", "allergies", "perso"]) q[k] = v[k] === true;
  return q;
}

function stockEtat(stock: unknown, optionId?: string): "disponible" | "rupture" {
  const s = isObj(stock) ? stock : {};
  if (s.etat === "rupture") return "rupture";
  if (optionId && isObj(s.options) && typeof s.options[optionId] === "number") return (s.options[optionId] as number) > 0 ? "disponible" : "rupture";
  if (typeof s.quantite === "number" && !optionId) return s.quantite > 0 ? "disponible" : "rupture";
  return "disponible";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!configuredOrigin || configuredOrigin === "*") return fail("Origine frontend non configurée côté serveur.", 503, origin);
  if (origin && origin !== configuredOrigin) return fail("Origine non autorisée.", 403, origin);
  if (req.method === "OPTIONS") return new Response(origin ? null : "ok", { headers: cors(origin), status: origin ? 204 : 200 });
  if (req.method !== "POST") return fail("Méthode non autorisée.", 405, origin);
  if (pepper.length < 32) return fail("Service boutique non configuré.", 503, origin);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return fail("Service central non configuré.", 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });

    const raw = await req.text();
    if (enc.encode(raw).byteLength > 20000) return fail("Requête trop volumineuse.", 413, origin);
    let body: Record<string, unknown>;
    try { const p = JSON.parse(raw); if (!isObj(p)) return fail("Corps JSON invalide.", 400, origin); body = p; }
    catch { return fail("Corps JSON invalide.", 400, origin); }

    const slug = str(body.slug, 49).toLowerCase();
    const action = str(body.action, 20);
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) return fail("Identifiant de boutique invalide.", 400, origin);
    if (!["catalogue", "create-order", "track", "declare-payment", "leave-review", "verify-referral", "my-referral", "track-by-phone",
      "booking-slots", "create-booking", "track-booking", "cancel-booking"].includes(action)) return fail("Action non autorisée.", 400, origin);

    const { data: boutique, error: be } = await db.from("platform_boutiques")
      .select("id,nom,statut,central_runtime_status,liens_legaux").eq("slug", slug).maybeSingle();
    if (be) throw be;
    if (!boutique || boutique.statut !== "active") return fail("Boutique indisponible.", 404, origin);
    if (boutique.central_runtime_status !== "ready") return fail("La boutique n'est pas encore ouverte.", 409, origin);
    const bid: string = boutique.id;
    // V176 : essai terminé ou abonnement arrêté → plus de catalogue ni de nouvelle commande ou réservation.
    // Le suivi, l'annulation d'un rendez-vous, l'avis et la déclaration de paiement des commandes existantes restent possibles.
    if (["catalogue", "create-order", "booking-slots", "create-booking", "verify-referral"].includes(action)) {
      const { data: ouverte, error: oe0 } = await db.rpc("platform_boutique_ouverte_v176", { p_boutique_id: bid });
      if (oe0) throw oe0;
      if (ouverte === false) return fail("Cette boutique est momentanément fermée.", 403, origin, { reason: "store_closed" });
    }
    const ipBrute = (req.headers.get("cf-connecting-ip") ?? (req.headers.get("x-forwarded-for") ?? "").split(",")[0] ?? "").trim() || "inconnue";
    const ipCle = (await sha256(ipBrute)).slice(0, 24);

    /* ---------- Catalogue + réglages publics ---------- */
    if (action === "catalogue") {
      const [{ data: prods, error: pe }, { data: cats, error: ce }, { data: st, error: se }, { data: rv }] = await Promise.all([
        db.from("tenant_products").select("id,nom,rayon,prix,stock,contenu").eq("boutique_id", bid).eq("actif", true).order("nom", { ascending: true }).limit(500),
        db.from("tenant_categories").select("id,nom,emoji,icon_url,position").eq("boutique_id", bid).order("position", { ascending: true }).limit(100),
        db.from("tenant_settings").select("donnees").eq("boutique_id", bid).maybeSingle(),
        db.from("tenant_business_records").select("donnees,cree_le").eq("boutique_id", bid).eq("ressource", "reviews")
          .eq("donnees->>statut", "publie").order("cree_le", { ascending: false }).limit(30),
      ]);
      if (pe) throw pe; if (ce) throw ce; if (se) throw se;
      const produits = (prods ?? []).map((p: Record<string, unknown>) => {
        const contenu = isObj(p.contenu) ? p.contenu : {};
        const options = Array.isArray(contenu.options) ? contenu.options.filter(isObj).map((o) => ({
          id: o.id, nom: o.nom, prix: o.prix, stock: stockEtat(p.stock, String(o.id)),
        })) : [];
        return { id: p.id, nom: p.nom, rayon: p.rayon, prix: p.prix, stock: stockEtat(p.stock), contenu: { ...contenu, options } };
      });
      const reglages = publicSettings(isObj(st?.donnees) ? st!.donnees as Record<string, unknown> : {}, boutique.liens_legaux);
      reglages.nom = reglages.nom ?? boutique.nom;
      // V121 : seuls les avis PUBLIÉS par le commerçant sortent, avec trois champs.
      const avis = (rv ?? []).map((r: Record<string, unknown>) => {
        const d = isObj(r.donnees) ? r.donnees : {};
        return { auteur: str(d.auteur, 40) || "Client", note: Math.min(5, Math.max(1, Number(d.note) || 5)), texte: str(d.texte, 600), cree_le: r.cree_le };
      });
      return json({ ok: true, produits, categories: cats ?? [], reglages, avis }, 200, origin);
    }

    /* ---------- V124 : aperçu de remise parrainage (public, n'écrit rien) ---------- */
    if (action === "verify-referral") {
      if (!(await limite(db, bid, "vr:" + ipCle, 40, 600))) return fail(TROP, 429, origin, { reason: "rate_limited" });
      const { data: d, error: de } = await db.rpc("tenant_storefront_referral_quote_v124", {
        p_boutique_id: bid, p_code: str(body.code, 12).toUpperCase(), p_tel: str(body.telephone, 30), p_sous: Number(body.sous_total) || 0,
      });
      if (de) throw de;
      const r = isObj(d) ? d : {};
      if (r.ok !== true) { const m = REASONS[String(r.reason)]; return fail(m ? m[1] : "Code refusé.", m ? m[0] : 409, origin, { reason: r.reason }); }
      return json({ ok: true, remise: Number(r.remise) || 0 }, 200, origin);
    }

    /* ---------- Création de commande ---------- */
    if (action === "create-order") {
      const idem = str(body.idem_key, 100);
      if (!/^[A-Za-z0-9_-]{24,100}$/.test(idem)) return fail("Requête invalide (clé d'idempotence).", 400, origin);
      const mode = str(body.mode, 12);
      if (!["meetup", "livraison", "envoi"].includes(mode)) return fail("Mode de réception invalide.", 400, origin);
      const nom = str(body.nom, 80);
      const tel = str(body.telephone, 30);
      if (nom.length < 2) return fail("Indiquez votre nom.", 400, origin);
      if (tel.replace(/\D/g, "").length < 9 || !/^[0-9 +().-]{9,30}$/.test(tel)) return fail("Indiquez un téléphone valide.", 400, origin);
      const adresse = mode === "meetup" ? "Retrait sur place" : str(body.adresse, 200);
      if (mode !== "meetup" && adresse.length < 4) return fail("Indiquez votre adresse.", 400, origin);
      if (!Array.isArray(body.articles) || body.articles.length < 1 || body.articles.length > 40) return fail("Panier invalide.", 400, origin);
      const items = body.articles.map((a) => {
        const o = isObj(a) ? a : {};
        return { id: str(o.id, 120), option: str(o.option_id ?? o.option, 120), qte: Number(o.qte) };
      });
      if (items.some((i) => !i.id || !Number.isInteger(i.qte))) return fail("Panier invalide.", 400, origin);

      const paiement = str(body.paiement, 12) || (mode === "envoi" ? "" : "especes");
      if (!(mode === "envoi" ? ["crypto", "pcs", "virement"] : ["especes"]).includes(paiement)) {
        return fail(REASONS.payment_unsupported[1], 409, origin, { reason: "payment_unsupported" });
      }
      // Canal de recontact : valeur imposée côté serveur (téléphone du client, ou id Telegram numérique).
      const canal = str(body.contact, 12);
      let canalValeur = "";
      if (canal) {
        if (!CANAUX.includes(canal)) return fail("Canal de contact invalide.", 400, origin);
        if (canal === "telegram") {
          canalValeur = str(body.contactValeur, 20);
          // V213 : identifiant facultatif. Vide = le client relie sa commande en un geste après coup
          // (bouton « Activer le suivi Telegram » → le bot de la boutique relie la commande à son compte).
          if (canalValeur && !/^[1-9][0-9]{4,19}$/.test(canalValeur)) return fail("Indiquez votre ID Telegram numérique (pas votre @pseudo).", 400, origin);
        } else canalValeur = tel;
      }
      const codeParrain = str(body.codeParrain, 12).toUpperCase();
      if (codeParrain && !/^(STV|C69)-[A-Z0-9]{5}$/.test(codeParrain)) return fail(REASONS.code_unknown[1], 404, origin, { reason: "code_unknown" });
      // Anti-abus minimal : 5 commandes par heure et par téléphone et boutique.
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count, error: ce } = await db.from("tenant_orders").select("id", { count: "exact", head: true })
        .eq("boutique_id", bid).eq("client->>tel", tel).gte("cree_le", since);
      if (ce) throw ce;
      if ((count ?? 0) >= 5) return fail("Trop de commandes récentes avec ce numéro. Réessayez plus tard.", 429, origin);

      const metier = reponsesMetier(body.metier);
      if (metier && typeof metier.erreur === "string") return fail(metier.erreur, 400, origin);
      const client: Record<string, unknown> = {
        nom, tel, adresse, code_postal: str(body.codePostal, 12), ville: str(body.ville, 80),
        creneau: str(body.creneau, 80), note: str(body.note, 400),
        contact_canal: canal, contact_valeur: canalValeur,
      };
      if (metier) client.metier = metier;
      // V172 : premier achat dans cette boutique → vérification d'identité demandée (si le commerçant l'a activée).
      const { data: stv } = await db.from("tenant_settings").select("donnees").eq("boutique_id", bid).maybeSingle();
      const vcl = isObj(stv?.donnees) && isObj((stv!.donnees as Record<string, unknown>).verification_clients)
        ? (stv!.donnees as Record<string, unknown>).verification_clients as Record<string, unknown> : null;
      if (vcl && vcl.actif === true) {
        const { data: dejaVerifie, error: ve } = await db.rpc("tenant_customer_is_verified_v172", { p_boutique_id: bid, p_tel: tel });
        if (ve) throw ve;
        if (dejaVerifie !== true) client.verification = "a_faire";
      }
      // Jeton de suivi dérivé de la clé d'idempotence + secret serveur : un rejeu réseau
      // retrouve le même jeton, sans jamais le stocker en clair.
      const token = await hmac(pepper, "suivi:" + bid + ":" + idem);
      const tokenHash = await sha256(token);

      let result: Record<string, unknown> | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error } = await db.rpc("tenant_storefront_order_create_v124", {
          p_boutique_id: bid, p_idem: idem, p_ref: randomRef(), p_token_hash: tokenHash,
          p_items: items, p_client: client, p_mode: mode, p_paiement: paiement,
          p_code: codeParrain,
        });
        if (error) {
          if (String(error.code) === "22023") return fail("Commande invalide.", 400, origin);
          throw error;
        }
        result = isObj(data) ? data : null;
        if (result && result.reason === "ref_conflict") continue;
        break;
      }
      if (!result) throw new Error("Réponse de création de commande invalide.");
      if (result.ok !== true) {
        const m = REASONS[String(result.reason)];
        if (!m) throw new Error("Refus de commande inattendu : " + String(result.reason));
        return fail(m[1], m[0], origin, { reason: result.reason, product: result.product ?? undefined });
      }
      // V122 : alerte la boutique (et le client s'il a choisi Telegram). Jamais bloquant, jamais de secret de paiement.
      if (result.replayed !== true) {
        const eur = (v: unknown) => `${(Number(v) || 0).toFixed(2).replace(".", ",")} €`;
        const libMode = mode === "envoi" ? "Envoi de colis" : mode === "livraison" ? "Livraison" : "Retrait / meet-up";
        // V160 : le commerçant voit tous les articles et variantes ; frais de livraison ou de port seulement s'il y en a un.
        const { data: od } = await db.from("tenant_orders").select("id,lignes").eq("boutique_id", bid).eq("ref", result.ref).maybeSingle();
        const lignes = Array.isArray(od?.lignes) ? (od!.lignes as Record<string, unknown>[]) : [];
        const articles = lignes.map((l) => {
          const q = Number(l.qte) || 0, opt = str(l.option_nom, 80);
          return `• ${q} × ${esc(str(l.nom, 120))}${opt ? ` (${esc(opt)})` : ""} — ${eur((Number(l.prix) || 0) * q)}`;
        }).join("\n");
        const remise = Number(result.remise) || 0, avoir = Number(result.remise_avoir) || 0;
        const lignesMetier = (m: Record<string, unknown> | null) => {
          if (!m) return [] as string[];
          const o = isObj(m.offrir) ? m.offrir : null, l: string[] = [];
          if (o && (o.destinataire || o.message)) {
            l.push(`🎁 <b>Pour offrir</b>${o.destinataire ? ` à ${esc(o.destinataire)}` : ""}${o.tel ? ` · 📞 ${esc(o.tel)}` : ""}`);
            if (o.message) l.push(`💌 Carte : « ${esc(o.message)} »`);
          }
          if (m.date) { const [a, mo, j] = String(m.date).split("-"); l.push(`📅 Souhaitée le ${j}/${mo}/${a}`); }
          if (m.allergies) l.push(`⚠️ Allergies / précisions : ${esc(m.allergies)}`);
          if (m.perso) l.push(`✍️ Personnalisation : ${esc(m.perso)}`);
          return l;
        };
        const adresseTxt = mode === "meetup" ? "" : `\n📍 ${esc([adresse, client.code_postal, client.ville].filter(Boolean).join(" "))}`;
        const msg = [
          `🧾 <b>Nouvelle commande ${esc(result.ref)}</b>`,
          `👤 ${esc(nom)} · 📞 ${esc(tel)}`,
          `🚚 ${libMode}${adresseTxt}${client.creneau ? `\n🕘 ${esc(client.creneau)}` : ""}`,
          articles ? `\n🛒 <b>Articles</b>\n${articles}` : "",
          "",
          remise > 0 ? `🎁 Remise parrainage : −${eur(remise)}` : "",
          avoir > 0 ? `🎁 Avoir utilisé : −${eur(avoir)}` : "",
          mode === "livraison" ? `🚚 Frais de livraison : ${eur(result.frais)}` : mode === "envoi" ? `📦 Frais de port : ${eur(result.frais)}` : "",
          `💶 <b>Total : ${eur(result.total)}</b>`,
          `💳 ${paiement === "especes" ? "Espèces à la remise" : ({ crypto: "Crypto", pcs: "Coupons PCS", virement: "Virement" } as Record<string, string>)[paiement] + " — paiement à déclarer par le client"}`,
          client.note ? `📝 ${esc(client.note)}` : "",
          ...lignesMetier(metier as Record<string, unknown> | null),
          client.verification === "a_faire" ? "🪪 <b>Nouveau client</b> : vérification d'identité demandée (pièce d'identité + selfie vidéo). Confirmez la commande après vérification." : "",
        ].filter((x, i) => x !== "" || i === 4).join("\n");
        const attente = Promise.allSettled([
          notifyOwner(db, bid, msg, { slug, orderId: od?.id ? String(od.id) : undefined }),
          canal === "telegram" ? notifyClient(db, bid, canalValeur, `🧾 <b>Commande ${esc(result.ref)} reçue</b>\nTotal ${eur(result.total)}. Nous vous écrivons ici à chaque étape.`, boutonsSuivi(slug, String(result.ref))) : Promise.resolve(false),
        ]);
        await Promise.race([attente, new Promise((r) => setTimeout(r, 4500))]);
      }
      return json({
        ok: true, ref: result.ref, jeton: token, statut: result.statut, etape: 0, verification: client.verification === "a_faire" ? "a_faire" : undefined,
        total: result.total, frais: result.frais, sous_total: result.sous_total, remise: result.remise ?? 0, remise_avoir: Number(result.remise_avoir) || 0, replayed: result.replayed === true,
      }, 200, origin);
    }

    /* ---------- V171 : créneaux libres d'une prestation (public, lecture seule) ---------- */
    if (action === "booking-slots") {
      if (!(await limite(db, bid, "bs:" + ipCle, 120, 600))) return fail(TROP, 429, origin, { reason: "rate_limited" });
      const jour = str(body.jour, 10), prestation = str(body.prestation, 120);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !prestation) return fail("Demande invalide.", 400, origin);
      const { data: d, error: de } = await db.rpc("tenant_booking_slots_v171", { p_boutique_id: bid, p_prestation_id: prestation, p_jour: jour });
      if (de) { if (["22023", "22007", "22008"].includes(String(de.code))) return fail("Demande invalide.", 400, origin); throw de; }
      const r = isObj(d) ? d : {};
      if (r.ok !== true) { const m = REASONS[String(r.reason)]; return fail(m ? m[1] : "Indisponible.", m ? m[0] : 409, origin, { reason: r.reason }); }
      return json({ ok: true, creneaux: Array.isArray(r.creneaux) ? r.creneaux : [], duree: Number(r.duree) || 0 }, 200, origin);
    }

    /* ---------- V171 : réservation d'un rendez-vous ---------- */
    if (action === "create-booking") {
      if (!(await limite(db, bid, "cb:" + ipCle, 20, 600))) return fail(TROP, 429, origin, { reason: "rate_limited" });
      const idem = str(body.idem_key, 100);
      if (!/^[A-Za-z0-9_-]{24,100}$/.test(idem)) return fail("Requête invalide (clé d'idempotence).", 400, origin);
      const prestation = str(body.prestation, 120), jour = str(body.jour, 10), heure = str(body.heure, 5);
      if (!prestation || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(heure)) return fail("Choisissez un jour et un créneau.", 400, origin);
      const nom = str(body.nom, 80), tel = str(body.telephone, 30);
      if (nom.length < 2) return fail("Indiquez votre nom.", 400, origin);
      if (tel.replace(/\D/g, "").length < 9 || !/^[0-9 +().-]{9,30}$/.test(tel)) return fail("Indiquez un téléphone valide.", 400, origin);
      const canal = str(body.contact, 12);
      let canalValeur = "";
      if (canal) {
        if (!CANAUX.includes(canal)) return fail("Canal de contact invalide.", 400, origin);
        if (canal === "telegram") {
          canalValeur = str(body.contactValeur, 20);
          if (!/^[1-9][0-9]{4,19}$/.test(canalValeur)) return fail("Indiquez votre ID Telegram numérique (pas votre @pseudo).", 400, origin);
        } else canalValeur = tel;
      }
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count, error: ce } = await db.from("tenant_bookings").select("id", { count: "exact", head: true })
        .eq("boutique_id", bid).eq("client->>tel", tel).gte("cree_le", since);
      if (ce) throw ce;
      if ((count ?? 0) >= 5) return fail("Trop de réservations récentes avec ce numéro. Réessayez plus tard.", 429, origin);
      const client = { nom, tel, contact_canal: canal, contact_valeur: canalValeur, note: str(body.note, 400) };
      const token = await hmac(pepper, "rdv:" + bid + ":" + idem);
      let r: Record<string, unknown> | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error } = await db.rpc("tenant_booking_create_v171", {
          p_boutique_id: bid, p_idem: idem, p_ref: randomRef(), p_token_hash: await sha256(token),
          p_prestation_id: prestation, p_debut: `${jour} ${heure}:00 Europe/Paris`, p_client: client,
        });
        if (error) { if (["22023", "22007", "22008"].includes(String(error.code))) return fail("Réservation invalide.", 400, origin); throw error; }
        r = isObj(data) ? data : null;
        if (r && r.reason === "ref_conflict") continue;
        break;
      }
      if (!r) throw new Error("Réponse de réservation invalide.");
      if (r.ok !== true) { const m = REASONS[String(r.reason)]; return fail(m ? m[1] : "Réservation refusée.", m ? m[0] : 409, origin, { reason: r.reason }); }
      const p = isObj(r.prestation) ? r.prestation : {};
      if (r.replayed !== true) {
        const eur = (v: unknown) => `${(Number(v) || 0).toFixed(2).replace(".", ",")} €`;
        const msg = [
          `📅 <b>${r.statut === "demande" ? "Demande de rendez-vous" : "Nouveau rendez-vous"} ${esc(r.ref)}</b>`,
          `👤 ${esc(nom)} · 📞 ${esc(tel)}`,
          `✂️ ${esc(p.nom)} (${Number(p.duree) || 0} min) — ${eur(p.prix)}`,
          `🕘 ${esc(QUAND(r.debut))}`,
          r.statut === "demande" ? "⏳ À confirmer dans votre tableau de bord." : "✅ Confirmé automatiquement.",
          client.note ? `📝 ${esc(client.note)}` : "",
        ].filter(Boolean).join("\n");
        await Promise.race([Promise.allSettled([
          notifyOwner(db, bid, msg),
          canal === "telegram" ? notifyClient(db, bid, canalValeur, `📅 <b>Rendez-vous ${r.statut === "demande" ? "demandé" : "confirmé"}</b>\n${esc(p.nom)} — ${esc(QUAND(r.debut))}\nRéférence <code>${esc(r.ref)}</code>`) : Promise.resolve(false),
        ]), new Promise((ok) => setTimeout(ok, 4500))]);
      }
      return json({ ok: true, ref: r.ref, jeton: token, statut: r.statut, debut: r.debut, fin: r.fin, prestation: p, replayed: r.replayed === true }, 200, origin);
    }

    /* ---------- V126 : suivi depuis un autre appareil (référence + téléphone de la commande), lecture seule ---------- */
    if (action === "track-by-phone") {
      const r = str(body.ref, 40).toUpperCase();
      if (!(await limite(db, bid, "tp:ip:" + ipCle, 20, 600)) || !(await limite(db, bid, "tp:ref:" + r.slice(0, 20), 8, 600))) {
        return fail(TROP, 429, origin, { reason: "rate_limited" });
      }
      const digits = str(body.telephone, 30).replace(/\D/g, "").slice(-9);
      if (!/^[A-Z0-9]{8,16}$/.test(r) || digits.length < 9) return fail("Suivi introuvable.", 404, origin);
      const { data: oo, error: oerr } = await db.from("tenant_orders").select("ref,statut,client,lignes,totaux,cree_le,maj_le")
        .eq("boutique_id", bid).eq("ref", r).maybeSingle();
      if (oerr) throw oerr;
      const c0 = isObj(oo?.client) ? { ...(oo!.client as Record<string, unknown>) } : {};
      // Même réponse pour « inconnue » et « mauvais téléphone » : aucune fuite d'existence.
      if (!oo || String(c0.tel ?? "").replace(/\D/g, "").slice(-9) !== digits) return fail("Suivi introuvable.", 404, origin);
      if (c0.codes_pcs) { delete c0.codes_pcs; c0.codes_pcs_declares = true; }
      const ET: Record<string, number> = { en_cours: 0, confirmee: 1, preparee: 2, expediee: 3, livree: 4 };
      return json({ ok: true, commande: { ...oo, client: c0, etape: ET[String(oo.statut)] ?? 0 } }, 200, origin);
    }

    /* ---------- Suivi client (référence + jeton) ---------- */
    const ref = str(body.ref, 40).toUpperCase();
    const suivi = str(body.token, 200);
    if (!ref || suivi.length < 16) return fail("Suivi invalide.", 400, origin);

    /* ---------- V171 : suivi et annulation d'un rendez-vous (référence + jeton) ---------- */
    if (action === "track-booking") {
      const { data: b, error: e } = await db.from("tenant_bookings").select("ref,statut,debut,fin,prestation,cree_le,maj_le")
        .eq("boutique_id", bid).eq("ref", ref).eq("suivi_hash", await sha256(suivi)).maybeSingle();
      if (e) throw e;
      if (!b) return fail("Rendez-vous introuvable.", 404, origin);
      return json({ ok: true, rdv: b }, 200, origin);
    }
    if (action === "cancel-booking") {
      const { data: d, error: de } = await db.rpc("tenant_booking_cancel_v171", { p_boutique_id: bid, p_ref: ref, p_token_hash: await sha256(suivi) });
      if (de) { if (String(de.code) === "22023") return fail("Demande invalide.", 400, origin); throw de; }
      const r = isObj(d) ? d : {};
      if (r.ok !== true) { const m = REASONS[String(r.reason)]; return fail(m ? m[1] : "Annulation refusée.", m ? m[0] : 409, origin, { reason: r.reason }); }
      await Promise.race([notifyOwner(db, bid, `❌ <b>Rendez-vous annulé par le client</b> : <code>${esc(ref)}</code>. Le créneau est de nouveau libre.`), new Promise((ok) => setTimeout(ok, 4500))]);
      return json({ ok: true, statut: "annulee" }, 200, origin);
    }

    /* ---------- V124 : mon code parrainage (référence + jeton) ---------- */
    if (action === "my-referral") {
      const { data: d, error: de } = await db.rpc("tenant_storefront_referral_mine_v124", { p_boutique_id: bid, p_ref: ref, p_token_hash: await sha256(suivi) });
      if (de) { if (String(de.code) === "22023") return fail("Demande invalide.", 400, origin); throw de; }
      const r = isObj(d) ? d : {};
      if (r.ok !== true) { const m = REASONS[String(r.reason)]; return fail(m ? m[1] : "Code indisponible.", m ? m[0] : 404, origin, { reason: r.reason }); }
      return json({ ok: true, code: r.code, filleuls: Number(r.filleuls) || 0, en_attente: Number(r.en_attente) || 0, gains: Number(r.gains) || 0, avoir: Number(r.avoir) || 0,
        // V159 : prochaine expiration de l'avoir (null = sans expiration) et montant concerné.
        avoir_expire_le: typeof r.avoir_expire_le === "string" ? r.avoir_expire_le : null, avoir_expirant: Number(r.avoir_expirant) || 0 }, 200, origin);
    }

    /* ---------- Avis (commande livrée uniquement) ---------- */
    if (action === "leave-review") {
      const { data: d, error: de } = await db.rpc("tenant_storefront_review_create_v121", {
        p_boutique_id: bid, p_ref: ref, p_token_hash: await sha256(suivi),
        p_note: Math.trunc(Number(body.note)) || 0, p_auteur: str(body.auteur, 40), p_texte: String(body.texte ?? "").slice(0, 600),
      });
      if (de) { if (String(de.code) === "22023") return fail("Avis invalide.", 400, origin); throw de; }
      const r = isObj(d) ? d : {};
      if (r.ok !== true) {
        const m = REASONS[String(r.reason)];
        return fail(m ? m[1] : "Avis refusé.", m ? m[0] : 409, origin, { reason: r.reason });
      }
      return json({ ok: true, message: "Merci, votre avis sera publié après relecture." }, 200, origin);
    }

    /* ---------- Déclaration de paiement (envoi) ---------- */
    if (action === "declare-payment") {
      const { data: d, error: de } = await db.rpc("tenant_storefront_declare_payment_v120", {
        p_boutique_id: bid, p_ref: ref, p_token_hash: await sha256(suivi),
        p_moyen: str(body.moyen, 12), p_valeur: String(body.valeur ?? "").slice(0, 500),
      });
      if (de) { if (String(de.code) === "22023") return fail("Déclaration invalide.", 400, origin); throw de; }
      const r = isObj(d) ? d : {};
      if (r.ok !== true) {
        const m = REASONS[String(r.reason)];
        return fail(m ? m[1] : "Déclaration refusée.", m ? m[0] : 409, origin, { reason: r.reason });
      }
      await Promise.race([notifyOwner(db, bid, `💳 <b>Paiement déclaré</b> pour la commande <code>${esc(ref)}</code> : à vérifier puis confirmer dans votre tableau de bord.`), new Promise((r) => setTimeout(r, 4500))]);
      return json({ ok: true, etat: "declare", message: "Paiement déclaré. La boutique vérifie et vous confirme." }, 200, origin);
    }
    const { data: o, error: oe } = await db.from("tenant_orders")
      .select("ref,statut,client,lignes,totaux,cree_le,maj_le")
      .eq("boutique_id", bid).eq("ref", ref).eq("suivi_hash", await sha256(suivi)).maybeSingle();
    if (oe) throw oe;
    if (!o) return fail("Suivi introuvable.", 404, origin);
    const ETAPE: Record<string, number> = { en_cours: 0, confirmee: 1, preparee: 2, expediee: 3, livree: 4 };
    // Les codes PCS valent de l'argent : jamais renvoyés, même à leur auteur.
    const cl = isObj(o.client) ? { ...o.client } : {};
    if (cl.codes_pcs) { delete cl.codes_pcs; cl.codes_pcs_declares = true; }
    return json({ ok: true, commande: { ...o, client: cl, etape: ETAPE[String(o.statut)] ?? 0 } }, 200, origin);
  } catch (error) {
    console.error("tenant-storefront-api", error instanceof Error ? error.message : "erreur");
    return fail("Erreur interne.", 500, origin);
  }
});
