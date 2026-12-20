// ShopTaVitrine — BOT de gestion des commandes (V188).
// Deux portes d'entrée, la même gestion :
//   • bot PARTAGÉ de la plateforme : adresse sans paramètre, clé dérivée de TELEGRAM_WEBHOOK_SECRET ;
//   • bot PROPRE d'un commerçant  : adresse « ?b=<boutique> », clé propre à CETTE boutique
//     (empreinte de « own:<boutique>:<secret> ») ; son token est relu chiffré en base, jamais reçu de Telegram.
// Commerçant : « /start CODE » pour lier (code du tableau de bord), puis le menu en bas de l'écran :
//   📋 Commandes · 🆕 Nouvelles · 📊 Aujourd'hui · 🔎 Chercher.
// Isolation : chaque action relit en base les boutiques que CE chat a le droit de gérer (formule Complète),
// et chaque commande est cherchée parmi ELLES seulement. Rien n'est cru venant d'un bouton.
// Clients : « /start » affiche le message d'accueil de la boutique et leur identifiant Telegram.
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_SHARED_TOKEN, TELEGRAM_WEBHOOK_SECRET,
//           ADMIN_ORIGIN, PLATFORM_ENCRYPTION_KEY (bots propres).
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Action, appliquerGarde, gardeActive, lireGarde, stockSupabase } from "./garde.ts";
import { activer, bouton as boutonVitrine, BOUTON_VITRINE, demarrerVerif, etapeVerif, lierSuivi, mesCommandesClient, relaisClient, reponseMarchand, START_SUIVI, START_VERIF, START_VITRINE, vitrine, type VCtx } from "./vitrine.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
// Contexte d'un échange : le bot qui répond, le chat, et (bot propre) la seule boutique autorisée.
type Ctx = { db: Any; token: string; chat: string; propre: string | null };

const ok = () => new Response("ok", { status: 200 });
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (v: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
const equal = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const esc = (v: unknown) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const court = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const eur = (v: unknown) => `${(Number(v) || 0).toFixed(2).replace(".", ",")} €`;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function tg(token: string, method: string, body: Any) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return await r.json();
  } catch { return { ok: false }; }
}
async function envoyer(token: string, chat: string, text: string, rows?: Any[]) {
  const corps = (r?: Any[]) => ({
    chat_id: chat, text: text.slice(0, 3900), parse_mode: "HTML", disable_web_page_preview: true,
    ...(r ? { reply_markup: { inline_keyboard: r } } : {}),
  });
  let j = await tg(token, "sendMessage", corps(rows));
  // Si cette version de Telegram refuse les couleurs, on renvoie les mêmes boutons sans couleur.
  if (!j.ok && rows) j = await tg(token, "sendMessage", corps(rows.map((l: Any[]) => l.map(({ style: _s, ...b }) => b))));
  // V210 : bouton non pris en charge (ex. « copier ») : le message part quand même, sans boutons.
  if (!j.ok && rows && !/chat not found|blocked|deactivated/i.test(String(j.description ?? ""))) j = await tg(token, "sendMessage", corps());
  return j;
}
const dire = (c: Ctx, text: string, rows?: Any[]) => envoyer(c.token, c.chat, text, rows);
// V211 : contexte de la vitrine ; « shared » pour le bot partagé, l'identifiant de la boutique pour un bot propre.
const vc = (c: Ctx): VCtx => ({ db: c.db, token: c.token, chat: c.chat, botKey: c.propre ?? "shared" });

const LIBELLE: Record<string, string> = {
  en_cours: "🆕 Nouvelle", confirmee: "✅ Confirmée", preparee: "📦 Préparée", expediee: "🚚 Expédiée",
  livree: "🎯 Livrée", annulee: "❌ Annulée", archivee: "🗄️ Archivée",
};
// Étape suivante autorisée (mêmes transitions que la fonction SQL).
const SUIVANT: Record<string, [string, string]> = {
  en_cours: ["c", "✅ Confirmer la commande"], confirmee: ["p", "📦 Commande prête"],
  preparee: ["e", "🚚 Partie en livraison"], expediee: ["l", "🎯 Commande livrée"],
};
const SUIVANT_MODE: Record<string, Record<string, string>> = {
  meetup: { preparee: "🤝 Au point de rendez-vous", expediee: "🎯 Commande remise" },
  envoi: { preparee: "📮 Colis expédié", expediee: "🎯 Colis livré" },
};
// Retour d'UNE étape, seulement entre ces statuts : aucun effet sur le stock ni le parrainage.
// Une commande livrée ou annulée ne revient pas en arrière.
const RETOUR: Record<string, string> = { confirmee: "en_cours", preparee: "confirmee", expediee: "preparee" };
const CODES_RETOUR: Record<string, string> = { n: "en_cours", c: "confirmee", p: "preparee" };
const CODES: Record<string, string> = { c: "confirmee", p: "preparee", e: "expediee", l: "livree", a: "annulee" };
// Filtres de liste : code court (bouton) → statuts.
const FILTRES: Record<string, { statuts: string[]; titre: string }> = {
  t: { statuts: ["en_cours", "confirmee", "preparee", "expediee"], titre: "📋 Toutes les commandes en cours" },
  n: { statuts: ["en_cours"], titre: "🆕 Nouvelles commandes" },
  c: { statuts: ["confirmee"], titre: "✅ Confirmées, à préparer" },
  p: { statuts: ["preparee"], titre: "📦 Prêtes à partir" },
  e: { statuts: ["expediee"], titre: "🚚 En route" },
};
const FILTRE_DE: Record<string, string> = { en_cours: "n", confirmee: "c", preparee: "p", expediee: "e" };
const PAR_PAGE = 8;
const CORRECTION_CLIENT: Record<string, string> = {
  en_cours: "⏳ Correction : votre commande est de nouveau en attente de confirmation.",
  confirmee: "✅ Correction : votre commande est confirmée, mais pas encore prête.",
  preparee: "📦 Correction : votre commande est prête, mais pas encore partie.",
};
const PARCOURS = ["en_cours", "confirmee", "preparee", "expediee", "livree"];
const PICTOS = ["🆕", "✅", "📦", "🚚", "🎯"];

// Messages au client : identiques à ceux du tableau de bord (tenant-business-api).
const ETAPES_CLIENT: Record<string, string> = {
  confirmee: "✅ Commande confirmée", preparee: "📦 Votre commande est prête, elle part bientôt en livraison.",
  expediee: "🚚 Votre commande est en route.", livree: "🎯 Commande livrée. Merci de votre confiance !", annulee: "❌ Commande annulée",
};
const ETAPES_MODE: Record<string, Record<string, string>> = {
  meetup: { preparee: "🛍️ Votre commande est prête : vous pouvez venir la chercher.", expediee: "🤝 La boutique vous attend au point de rendez-vous.", livree: "🎯 Commande remise. Merci et à bientôt !" },
  envoi: { preparee: "📦 Votre colis est prêt, il part bientôt.", expediee: "📦 Votre colis a été expédié.", livree: "🎯 Colis livré. Merci de votre confiance !" },
};
const VOCABULAIRE_METIER: Record<string, string> = { cafe: "cuisine", restaurant: "cuisine", fleuriste: "confection", artisanat: "confection", bijoux: "confection" };
const CONFIRMATION_METIER: Record<string, string> = {
  cuisine: "👨‍🍳 Commande acceptée : nous la préparons.", confection: "✂️ Commande acceptée : nous la confectionnons.",
};

async function reglages(db: Any, boutiqueId: string): Promise<Record<string, Any>> {
  const { data: reg } = await db.from("tenant_settings").select("donnees").eq("boutique_id", boutiqueId).maybeSingle();
  return isObj(reg?.donnees) ? reg!.donnees as Record<string, Any> : {};
}
// V188 : message au client = texte réglé par le commerçant (échappé), sinon le texte par défaut ; null = étape en silence.
async function messageClient(db: Any, commande: Any, statut: string): Promise<string | null> {
  const d = await reglages(db, commande.boutique_id);
  let defaut = (ETAPES_MODE[String(commande.client?.mode)] ?? {})[statut] ?? ETAPES_CLIENT[statut];
  if (statut === "confirmee") {
    let v = typeof d.vocabulaire === "string" ? d.vocabulaire : "auto";
    if (v !== "standard" && !CONFIRMATION_METIER[v]) v = VOCABULAIRE_METIER[isObj(d.infos) ? String(d.infos.secteur ?? "") : ""] ?? "standard";
    if (CONFIRMATION_METIER[v]) defaut = CONFIRMATION_METIER[v];
  }
  const bot = isObj(d.bot) ? d.bot : {};
  if (Array.isArray(bot.muets) && bot.muets.includes(statut)) return null;
  const perso = isObj(bot.messages) && typeof bot.messages[statut] === "string" ? court(bot.messages[statut], 300) : "";
  const vars: Record<string, string> = {
    client: String(commande.client?.nom ?? "").trim().split(/\s+/)[0] ?? "", ref: String(commande.ref ?? ""),
    boutique: String(commande.boutique ?? ""), total: eur(commande.totaux?.total),
  };
  const t = (perso ? esc(perso) : defaut ?? "").replace(/\{(client|ref|boutique|total)\}/g, (_m: string, k: string) => esc(vars[k]));
  return t || null;
}
// Signature du commerçant, tout à la fin (après la ligne « Commande … »).
async function signatureClient(db: Any, boutiqueId: string) {
  const d = await reglages(db, boutiqueId);
  const sig = isObj(d.bot) && typeof d.bot.signature === "string" ? court(d.bot.signature, 120) : "";
  return sig ? `\n\n${esc(sig)}` : "";
}

// Boutiques que CE chat a le droit de gérer. Toujours relu en base : rien n'est cru venant du bouton.
//   bot partagé : boutiques liées à ce chat en mode « partagé » ;
//   bot propre  : uniquement la boutique de ce bot, et seulement si ce chat est celui du commerçant.
async function mesBoutiques(c: Ctx): Promise<{ id: string; nom: string; slug: string }[]> {
  let q = c.db.from("platform_boutiques").select("id,nom,slug")
    .eq("telegram_chat_id", c.chat).eq("statut", "active").eq("central_runtime_status", "ready");
  q = c.propre ? q.eq("id", c.propre).eq("telegram_mode", "own") : q.eq("telegram_mode", "shared").eq("telegram_shared_allowed", true);
  const { data, error } = await q;
  if (error) throw error;
  // V187 : la gestion par le bot fait partie de la formule Complète.
  const gardees = [];
  for (const b of data ?? []) {
    const { data: offre } = await c.db.rpc("platform_offre_v187", { p_boutique_id: b.id });
    if (offre === "complete") gardees.push(b);
  }
  return gardees;
}

function lienGestion(slug?: string) {
  const site = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(site) || /\.github\.io$/i.test(site)) return null;
  return `${site}/gestion.html${slug && /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) ? "?boutique=" + slug : ""}`;
}

// 🏠 Tableau de bord : où en sont les commandes, et la journée.
async function tableau(c: Ctx) {
  const boutiques = await mesBoutiques(c);
  if (!boutiques.length) return await dire(c, "Aucune boutique ouverte n'est liée à ce compte Telegram.");
  const ids = boutiques.map((b) => b.id);
  const { data: actives, error } = await c.db.from("tenant_orders").select("statut")
    .in("boutique_id", ids).in("statut", FILTRES.t.statuts).limit(500);
  if (error) throw error;
  const n = (st: string) => (actives ?? []).filter((o: Any) => o.statut === st).length;
  const titre = boutiques.length === 1 ? esc(boutiques[0].nom) : `${boutiques.length} boutiques`;
  const texte = [
    `🏠 <b>${titre}</b> — vos commandes`,
    "",
    `🆕 Nouvelles : <b>${n("en_cours")}</b>`,
    `✅ À préparer : <b>${n("confirmee")}</b>`,
    `📦 Prêtes : <b>${n("preparee")}</b>`,
    `🚚 En route : <b>${n("expediee")}</b>`,
    "",
    (actives ?? []).length ? "Touchez une catégorie 👇" : "👍 Rien en attente pour le moment.",
  ].join("\n");
  const g = lienGestion(boutiques.length === 1 ? boutiques[0].slug : undefined);
  return await dire(c, texte, [
    [{ text: `🆕 Nouvelles (${n("en_cours")})`, callback_data: "f:n:0", style: n("en_cours") ? "success" : undefined },
      { text: `✅ À préparer (${n("confirmee")})`, callback_data: "f:c:0" }],
    [{ text: `📦 Prêtes (${n("preparee")})`, callback_data: "f:p:0" }, { text: `🚚 En route (${n("expediee")})`, callback_data: "f:e:0" }],
    [{ text: "📋 Tout voir", callback_data: "f:t:0" }, { text: "📊 Aujourd'hui", callback_data: "j" }],
    [{ text: "🔎 Chercher", callback_data: "r" }, { text: "🔄 Actualiser", callback_data: "h" }],
    // V209 : mini app Telegram en conversation privée, lien classique dans un groupe.
    ...(g ? [[/^\d{4,20}$/.test(c.chat) ? { text: "🖥️ Ouvrir mon tableau de bord", web_app: { url: g } } : { text: "🖥️ Ouvrir mon tableau de bord", url: g }]] : []),
  ].map((l) => l.map((b: Any) => (b.style === undefined ? (({ style: _s, ...x }) => x)(b) : b))));
}

// 📋 Liste filtrée, 8 par page, de la plus ancienne étape à la plus avancée.
async function liste(c: Ctx, code = "t", page = 0) {
  const f = FILTRES[code] ?? FILTRES.t;
  const boutiques = await mesBoutiques(c);
  if (!boutiques.length) return await dire(c, "Aucune boutique ouverte n'est liée à ce compte Telegram.");
  const { data, error, count } = await c.db.from("tenant_orders").select("id,boutique_id,ref,statut,client,totaux,cree_le", { count: "exact" })
    .in("boutique_id", boutiques.map((b) => b.id)).in("statut", f.statuts)
    .order("cree_le", { ascending: true }).range(page * PAR_PAGE, page * PAR_PAGE + PAR_PAGE - 1);
  if (error) throw error;
  const retour = [{ text: "🏠 Tableau de bord", callback_data: "h" }];
  if (!data?.length) return await dire(c, `${f.titre}\n\n👍 Aucune commande ici.`, [retour]);
  const total = count ?? data.length, pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const rows: Any[] = data.map((o: Any) => [{
    text: `${(LIBELLE[o.statut] ?? "").split(" ")[0]} ${o.ref} · ${eur(o.totaux?.total)} · ${court(String(o.client?.nom ?? "").split(" ")[0], 14) || "client"}`,
    callback_data: `o:${o.id}`,
  }]);
  const nav = [
    ...(page > 0 ? [{ text: "◀️ Précédentes", callback_data: `f:${code}:${page - 1}` }] : []),
    ...(page + 1 < pages ? [{ text: "Suivantes ▶️", callback_data: `f:${code}:${page + 1}` }] : []),
  ];
  if (nav.length) rows.push(nav);
  rows.push(retour);
  return await dire(c, `<b>${f.titre}</b> — ${total} commande${total > 1 ? "s" : ""}${pages > 1 ? ` · page ${page + 1}/${pages}` : ""}\n\nTouchez une commande pour la traiter.`, rows);
}

// 📊 La journée (heure de Paris).
async function journee(c: Ctx) {
  const boutiques = await mesBoutiques(c);
  if (!boutiques.length) return await dire(c, "Aucune boutique ouverte n'est liée à ce compte Telegram.");
  const paris = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
  const ecart = paris.getTime() - Date.now();
  const minuit = new Date(paris.getFullYear(), paris.getMonth(), paris.getDate()).getTime() - ecart;
  const { data, error } = await c.db.from("tenant_orders").select("statut,totaux")
    .in("boutique_id", boutiques.map((b) => b.id)).gte("cree_le", new Date(minuit).toISOString()).limit(1000);
  if (error) throw error;
  const toutes = data ?? [];
  const valides = toutes.filter((o: Any) => !["annulee"].includes(o.statut));
  const ca = valides.reduce((s: number, o: Any) => s + (Number(o.totaux?.total) || 0), 0);
  const panier = valides.length ? ca / valides.length : 0;
  const texte = [
    `📊 <b>Aujourd'hui</b> — ${paris.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}`,
    "",
    `🧾 Commandes reçues : <b>${toutes.length}</b>`,
    `💶 Chiffre d'affaires : <b>${eur(ca)}</b>`,
    `🛒 Panier moyen : <b>${eur(panier)}</b>`,
    `🎯 Livrées : <b>${toutes.filter((o: Any) => o.statut === "livree").length}</b>`,
    `❌ Annulées : <b>${toutes.filter((o: Any) => o.statut === "annulee").length}</b>`,
  ].join("\n");
  return await dire(c, texte, [[{ text: "🏠 Tableau de bord", callback_data: "h" }]]);
}

// 🔎 Recherche par référence (exacte), parmi SES boutiques uniquement.
async function chercher(c: Ctx, ref: string) {
  const boutiques = await mesBoutiques(c);
  if (!boutiques.length) return await dire(c, "Aucune boutique ouverte n'est liée à ce compte Telegram.");
  const { data, error } = await c.db.from("tenant_orders").select("id")
    .in("boutique_id", boutiques.map((b) => b.id)).eq("ref", ref.toUpperCase()).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return await dire(c, `🔎 Aucune commande <code>${esc(ref.toUpperCase())}</code> dans votre boutique.`, [[{ text: "🏠 Tableau de bord", callback_data: "h" }]]);
  return await fiche(c, data.id);
}

// Menu fixe sous la zone de saisie, pour ce seul commerçant (pas pour les clients).
const MENU = { commandes: "📋 Commandes", nouvelles: "🆕 Nouvelles", jour: "📊 Aujourd'hui", chercher: "🔎 Chercher" };
const ANCIEN_BOUTON = "📋 Mes commandes";
async function installerMenu(c: Ctx, texte: string) {
  await tg(c.token, "setMyCommands", {
    commands: [{ command: "commandes", description: "Mes commandes" }, { command: "aujourdhui", description: "La journée" },
      { command: "ref", description: "Chercher une commande (ex. /ref AB12CD)" }],
    scope: { type: "chat", chat_id: c.chat },
  });
  const clavier = (style?: string) => ({
    chat_id: c.chat, text: texte, parse_mode: "HTML",
    reply_markup: {
      keyboard: [[{ text: MENU.commandes, ...(style ? { style } : {}) }, { text: MENU.nouvelles }], [{ text: MENU.jour }, { text: MENU.chercher }]],
      resize_keyboard: true, is_persistent: true,
    },
  });
  const j = await tg(c.token, "sendMessage", clavier("primary"));
  if (!j.ok) await tg(c.token, "sendMessage", clavier());
}

async function trouver(c: Ctx, id: string) {
  const boutiques = await mesBoutiques(c);
  if (!boutiques.length) return null;
  const { data, error } = await c.db.from("tenant_orders").select("id,boutique_id,ref,statut,client,lignes,totaux")
    .eq("id", id).in("boutique_id", boutiques.map((b) => b.id)).maybeSingle();
  if (error) throw error;
  const b = data ? boutiques.find((x) => x.id === data.boutique_id)! : null;
  return data && b ? { ...data, boutique: b.nom, slug: b.slug } : null;
}

// V184 : lien de la page de suivi de la boutique, référence déjà remplie.
function lienSuivi(slug: unknown, ref: unknown) {
  const site = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
  const s = String(slug ?? "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(site) || /\.github\.io$/i.test(site) || !/^[a-z0-9][a-z0-9-]{1,48}$/.test(s) || !ref) return null;
  return `${site}/index.html?boutique=${s}&ref=${encodeURIComponent(String(ref))}#suivi`;
}

// Lien WhatsApp avec message prérempli : le commerçant touche « Envoyer » lui-même.
function lienWhatsApp(tel: unknown, texte: string) {
  let n = String(tel ?? "").replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2);
  else if (n.length === 10 && n.startsWith("0")) n = "33" + n.slice(1);
  return n.length >= 11 ? `https://wa.me/${n}?text=${encodeURIComponent(texte)}` : null;
}
// Itinéraire vers l'adresse de livraison (carte du téléphone).
function lienCarte(c: Record<string, unknown>) {
  const a = [c.adresse, c.code_postal, c.ville].filter(Boolean).join(" ").trim();
  return a.length >= 6 ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(a.slice(0, 200))}` : null;
}

async function fiche(c: Ctx, id: string, info = "", whatsapp: string | null = null) {
  const o = await trouver(c, id);
  if (!o) return await dire(c, "Commande introuvable.", [[{ text: "🏠 Tableau de bord", callback_data: "h" }]]);
  const cl = isObj(o.client) ? o.client as Record<string, unknown> : {};
  const articles = (Array.isArray(o.lignes) ? o.lignes : []).map((l: Any) =>
    `• ${Number(l.qte) || 0} × ${esc(court(l.nom, 120))}${l.option_nom ? ` (${esc(court(l.option_nom, 80))})` : ""}`).join("\n");
  const suivi = PARCOURS.includes(o.statut) ? PICTOS.map((p, i) => (i <= PARCOURS.indexOf(o.statut) ? p : "▫️")).join(" ") : "";
  const bloc = (...lignes: unknown[]) => lignes.filter(Boolean).join("\n");
  const modeTxt = cl.mode === "meetup" ? "🤝 Retrait / rendez-vous" : cl.mode === "envoi" ? "📮 Envoi par colis" : cl.mode ? "🛵 Livraison" : "";
  const texte = [
    bloc(`🧾 <b>Commande ${esc(o.ref)}</b> — ${esc(o.boutique)}`, `Statut : <b>${LIBELLE[o.statut] ?? esc(o.statut)}</b>`, suivi),
    bloc("<b>Client</b>", `👤 ${esc(court(cl.nom, 80))}`, `📞 ${esc(court(cl.tel, 30))}`, modeTxt,
      cl.adresse ? `📍 ${esc([cl.adresse, cl.code_postal, cl.ville].filter(Boolean).join(" "))}` : "",
      cl.creneau ? `🕒 ${esc(court(cl.creneau, 60))}` : "",
      cl.note ? `📝 ${esc(court(cl.note, 400))}` : ""),
    bloc("<b>Articles</b>", articles, `💶 <b>Total : ${eur((o.totaux as Any)?.total)}</b>`),
    cl.verification === "a_faire" ? "🪪 Identité à vérifier dans le tableau de bord avant confirmation." : "",
    info,
  ].filter(Boolean).join("\n\n");
  const rows: Any[] = [];
  if (whatsapp) rows.push([{ text: "💬 Prévenir sur WhatsApp", url: whatsapp }]);
  if (SUIVANT[o.statut]) {
    const [code, libelle] = SUIVANT[o.statut];
    rows.push([{ text: `⏩ ${SUIVANT_MODE[String(cl.mode)]?.[o.statut] ?? libelle}`, callback_data: `s:${o.id}:${code}`, style: "success" }]);
  }
  const avant = RETOUR[o.statut];
  if (avant) {
    const code = Object.keys(CODES_RETOUR).find((k) => CODES_RETOUR[k] === avant);
    rows.push([{ text: `↩️ Revenir à : ${LIBELLE[avant]}`, callback_data: `b:${o.id}:${code}`, style: "danger" }]);
  }
  const carte = cl.mode && cl.mode !== "meetup" && cl.mode !== "envoi" ? lienCarte(cl) : null;
  const pratique = [
    ...(carte ? [{ text: "🗺️ Itinéraire", url: carte }] : []),
    ...(SUIVANT[o.statut] ? [{ text: "❌ Annuler", callback_data: `x:${o.id}` }] : []),
  ];
  if (pratique.length) rows.push(pratique);
  rows.push([
    { text: "⬅️ Retour à la liste", callback_data: `f:${FILTRE_DE[o.statut] ?? "t"}:0` },
    { text: "🏠 Accueil", callback_data: "h" },
  ]);
  return await dire(c, texte, rows);
}

async function changer(c: Ctx, id: string, statut: string) {
  const avant = await trouver(c, id);
  if (!avant) return await dire(c, "Commande introuvable.");
  if (avant.statut === statut) return await fiche(c, id); // double appui : rien à refaire
  if (avant.client?.verification === "a_faire" && statut !== "annulee") {
    return await dire(c, "🪪 Nouveau client : vérifiez d'abord son identité dans le tableau de bord.");
  }
  const { data: r, error } = await c.db.rpc("tenant_business_order_set_status_atomic_v99", {
    p_boutique_id: avant.boutique_id, p_order_id: id, p_new_status: statut,
  });
  if (error) {
    if (String(error.message).includes("payment_required")) {
      return await dire(c, "💶 Paiement non reçu : validez-le d'abord dans le tableau de bord.");
    }
    throw error;
  }
  if (!r?.item) {
    await dire(c, "Ce changement n'est plus possible. Voici l'état actuel.");
    return await fiche(c, id);
  }
  return await prevenir(c, avant, statut, await messageClient(c.db, avant, statut));
}

async function reculer(c: Ctx, id: string, statut: string) {
  const avant = await trouver(c, id);
  if (!avant) return await dire(c, "Commande introuvable.");
  if (avant.statut === statut) return await fiche(c, id); // double appui
  if (RETOUR[avant.statut] !== statut) {
    return await fiche(c, id, "Ce retour n'est plus possible. Voici l'état actuel.");
  }
  // La condition sur l'ancien statut empêche d'écraser un changement fait au même moment ailleurs.
  const { data, error } = await c.db.from("tenant_orders").update({ statut, maj_le: new Date().toISOString() })
    .eq("boutique_id", avant.boutique_id).eq("id", id).eq("statut", avant.statut).select("id").maybeSingle();
  if (error) throw error;
  if (!data) return await fiche(c, id, "La commande a changé entre-temps. Voici l'état actuel.");
  return await prevenir(c, avant, statut, CORRECTION_CLIENT[statut]);
}

// Prévient le client et dit au commerçant si le message est réellement parti.
async function prevenir(c: Ctx, commande: Any, statut: string, titre: string | null) {
  if (titre === null) return await fiche(c, commande.id, "🔕 Étape enregistrée. Client non prévenu (étape réglée en silence dans vos réglages).");
  const cl = commande.client ?? {};
  const brut = titre.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const texte = `${brut}\nCommande ${commande.ref}`;
  let parti = false;
  if (cl.contact_canal === "telegram" && /^[1-9][0-9]{4,19}$/.test(String(cl.contact_valeur ?? ""))) {
    // Une notification refusée ne doit pas faire échouer le changement déjà enregistré.
    // V184 : bouton « Suivre ma commande » sous le message du client (sauf commande livrée ou annulée).
    const suivi = ["livree", "annulee"].includes(statut) ? null : lienSuivi(commande.slug, commande.ref);
    // V211 : sur le bot partagé, le nom de la boutique en tête (un client peut suivre plusieurs boutiques).
    const complet = `${c.propre ? "" : `🏪 <b>${esc(commande.boutique)}</b>\n`}${titre}\nCommande <code>${esc(commande.ref)}</code>${await signatureClient(c.db, commande.boutique_id)}`;
    const r = await envoyer(c.token, String(cl.contact_valeur), complet, suivi ? [[{ text: "📦 Suivre ma commande", url: suivi }]] : undefined);
    // Si le bouton est refusé, le message part quand même, sans bouton.
    parti = !!r.ok || (!!suivi && !!(await envoyer(c.token, String(cl.contact_valeur), complet)).ok);
    // V211 : si le client répond, son message ira à cette boutique.
    if (parti) await activer(c.db, c.propre ?? "shared", String(cl.contact_valeur), commande.boutique_id);
  }
  const whatsapp = !parti && cl.contact_canal === "whatsapp" ? lienWhatsApp(cl.tel, texte) : null;
  const info = parti ? "📨 Client prévenu sur Telegram."
    : whatsapp ? "⚠️ Client pas encore prévenu : touchez le bouton WhatsApp puis Envoyer."
    : "⚠️ Client non prévenu automatiquement : contactez-le au numéro ci-dessus.";
  return await fiche(c, commande.id, info, whatsapp);
}

// V211 : le commerçant valide ou refuse l'identité depuis le bot (mêmes règles que le tableau de bord).
async function decisionVerif(c: Ctx, id: string, verifie: boolean, messageId: number) {
  const o = await trouver(c, id);
  if (!o) return await dire(c, "Commande introuvable.");
  const { data: r, error } = await c.db.rpc("tenant_order_verify_client_v172", { p_boutique_id: o.boutique_id, p_order_id: id, p_verifie: verifie });
  if (error) throw error;
  if (!isObj(r) || r.ok !== true) return await fiche(c, id, "Cette commande n'attend plus de vérification.");
  if (!verifie) {
    // Refus : la commande est annulée par la transition habituelle (mêmes verrous que « Annuler »).
    const { error: ae } = await c.db.rpc("tenant_business_order_set_status_atomic_v99", { p_boutique_id: o.boutique_id, p_order_id: id, p_new_status: "annulee" });
    if (ae && !["22023", "P0001"].includes(String(ae.code))) throw ae;
  }
  // Le client est prévenu là où il a fait sa vérification (et sur son Telegram de commande s'il est différent).
  const cibles = new Set<string>();
  const cl = isObj(o.client) ? o.client : {};
  if (cl.contact_canal === "telegram" && /^[1-9][0-9]{4,19}$/.test(String(cl.contact_valeur ?? ""))) cibles.add(String(cl.contact_valeur));
  if (messageId) {
    const { data: rel } = await c.db.from("platform_bot_relais").select("client_chat").eq("bot_key", c.propre ?? "shared")
      .eq("marchand_chat", c.chat).eq("marchand_message_id", messageId).limit(1).maybeSingle();
    if (rel?.client_chat) cibles.add(String(rel.client_chat));
  }
  const tete = c.propre ? "" : `🏪 <b>${esc(o.boutique)}</b>\n`;
  const t = verifie ? "🪪 Identité vérifiée, merci ! Votre commande va être confirmée." : "❌ Vérification d'identité refusée : la commande est annulée. Contactez la boutique pour en savoir plus.";
  for (const ch of cibles) await envoyer(c.token, ch, `${tete}${t}\nCommande <code>${esc(o.ref)}</code>`);
  return await fiche(c, id, verifie ? `🪪 Identité vérifiée${cibles.size ? " · client prévenu" : ""}. Vous pouvez confirmer la commande.` : `❌ Identité refusée : commande annulée${cibles.size ? " · client prévenu" : ""}.`);
}

// Bot propre : token relu chiffré en base (jamais transmis par Telegram ni par le navigateur).
async function tokenPropre(db: Any, boutiqueId: string): Promise<string> {
  const { data: b } = await db.from("platform_boutiques").select("telegram_mode,telegram_token_cipher,telegram_token_iv,statut")
    .eq("id", boutiqueId).maybeSingle();
  if (!b || b.statut !== "active" || b.telegram_mode !== "own" || !b.telegram_token_cipher || !b.telegram_token_iv) return "";
  try {
    const raw = Uint8Array.from(atob(Deno.env.get("PLATFORM_ENCRYPTION_KEY") ?? ""), (ch) => ch.charCodeAt(0));
    if (raw.length !== 32) return "";
    const cle = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const d = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d(b.telegram_token_iv) }, cle, d(b.telegram_token_cipher)));
  } catch { return ""; }
}

// Accueil d'un client (ou d'un inconnu) : message de la boutique + son identifiant Telegram, utile au formulaire.
// V210 : venu du bouton « Trouver mon ID » (/start id_<boutique>) : identifiant en grand, bouton « Copier » et retour à la commande.
async function accueilClient(c: Ctx, msg: Any) {
  const depuis = /^\/start(?:@\w+)?\s+id(?:_([a-z0-9][a-z0-9-]{1,48}))?$/.exec(String(msg?.text ?? "").trim());
  if (depuis) {
    const id = String(msg?.from?.id ?? c.chat);
    let nom = "", slug = depuis[1] ?? "";
    if (slug) {
      const { data: b } = await c.db.from("platform_boutiques").select("id,nom,slug").eq("slug", slug).eq("statut", "active").maybeSingle();
      if (b && (!c.propre || b.id === c.propre)) nom = court(b.nom, 60); else slug = "";
    }
    const site = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
    const retour = slug && /^https:\/\/[a-z0-9.-]+$/i.test(site) && !/\.github\.io$/i.test(site) ? `${site}/index.html?boutique=${slug}#/commander` : "";
    const lignes = [
      `🪪 Votre identifiant Telegram : <code>${esc(id)}</code>`,
      "",
      "1. Touchez « 📋 Copier mon identifiant » (ou appuyez sur le numéro).",
      `2. Revenez sur ${nom ? `<b>${esc(nom)}</b>` : "la boutique"} et collez-le dans le formulaire.`,
      "",
      "🔔 C'est ici que vous recevrez les étapes de votre commande.",
    ];
    const rows: Any[] = [[{ text: "📋 Copier mon identifiant", copy_text: { text: id } }]];
    if (retour) rows.push([{ text: "⬅️ Revenir à ma commande", url: retour }]);
    return await dire(c, lignes.join("\n"), rows);
  }
  let accueil = "";
  let nom = "";
  if (c.propre) {
    const d = await reglages(c.db, c.propre);
    accueil = isObj(d.bot) && typeof d.bot.accueil === "string" ? court(d.bot.accueil, 400) : "";
    nom = typeof d.nom === "string" ? court(d.nom, 60) : "";
  }
  const id = String(msg?.from?.id ?? c.chat);
  const lignes = [
    accueil ? esc(accueil) : `Bonjour 👋 ${nom ? `Bienvenue chez <b>${esc(nom)}</b> !` : "Bienvenue !"}`,
    "",
    "🔔 Si vous avez choisi Telegram à la commande, les étapes de votre commande arriveront ici.",
    `🪪 Votre identifiant Telegram : <code>${esc(id)}</code>`,
  ];
  if (!c.propre) lignes.push("", "Commerçant ? Pour lier votre boutique, envoyez le code de votre tableau de bord : /start VOTRE_CODE");
  return await dire(c, lignes.join("\n"));
}

// V246 : garde d'entrée du bot PROPRE d'une boutique (captcha, puis canal à rejoindre), réglée dans la gestion.
// true = la garde a répondu (ou vient d'accueillir le client) : l'appelant s'arrête là. false = on continue normalement.
async function gardeBot(c: Ctx, userId: string, action: Action): Promise<boolean> {
  if (!c.propre || !/^[0-9]{1,20}$/.test(userId)) return false;
  const { data: b } = await c.db.from("platform_boutiques").select("telegram_garde,telegram_mode").eq("id", c.propre).maybeSingle();
  if (!b || b.telegram_mode !== "own") return false;
  const g = lireGarde(b.telegram_garde);
  if (!gardeActive(g)) return false;
  if ((await mesBoutiques(c)).length) return false; // le commerçant n'est jamais soumis à sa propre garde
  const r = await appliquerGarde({
    tg: (m, corps) => tg(c.token, m, corps), chat: c.chat, userId, ...stockSupabase(c.db, c.propre, userId),
    maintenant: () => Date.now(), hasard: (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n,
  }, g, action);
  if (r.bloque) return true;
  if (r.valide) { await vitrine(vc(c), { id: c.propre }, userId); return true; }
  return false;
}


Deno.serve(async (req) => {
  if (req.method !== "POST") return ok();
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
  if (secret.length < 16) return new Response("non configuré", { status: 503 });
  const recu = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  const propre = new URL(req.url).searchParams.get("b") ?? "";
  const base = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let token = "";
  let empreinte = "";
  if (propre) {
    // Bot propre : la clé est propre à CETTE boutique, un autre bot ne peut pas se faire passer pour lui.
    if (!UUID.test(propre)) return new Response("refusé", { status: 401 });
    if (!equal(recu, await sha256("own:" + propre + ":" + secret))) return new Response("refusé", { status: 401 });
    token = await tokenPropre(base(), propre);
    if (!token) return ok(); // bot débranché ou boutique fermée : on ignore poliment
  } else {
    token = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "";
    if (!token) return new Response("non configuré", { status: 503 });
    // Telegram n'accepte que [A-Za-z0-9_-] : on lui transmet une empreinte de la clé ; l'ancienne forme reste acceptée.
    empreinte = await sha256("webhook:" + secret);
    if (!equal(recu, empreinte) && !equal(recu, secret)) return new Response("refusé", { status: 401 });
  }
  try {
    const update = await req.json();

    const cq = update?.callback_query;
    if (cq) {
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      const chat = String(cq.message?.chat?.id ?? "");
      // Gestion uniquement en conversation privée : dans un groupe, n'importe quel membre pourrait appuyer.
      if (cq.message?.chat?.type !== "private" || String(cq.from?.id) !== chat) return ok();
      const c: Ctx = { db: base(), token, chat, propre: propre || null };
      const data = String(cq.data ?? "");
      // V246 : réponses de la garde d'entrée (captcha, « J'ai rejoint »), puis garde sur les anciens boutons de la vitrine.
      if (/^g:(c:\d{1,3}|j)$/.test(data)) { await gardeBot(c, String(cq.from?.id ?? ""), { type: "bouton", data }); return ok(); }
      if (propre && BOUTON_VITRINE.test(data) && await gardeBot(c, String(cq.from?.id ?? ""), { type: "entree" })) return ok();
      // V211 : boutons de la vitrine d'une boutique (clients).
      if (BOUTON_VITRINE.test(data)) { await boutonVitrine(vc(c), data, String(cq.from?.id ?? "")); return ok(); }
      // V211 : décision du commerçant sur une vérification d'identité reçue dans le bot.
      const kv = /^kv:([0-9a-f-]{36}):([01])$/.exec(data);
      if (kv) { await decisionVerif(c, kv[1], kv[2] === "1", Number(cq.message?.message_id ?? 0)); return ok(); }
      const m = /^([osxb]):([0-9a-f-]{36})(?::([cpelan]))?$/i.exec(data);
      const f = /^f:([tncpe]):(\d{1,3})$/.exec(data);
      if (data === "l" || data === "h") await tableau(c);
      else if (data === "j") await journee(c);
      else if (data === "r") await dire(c, "🔎 Envoyez la référence de la commande (ex. <code>AB12CD</code>).");
      else if (f) await liste(c, f[1], Number(f[2]));
      else if (m?.[1] === "o") await fiche(c, m[2]);
      else if (m?.[1] === "x") {
        await dire(c, "Confirmer l'annulation ? Elle est définitive.", [
          [{ text: "❌ Oui, annuler", callback_data: `s:${m[2]}:a`, style: "danger" }],
          [{ text: "⬅️ Non, revenir", callback_data: `o:${m[2]}` }],
        ]);
      } else if (m?.[1] === "s" && CODES[m[3] ?? ""]) await changer(c, m[2], CODES[m[3]!]);
      else if (m?.[1] === "b" && CODES_RETOUR[m[3] ?? ""]) await reculer(c, m[2], CODES_RETOUR[m[3]!]);
      return ok();
    }

    const msg = update?.message;
    const chat = String(msg?.chat?.id ?? "");
    const texte = String(msg?.text ?? "").trim();
    if (!/^-?[0-9]{4,20}$/.test(chat)) return ok();
    const c: Ctx = { db: base(), token, chat, propre: propre || null };
    const prive = msg.chat?.type === "private";
    const lien = /^\/start(?:@\w+)?\s+([A-Fa-f0-9]{10})$/.exec(texte);

    if (lien) {
      const hash = await sha256(lien[1].toUpperCase());
      // Consommation atomique : un code ne sert qu'une fois, et seulement avant son expiration.
      // Bot propre : le code doit appartenir à SA boutique.
      let q = c.db.from("platform_telegram_links").update({ used_at: new Date().toISOString() })
        .eq("code_hash", hash).is("used_at", null).gt("expires_at", new Date().toISOString());
      if (propre) q = q.eq("boutique_id", propre);
      const { data: l } = await q.select("boutique_id").maybeSingle();
      if (!l) { await dire(c, "Ce code est invalide ou expiré. Générez-en un nouveau dans votre tableau de bord."); return ok(); }
      const maj = c.db.from("platform_boutiques").update(propre ? { telegram_chat_id: chat, telegram_active: true } : { telegram_chat_id: chat, telegram_mode: "shared" })
        .eq("id", l.boutique_id);
      const { data: b } = await (propre ? maj.eq("telegram_mode", "own") : maj.eq("telegram_shared_allowed", true)).select("nom").maybeSingle();
      const liee = b ? `✅ Boutique « ${esc(b.nom)} » liée. Vous recevrez ici les nouvelles commandes.` : "";
      if (b && prive) await installerMenu(c, `${liee}\nVotre menu est en bas de l'écran 👇`);
      else await dire(c, liee || "Liaison impossible pour cette boutique.");
      if (b && prive) await tableau(c);
      return ok();
    }

    // V263 : le bouton « J'ai rejoint » revient via /start retour_canal.
    // Traiter ce deep-link comme l'appui de confirmation pour relancer le contrôle d'adhésion
    // et ouvrir directement la vitrine si le client est bien membre.
    const retourCanal = /^\/start(?:@\w+)?\s+retour_canal$/i.test(texte);
    if (prive && propre && retourCanal) {
      const gere = await gardeBot(c, String(msg.from?.id ?? chat), { type: "bouton", data: "g:j" });
      if (!gere) await vitrine(vc(c), { id: propre }, String(msg.from?.id ?? chat));
      return ok();
    }

    // V246 : garde d’entrée du bot propre : avant toute vitrine, tout suivi ou toute vérification.
    if (prive && propre && await gardeBot(c, String(msg.from?.id ?? chat), { type: "entree" })) return ok();
    // V211 : le commerçant répond en citant un message de client relayé.
    if (prive && msg.reply_to_message && await reponseMarchand(vc(c), msg)) return ok();
    // V213 : « Activer le suivi Telegram » après une commande : relie la commande à ce compte, sans identifiant à recopier.
    const lienSuivi213 = START_SUIVI.exec(texte);
    if (prive && lienSuivi213) { await lierSuivi(vc(c), lienSuivi213[1], lienSuivi213[2], String(msg.from?.id ?? chat)); return ok(); }
    // V211 : vérification d'identité guidée (lien « Vérifier dans le bot » de la page de commande).
    const lienVerif = START_VERIF.exec(texte);
    if (prive && lienVerif) { await demarrerVerif(vc(c), lienVerif[1], lienVerif[2], String(msg.from?.id ?? chat)); return ok(); }
    // V211 : lien de la boutique (t.me/<bot>?start=b_<boutique>) : sa vitrine (accueil, image, menu).
    const lienVitrine = START_VITRINE.exec(texte);
    if (prive && lienVitrine) { await vitrine(vc(c), { slug: lienVitrine[1] }, String(msg.from?.id ?? chat)); return ok(); }
    // V210 : « Trouver mon ID » depuis une boutique : on donne l'identifiant, même à un commerçant qui teste comme client.
    if (prive && /^\/start(?:@\w+)?\s+id(?:_[a-z0-9][a-z0-9-]{1,48})?$/.test(texte)) { await accueilClient(c, msg); return ok(); }
    const estCommande = (t: string) => new RegExp(`^/${t}(@\\w+)?$`).test(texte);
    const demande = texte === MENU.commandes || texte === ANCIEN_BOUTON || estCommande("commandes") ? "tableau"
      : texte === MENU.nouvelles ? "nouvelles"
      : texte === MENU.jour || estCommande("aujourdhui") ? "jour"
      : texte === MENU.chercher ? "chercher"
      : /^\/ref(@\w+)?\s+[A-Za-z0-9-]{4,20}$/.test(texte) ? "ref"
      : /^[A-Za-z0-9]{6,12}$/.test(texte) && /\d/.test(texte) ? "ref-seule"
      : texte.startsWith("/start") ? "start" : "";
    // V211 : message libre d'un client : transmis à la boutique qu'il a ouverte dans ce bot.
    if (prive && !texte.startsWith("/") && (demande === "" || demande === "ref-seule") && !(await mesBoutiques(c)).length) {
      if (await etapeVerif(vc(c), msg)) return ok();
      if (await relaisClient(vc(c), msg)) return ok();
    }
    if (!demande) return ok();
    if (!prive) {
      if (demande !== "ref-seule") await dire(c, "La gestion des commandes se fait en conversation privée avec le bot.");
      return ok();
    }
    const commercant = (await mesBoutiques(c)).length > 0;
    if (!commercant) {
      // Client ou inconnu : jamais de commande, seulement l'accueil et son identifiant.
      // V211 : sur le bot propre d'une boutique, l'accueil est la vitrine de cette boutique.
      // V213 : « /commandes » d'un client : ses commandes suivies sur ce Telegram.
      // Bot propre sans commande suivie : on garde la vitrine (avec son bouton « Mes commandes »).
      if (demande === "tableau" && estCommande("commandes") && await mesCommandesClient(vc(c), String(msg.from?.id ?? chat), !!propre)) { /* fait */ }
      else if (propre && (demande === "start" || demande === "tableau")) await vitrine(vc(c), { id: propre }, String(msg.from?.id ?? chat));
      else if (demande === "start" || demande === "tableau") await accueilClient(c, msg);
      return ok();
    }
    // V209 : si le bot partagé est aussi le bot de présentation ShopTavitrine, ses messages arrivent par shopvitrine-bot,
    // qui transmet ici ceux des commerçants : ne pas reprendre le webhook (la présentation cesserait de répondre).
    const memeBot = (Deno.env.get("SHOPVITRINE_BOT_TOKEN") ?? "") === token;
    if (!propre && !memeBot && demande === "tableau" && texte !== MENU.commandes) {
      // Demande à Telegram d'envoyer aussi les appuis sur les boutons (sans effet si déjà réglé).
      const w = await tg(token, "setWebhook", {
        url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-link`,
        secret_token: empreinte, allowed_updates: ["message", "callback_query"],
      });
      if (!w.ok) console.error("setWebhook", w.description);
    }
    if (demande === "start" || texte === ANCIEN_BOUTON || (demande === "tableau" && texte !== MENU.commandes)) {
      await installerMenu(c, "Bonjour 👋 Votre menu est en bas de l'écran 👇");
    }
    if (demande === "tableau" || demande === "start") await tableau(c);
    else if (demande === "nouvelles") await liste(c, "n", 0);
    else if (demande === "jour") await journee(c);
    else if (demande === "chercher") await dire(c, "🔎 Envoyez la référence de la commande (ex. <code>AB12CD</code>).");
    else if (demande === "ref") await chercher(c, texte.split(/\s+/)[1]);
    else if (demande === "ref-seule") await chercher(c, texte);
  } catch (e) { console.error("telegram-link", e instanceof Error ? e.message : "erreur"); }
  return ok();
});
