// ShopTaVitrine V211 — « vitrine » d'une boutique dans un bot Telegram (bot partagé ou bot propre).
//   • Lien de la boutique : t.me/<bot>?start=b_<boutique> → accueil, image et menu réglés par le commerçant.
//   • Le bot retient la boutique ACTIVE de chaque client (platform_bot_sessions) : ses messages libres partent
//     chez cette boutique seulement, jamais chez une autre. « 🔁 Mes boutiques » permet de changer.
//   • Relais : le commerçant reçoit le message du client et répond en citant ce message ; la réponse repart
//     au bon client (platform_bot_relais), et la boutique redevient active pour ce client.
// Isolation : la boutique est toujours relue en base (active, formule Complète, branchée sur CE bot).
// Aucun texte du commerçant ou du client n'est injecté en HTML : tout est échappé.

// deno-lint-ignore no-explicit-any
type Any = any;
export type VCtx = { db: Any; token: string; chat: string; botKey: string };

export const START_VITRINE = /^\/start(?:@\w+)?\s+b_([a-z0-9][a-z0-9-]{1,48})$/;
export const BOUTON_VITRINE = /^(?:v[tp]:[0-9a-f-]{36}(?::\d)?|vl|vm|kx|vb:[a-z0-9][a-z0-9-]{1,48})$/;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const court = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const isObj = (v: unknown): v is Record<string, Any> => !!v && typeof v === "object" && !Array.isArray(v);
const JOURS_SESSION = 30;

async function tg(token: string, method: string, body: Any) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return await r.json();
  } catch { return { ok: false }; }
}
async function texte(v: VCtx, chat: string, text: string, rows?: Any[]) {
  const corps = (r?: Any[]) => ({ chat_id: chat, text: text.slice(0, 3900), parse_mode: "HTML", disable_web_page_preview: true, ...(r ? { reply_markup: { inline_keyboard: r } } : {}) });
  let j = await tg(v.token, "sendMessage", corps(rows));
  if (!j.ok && rows && !/chat not found|blocked|deactivated/i.test(String(j.description ?? ""))) j = await tg(v.token, "sendMessage", corps());
  return j;
}

function site() {
  const s = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9.-]+$/i.test(s) && !/\.github\.io$/i.test(s) ? s : "";
}
async function reglages(db: Any, id: string): Promise<Record<string, Any>> {
  const { data } = await db.from("tenant_settings").select("donnees").eq("boutique_id", id).maybeSingle();
  return isObj(data?.donnees) ? data!.donnees : {};
}
function contact(d: Record<string, Any>, cle: string) {
  const l = Array.isArray(d.contact) ? d.contact : [];
  for (const x of l) if (isObj(x) && x.cle === cle) return court(x.valeur, 60);
  return "";
}
function numeroWa(v: string) {
  let n = v.replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2); else if (n.length === 10 && n.startsWith("0")) n = "33" + n.slice(1);
  return n.length >= 11 && n.length <= 15 ? n : "";
}

type Boutique = { id: string; nom: string; slug: string; telegram_mode: string; telegram_chat_id: string | null; telegram_shared_allowed: boolean; telegram_bot_username: string | null };
// Boutique ouverte, formule Complète. Sur un bot propre : uniquement SA boutique.
async function boutique(v: VCtx, cle: { slug?: string; id?: string }): Promise<Boutique | null> {
  let q = v.db.from("platform_boutiques").select("id,nom,slug,telegram_mode,telegram_chat_id,telegram_shared_allowed,telegram_bot_username,statut,central_runtime_status,exemple");
  q = cle.id ? q.eq("id", cle.id) : q.eq("slug", cle.slug);
  const { data: b } = await q.maybeSingle();
  if (!b || b.statut !== "active" || b.central_runtime_status !== "ready") return null;
  if (v.botKey !== "shared" && b.id !== v.botKey) return null;
  if (b.exemple !== true) {
    const { data: offre } = await v.db.rpc("platform_offre_v187", { p_boutique_id: b.id });
    if (offre !== "complete") return null;
  }
  return b as Boutique;
}
// Chat du commerçant joignable par CE bot (sinon pas de relais).
function chatMarchand(v: VCtx, b: Boutique) {
  const chat = String(b.telegram_chat_id ?? "");
  if (!/^-?\d{4,20}$/.test(chat)) return "";
  if (v.botKey === "shared") return b.telegram_mode === "shared" && b.telegram_shared_allowed ? chat : "";
  return b.telegram_mode === "own" ? chat : "";
}

export async function activer(db: Any, botKey: string, userId: string, boutiqueId: string, sortirVerif = false) {
  if (!/^\d{4,20}$/.test(userId)) return;
  const t = new Date().toISOString();
  try {
    // Ouvrir une boutique (vitrine) fait sortir d'une vérification en cours : le client n'est jamais bloqué.
    await db.from("platform_bot_sessions").upsert({ bot_key: botKey, telegram_user_id: userId, boutique_id: boutiqueId, maj_le: t, ...(sortirVerif ? { etape: null, commande_id: null } : {}) });
    await db.from("platform_bot_clients").upsert({ bot_key: botKey, telegram_user_id: userId, boutique_id: boutiqueId, vu_le: t });
  } catch (e) { console.error("session bot", e instanceof Error ? e.message : "erreur"); } // la session n'empêche jamais un envoi
}

const LIB: Record<string, string> = { boutique: "🛍️ Voir la boutique", suivi: "📦 Suivre ma commande", whatsapp: "💬 WhatsApp", telephone: "📞 Appeler", texte: "ℹ️ Infos" };
export const MENU_DEFAUT = [{ type: "boutique" }, { type: "suivi" }];
function menu(d: Record<string, Any>, b: Boutique, prive: boolean) {
  const bot = isObj(d.bot) ? d.bot : {};
  const items = Array.isArray(bot.menu) ? bot.menu.filter(isObj).slice(0, 6) : MENU_DEFAUT;
  const s = site(), boutons: Any[] = [];
  items.forEach((m: Any, i: number) => {
    const type = String(m.type ?? ""), lib = court(m.libelle, 40) || LIB[type] || "";
    if (type === "boutique" && s) {
      const u = `${s}/index.html?boutique=${b.slug}`;
      boutons.push(prive ? { text: lib, web_app: { url: u } } : { text: lib, url: u });
    } else if (type === "suivi" && s) boutons.push({ text: lib, url: `${s}/index.html?boutique=${b.slug}#suivi` });
    else if (type === "whatsapp") { const n = numeroWa(contact(d, "whatsapp")); if (n) boutons.push({ text: lib, url: `https://wa.me/${n}` }); }
    else if (type === "telephone" && contact(d, "phone")) boutons.push({ text: lib, callback_data: `vp:${b.id}` });
    else if (type === "texte" && court(m.texte, 1000) && court(m.libelle, 40)) boutons.push({ text: lib, callback_data: `vt:${b.id}:${i}` });
  });
  // Deux boutons par ligne, « Voir la boutique » seul en haut.
  const rows: Any[] = [];
  const premier = boutons.findIndex((x) => x.web_app || (x.url && /index\.html\?boutique=[^#]+$/.test(x.url)));
  if (premier >= 0) rows.push(boutons.splice(premier, 1));
  for (let i = 0; i < boutons.length; i += 2) rows.push(boutons.slice(i, i + 2));
  return rows;
}

// Affiche la vitrine de la boutique à ce client et la rend active pour lui.
export async function vitrine(v: VCtx, cle: { slug?: string; id?: string }, userId: string): Promise<boolean> {
  const b = await boutique(v, cle);
  if (!b) {
    await texte(v, v.chat, "Cette boutique n'est pas disponible dans ce bot pour le moment.");
    return true;
  }
  // Boutique qui a son propre bot : on y renvoie le client (ses commandes y sont suivies).
  if (v.botKey === "shared" && b.telegram_mode === "own" && b.telegram_bot_username && /^[A-Za-z0-9_]{5,64}$/.test(b.telegram_bot_username)) {
    await texte(v, v.chat, `🏪 <b>${esc(b.nom)}</b> a son propre bot Telegram.`, [[{ text: `➡️ Ouvrir le bot de ${court(b.nom, 30)}`, url: `https://t.me/${b.telegram_bot_username}?start=b_${b.slug}` }]]);
    return true;
  }
  await activer(v.db, v.botKey, userId, b.id, true);
  const d = await reglages(v.db, b.id), bot = isObj(d.bot) ? d.bot : {};
  const accueil = court(bot.accueil, 400);
  const relais = bot.relais !== false && !!chatMarchand(v, b);
  const lignes = [
    `🏪 <b>${esc(b.nom)}</b>`,
    "",
    accueil ? esc(accueil) : "Bonjour 👋 Bienvenue !",
    "",
    relais ? "💬 Écrivez votre message ici : il est transmis directement à la boutique." : "",
    `🪪 Votre identifiant Telegram : <code>${esc(userId)}</code>`,
  ].filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== ""));
  const rows = menu(d, b, /^\d+$/.test(v.chat));
  const { count } = await v.db.from("platform_bot_clients").select("boutique_id", { count: "exact", head: true })
    .eq("bot_key", v.botKey).eq("telegram_user_id", userId);
  // V213 : « Mes commandes » toujours à portée, et « Mes boutiques » s'il en suit plusieurs.
  rows.push(v.botKey === "shared" && (count ?? 0) > 1
    ? [{ text: "🧾 Mes commandes", callback_data: "vm" }, { text: "🔁 Mes boutiques", callback_data: "vl" }]
    : [{ text: "🧾 Mes commandes", callback_data: "vm" }]);
  const caption = lignes.join("\n").trim();
  const img = isObj(bot.image) ? court(bot.image.url, 500) : "";
  if (/^https:\/\/[a-z0-9.-]+\/[^\s"<>]+$/i.test(img) && caption.length <= 1000) {
    const j = await tg(v.token, "sendPhoto", { chat_id: v.chat, photo: img, caption, parse_mode: "HTML", ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}) });
    if (j.ok) return true;
  }
  await texte(v, v.chat, caption, rows.length ? rows : undefined);
  return true;
}

// Boutons de la vitrine (vt / vp / vl / vb).
export async function bouton(v: VCtx, data: string, userId: string) {
  if (data === "kx") return await annulerVerif(v, userId);
  if (data === "vm") return await mesCommandesClient(v, userId);
  if (data === "vl") {
    const { data: l } = await v.db.from("platform_bot_clients").select("boutique_id,vu_le").eq("bot_key", v.botKey)
      .eq("telegram_user_id", userId).order("vu_le", { ascending: false }).limit(12);
    const ids = (l ?? []).map((x: Any) => x.boutique_id);
    const { data: bs } = ids.length ? await v.db.from("platform_boutiques").select("id,nom,slug,statut").in("id", ids) : { data: [] };
    const rows = ids.map((id: string) => (bs ?? []).find((b: Any) => b.id === id && b.statut === "active")).filter(Boolean)
      .map((b: Any) => [{ text: `🏪 ${court(b.nom, 40)}`, callback_data: `vb:${b.slug}` }]);
    return await texte(v, v.chat, rows.length ? "🔁 <b>Vos boutiques</b>\nTouchez celle à qui vous voulez écrire." : "Aucune boutique pour le moment.", rows.length ? rows : undefined);
  }
  const vb = /^vb:([a-z0-9][a-z0-9-]{1,48})$/.exec(data);
  if (vb) return await vitrine(v, { slug: vb[1] }, userId);
  const m = /^v([tp]):([0-9a-f-]{36})(?::(\d))?$/.exec(data);
  if (!m) return;
  const b = await boutique(v, { id: m[2] });
  if (!b) return await texte(v, v.chat, "Cette boutique n'est plus disponible ici.");
  const d = await reglages(v.db, b.id), bot = isObj(d.bot) ? d.bot : {};
  const retour = [[{ text: `⬅️ ${court(b.nom, 30)}`, callback_data: `vb:${b.slug}` }]];
  await activer(v.db, v.botKey, userId, b.id);
  if (m[1] === "p") {
    const tel = contact(d, "phone");
    return await texte(v, v.chat, tel ? `📞 <b>${esc(b.nom)}</b> : <code>${esc(tel)}</code>\nAppuyez sur le numéro pour le copier.` : "Numéro non communiqué.", retour);
  }
  const item = Array.isArray(bot.menu) ? bot.menu[Number(m[3])] : null;
  if (!isObj(item) || item.type !== "texte" || !court(item.texte, 1000)) return await texte(v, v.chat, "Ce contenu n'est plus disponible.", retour);
  return await texte(v, v.chat, `<b>${esc(court(item.libelle, 40))}</b>\n\n${esc(court(item.texte, 1000))}`, retour);
}

function nomClient(from: Any) {
  const n = [court(from?.first_name, 40), court(from?.last_name, 40)].filter(Boolean).join(" ") || "Client";
  return { nom: n, pseudo: /^[A-Za-z0-9_]{5,32}$/.test(String(from?.username ?? "")) ? `@${from.username}` : "" };
}

// Message libre d'un client : transmis à la boutique active. Renvoie false si aucune boutique active.
export async function relaisClient(v: VCtx, msg: Any): Promise<boolean> {
  const userId = String(msg?.from?.id ?? "");
  if (!/^\d{4,20}$/.test(userId) || userId !== v.chat) return false;
  const { data: s } = await v.db.from("platform_bot_sessions").select("boutique_id,maj_le").eq("bot_key", v.botKey).eq("telegram_user_id", userId).maybeSingle();
  if (!s?.boutique_id || Date.now() - new Date(s.maj_le).getTime() > JOURS_SESSION * 864e5) return false;
  const b = await boutique(v, { id: s.boutique_id });
  if (!b) return false;
  const d = await reglages(v.db, b.id), bot = isObj(d.bot) ? d.bot : {};
  const marchand = bot.relais !== false ? chatMarchand(v, b) : "";
  const retour = [[{ text: `🏪 ${court(b.nom, 30)}`, callback_data: `vb:${b.slug}` }]];
  if (!marchand) {
    await texte(v, v.chat, `ℹ️ <b>${esc(b.nom)}</b> ne reçoit pas de messages ici. Utilisez les boutons de la boutique.`, retour);
    return true;
  }
  const { nom, pseudo } = nomClient(msg.from);
  const entete = `💬 <b>${esc(nom)}</b>${pseudo ? ` (${esc(pseudo)})` : ""} · client de <b>${esc(b.nom)}</b>`;
  const aide = "\n\n↩️ <i>Répondez en citant ce message pour lui écrire.</i>";
  const ids: number[] = [];
  const corps = court(msg.text, 3000);
  if (corps) {
    const j = await texte(v, marchand, `${entete}\n\n${esc(corps)}${aide}`);
    if (j.ok) ids.push(j.result.message_id);
  } else {
    const j = await texte(v, marchand, `${entete}${aide}`);
    if (j.ok) ids.push(j.result.message_id);
    const c = await tg(v.token, "copyMessage", { chat_id: marchand, from_chat_id: v.chat, message_id: msg.message_id });
    if (c.ok) ids.push(c.result.message_id);
  }
  if (!ids.length) {
    await texte(v, v.chat, "⚠️ Le message n'a pas pu être transmis. Réessayez un peu plus tard.", retour);
    return true;
  }
  // Confirmation au client seulement au premier message d'un échange (pas à chaque message).
  const depuis = new Date(Date.now() - 30 * 60_000).toISOString();
  const { count } = await v.db.from("platform_bot_relais").select("id", { count: "exact", head: true })
    .eq("bot_key", v.botKey).eq("client_chat", v.chat).eq("boutique_id", b.id).gte("cree_le", depuis);
  await v.db.from("platform_bot_relais").insert(ids.map((id) => ({ bot_key: v.botKey, marchand_chat: marchand, marchand_message_id: id, client_chat: v.chat, boutique_id: b.id })));
  await v.db.from("platform_bot_sessions").update({ maj_le: new Date().toISOString() }).eq("bot_key", v.botKey).eq("telegram_user_id", userId);
  if (!count) await texte(v, v.chat, `✅ Message transmis à <b>${esc(b.nom)}</b>. Sa réponse arrivera ici.`);
  return true;
}

// Le commerçant répond en citant un message relayé : la réponse part au bon client. false si ce n'est pas un relais.
export async function reponseMarchand(v: VCtx, msg: Any): Promise<boolean> {
  const cite = Number(msg?.reply_to_message?.message_id ?? 0);
  if (!cite) return false;
  const { data: r } = await v.db.from("platform_bot_relais").select("client_chat,boutique_id").eq("bot_key", v.botKey)
    .eq("marchand_chat", v.chat).eq("marchand_message_id", cite).order("id", { ascending: false }).limit(1).maybeSingle();
  if (!r) return false;
  const b = await boutique(v, { id: r.boutique_id });
  // Le chat qui répond doit toujours être celui de la boutique (un ancien chat délié ne peut plus écrire).
  if (!b || chatMarchand(v, b) !== v.chat) { await texte(v, v.chat, "Cette conversation n'est plus reliée à votre boutique."); return true; }
  const entete = `💬 <b>${esc(b.nom)}</b> :`;
  const corps = court(msg.text, 3000);
  let ok = false;
  if (corps) ok = !!(await texte(v, r.client_chat, `${entete}\n\n${esc(corps)}`, [[{ text: `🏪 ${court(b.nom, 30)}`, callback_data: `vb:${b.slug}` }]])).ok;
  else {
    await texte(v, r.client_chat, entete);
    ok = !!(await tg(v.token, "copyMessage", { chat_id: r.client_chat, from_chat_id: v.chat, message_id: msg.message_id })).ok;
  }
  if (ok) await activer(v.db, v.botKey, String(r.client_chat), b.id);
  await texte(v, v.chat, ok ? "✅ Réponse envoyée au client." : "⚠️ Le client n'a pas pu être joint (il a peut-être bloqué le bot).");
  return true;
}

// ---------------------------------------------------------------------------------------------
// V211 : vérification d'identité guidée par le bot (nouveaux clients, si la boutique l'a activée).
//   Lien depuis la page de commande : t.me/<bot>?start=v_<REF>_<boutique>.
//   Étape 1 : une courte vidéo (visage visible, phrase + date et heure dites à voix haute).
//   Étape 2 : une photo de la pièce d'identité.
//   Les deux sont COPIÉES au commerçant dans Telegram (rien n'est conservé par la plateforme), avec les boutons
//   « ✅ Identité vérifiée » / « ❌ Refuser » (kv:<commande>:1|0, traités dans index.ts).
//   « ❌ Annuler » (kx) ou « /start » font toujours sortir de la vérification : le client n'est jamais bloqué.
export const START_VERIF = /^\/start(?:@\w+)?\s+v_([A-Z0-9]{6,12})_([a-z0-9][a-z0-9-]{1,48})$/;
const ANNULER_VERIF = [[{ text: "❌ Annuler la vérification", callback_data: "kx" }]];
const HEURES_VERIF = 24;

async function sessionVerif(v: VCtx, userId: string, patch: Record<string, unknown>) {
  try { await v.db.from("platform_bot_sessions").update({ ...patch, maj_le: new Date().toISOString() }).eq("bot_key", v.botKey).eq("telegram_user_id", userId); }
  catch (e) { console.error("session verif", e instanceof Error ? e.message : "erreur"); }
}
async function commandeAVerifier(v: VCtx, b: Boutique, filtre: { ref?: string; id?: string }) {
  let q = v.db.from("tenant_orders").select("id,ref,statut,client").eq("boutique_id", b.id);
  q = filtre.id ? q.eq("id", filtre.id) : q.eq("ref", filtre.ref);
  const { data: o } = await q.maybeSingle();
  return o && isObj(o.client) && o.client.verification === "a_faire" && !["annulee", "archivee", "livree"].includes(o.statut) ? o : null;
}
function phraseVerif(d: Record<string, Any>, o: Any, b: Boutique) {
  const vc = isObj(d.verification_clients) ? d.verification_clients : {};
  return court(vc.texte, 200) || "Je suis {nom}. Je commande chez {boutique}, commande {ref}.";
}
function remplir(t: string, o: Any, b: Boutique) {
  return t.replace(/\{nom\}/g, court(o.client?.nom, 80)).replace(/\{ref\}/g, String(o.ref ?? "")).replace(/\{boutique\}/g, b.nom);
}
function boutonsDecision(id: string) {
  return [[{ text: "✅ Identité vérifiée", callback_data: `kv:${id}:1` }, { text: "❌ Refuser", callback_data: `kv:${id}:0` }]];
}

export async function demarrerVerif(v: VCtx, ref: string, slug: string, userId: string) {
  const b = await boutique(v, { slug });
  if (!b) return await texte(v, v.chat, "Cette boutique n'est pas disponible dans ce bot pour le moment.");
  const o = await commandeAVerifier(v, b, { ref });
  if (!o) return await texte(v, v.chat, `Aucune vérification en attente pour la commande <code>${esc(ref)}</code> : elle est peut-être déjà faite. 👍`);
  if (!chatMarchand(v, b)) return await texte(v, v.chat, `<b>${esc(b.nom)}</b> ne reçoit pas les vérifications ici. Utilisez les autres boutons de votre page de commande.`);
  await activer(v.db, v.botKey, userId, b.id);
  await sessionVerif(v, userId, { boutique_id: b.id, etape: "verif_video", commande_id: o.id });
  const d = await reglages(v.db, b.id);
  return await texte(v, v.chat, [
    `🎥 <b>Vérification d'identité</b> · <b>${esc(b.nom)}</b>`,
    `Commande <code>${esc(o.ref)}</code>`,
    "",
    "<b>Étape 1/2</b> : envoyez une <b>courte vidéo de vous</b> (visage bien visible) dans laquelle vous dites à voix haute :",
    `« <i>${esc(remplir(phraseVerif(d, o, b), o, b))}</i> »`,
    "puis <b>la date et l'heure exactes</b> du moment où vous vous filmez.",
    "",
    "Exemple : « Nous sommes le 27 septembre, il est 23 h 34 ».",
    "",
    "📹 Envoyez votre vidéo maintenant (📎 ou vidéo ronde).",
  ].join("\n"), ANNULER_VERIF);
}

export async function annulerVerif(v: VCtx, userId: string) {
  await sessionVerif(v, userId, { etape: null, commande_id: null });
  return await texte(v, v.chat, "Vérification annulée. Vous pourrez la reprendre depuis la page de votre commande.");
}

// Message d'un client en cours de vérification. false = ce client n'est pas en vérification.
export async function etapeVerif(v: VCtx, msg: Any): Promise<boolean> {
  const userId = String(msg?.from?.id ?? "");
  if (!/^\d{4,20}$/.test(userId) || userId !== v.chat) return false;
  if (String(msg?.text ?? "").trim().startsWith("/")) return false;
  const { data: s } = await v.db.from("platform_bot_sessions").select("boutique_id,etape,commande_id,maj_le").eq("bot_key", v.botKey).eq("telegram_user_id", userId).maybeSingle();
  if (!s?.etape || !s.commande_id || !s.boutique_id) return false;
  if (Date.now() - new Date(s.maj_le).getTime() > HEURES_VERIF * 3600e3) { await sessionVerif(v, userId, { etape: null, commande_id: null }); return false; }
  const b = await boutique(v, { id: s.boutique_id });
  const o = b ? await commandeAVerifier(v, b, { id: s.commande_id }) : null;
  const marchand = b ? chatMarchand(v, b) : "";
  if (!b || !o || !marchand) {
    await sessionVerif(v, userId, { etape: null, commande_id: null });
    await texte(v, v.chat, "Cette commande n'attend plus de vérification. 👍");
    return true;
  }
  const { nom, pseudo } = nomClient(msg.from);
  const qui = `Commande <code>${esc(o.ref)}</code> · client : <b>${esc(court(o.client?.nom, 80))}</b>\nTelegram : ${esc(nom)}${pseudo ? ` (${esc(pseudo)})` : ""}`;
  const relayer = async (ids: number[]) => {
    const l = ids.filter(Boolean).map((id) => ({ bot_key: v.botKey, marchand_chat: marchand, marchand_message_id: id, client_chat: v.chat, boutique_id: b.id }));
    if (l.length) await v.db.from("platform_bot_relais").insert(l);
  };
  if (s.etape === "verif_video") {
    if (!msg.video && !msg.video_note) {
      await texte(v, v.chat, "⚠️ Merci d'envoyer une <b>vidéo</b> de vous (pas un texte ni une photo).", ANNULER_VERIF);
      return true;
    }
    const d = await reglages(v.db, b.id);
    const h = await texte(v, marchand, `🎥 <b>Vérification d'identité</b> · ${esc(b.nom)}\n${qui}\nPhrase demandée : « ${esc(remplir(phraseVerif(d, o, b), o, b))} » + date et heure.\n\n⏳ La pièce d'identité suit.`, boutonsDecision(o.id));
    const c = await tg(v.token, "copyMessage", { chat_id: marchand, from_chat_id: v.chat, message_id: msg.message_id });
    if (!c.ok) {
      await texte(v, v.chat, "⚠️ La vidéo n'a pas pu être transmise. Réessayez dans un instant.", ANNULER_VERIF);
      return true;
    }
    await relayer([h.ok ? h.result.message_id : 0, c.result.message_id]);
    await sessionVerif(v, userId, { etape: "verif_piece" });
    await texte(v, v.chat, "✅ Vidéo reçue.\n\n<b>Étape 2/2</b> : envoyez une <b>photo de votre pièce d'identité</b> (carte d'identité, passeport ou titre de séjour), bien lisible.", ANNULER_VERIF);
    return true;
  }
  // Étape 2 : pièce d'identité (photo, ou fichier image / PDF).
  const doc = msg.document && /^(image\/|application\/pdf)/i.test(String(msg.document.mime_type ?? ""));
  if (!msg.photo && !doc) {
    await texte(v, v.chat, "⚠️ Merci d'envoyer une <b>photo de votre pièce d'identité</b>.", ANNULER_VERIF);
    return true;
  }
  const h = await texte(v, marchand, `🪪 <b>Pièce d'identité</b> · ${esc(b.nom)}\n${qui}\n\nComparez avec la vidéo, puis décidez :`, boutonsDecision(o.id));
  const c = await tg(v.token, "copyMessage", { chat_id: marchand, from_chat_id: v.chat, message_id: msg.message_id, reply_markup: { inline_keyboard: boutonsDecision(o.id) } });
  if (!c.ok) {
    await texte(v, v.chat, "⚠️ La photo n'a pas pu être transmise. Réessayez dans un instant.", ANNULER_VERIF);
    return true;
  }
  await relayer([h.ok ? h.result.message_id : 0, c.result.message_id]);
  await sessionVerif(v, userId, { etape: null, commande_id: null });
  await texte(v, v.chat, `✅ Merci ! Vos documents sont transmis à <b>${esc(b.nom)}</b>.\nVous serez prévenu ici dès que votre identité est vérifiée.`);
  return true;
}

// ---------------------------------------------------------------------------------------------
// V213 : suivi Telegram SANS identifiant à recopier, et « 📦 Mes commandes » du client.
//   Après sa commande (canal Telegram, identifiant laissé vide), le client touche « Activer le suivi Telegram » :
//   t.me/<bot>?start=s_<REF>_<boutique>. Le bot relie SA commande à SON compte Telegram, une seule fois
//   (une commande déjà reliée à un autre compte n'est jamais reprise).
export const START_SUIVI = /^\/start(?:@\w+)?\s+s_([A-Z0-9]{6,12})_([a-z0-9][a-z0-9-]{1,48})$/;
const ETAT_CLIENT: Record<string, string> = {
  en_cours: "🆕 Reçue", confirmee: "✅ Confirmée", preparee: "📦 Prête", expediee: "🚚 En route", livree: "🎯 Livrée", annulee: "❌ Annulée",
};
function lienSuiviCommande(slug: string, ref: string) {
  const s = site();
  return s && SLUG_OK.test(slug) ? `${s}/index.html?boutique=${slug}&ref=${encodeURIComponent(ref)}#suivi` : "";
}
const SLUG_OK = /^[a-z0-9][a-z0-9-]{1,48}$/;

export async function lierSuivi(v: VCtx, ref: string, slug: string, userId: string) {
  const b = await boutique(v, { slug });
  if (!b) return await texte(v, v.chat, "Cette boutique n'est pas disponible dans ce bot pour le moment.");
  const { data: o } = await v.db.from("tenant_orders").select("id,ref,statut,client").eq("boutique_id", b.id).eq("ref", ref).maybeSingle();
  if (!o || !isObj(o.client)) return await texte(v, v.chat, `Commande <code>${esc(ref)}</code> introuvable chez <b>${esc(b.nom)}</b>.`);
  const cl = o.client as Record<string, Any>, deja = String(cl.contact_valeur ?? "");
  if (cl.contact_canal !== "telegram") {
    return await texte(v, v.chat, `Pour la commande <code>${esc(o.ref)}</code>, vous avez choisi d'être contacté autrement que par Telegram. <b>${esc(b.nom)}</b> vous préviendra par ce moyen.`);
  }
  if (deja && deja !== userId) return await texte(v, v.chat, `La commande <code>${esc(o.ref)}</code> est déjà suivie sur un autre compte Telegram.`);
  if (!deja) {
    // Condition sur « pas encore relié » : deux appuis simultanés ne peuvent pas relier deux comptes.
    const { data: maj } = await v.db.from("tenant_orders").update({ client: { ...cl, contact_valeur: userId } })
      .eq("id", o.id).eq("boutique_id", b.id).eq("client->>contact_valeur", "").select("id").maybeSingle();
    if (!maj) return await texte(v, v.chat, `La commande <code>${esc(o.ref)}</code> est déjà suivie sur un autre compte Telegram.`);
  }
  await activer(v.db, v.botKey, userId, b.id, true);
  const suivi = lienSuiviCommande(b.slug, o.ref);
  const rows: Any[] = [];
  if (suivi) rows.push([{ text: "📦 Suivre ma commande", url: suivi }]);
  rows.push([{ text: "🧾 Mes commandes", callback_data: "vm" }, { text: `🏪 ${court(b.nom, 24)}`, callback_data: `vb:${b.slug}` }]);
  return await texte(v, v.chat, [
    `✅ <b>C'est fait !</b> Votre commande <code>${esc(o.ref)}</code> chez <b>${esc(b.nom)}</b> est reliée à ce Telegram.`,
    "",
    `Étape actuelle : <b>${ETAT_CLIENT[o.statut] ?? esc(o.statut)}</b>`,
    "🔔 Vous recevrez ici chaque nouvelle étape, sans rien faire.",
  ].join("\n"), rows);
}

// « 🧾 Mes commandes » : les commandes suivies sur CE compte Telegram (60 derniers jours, 10 au plus).
// Renvoie false (sans rien envoyer) si aucune commande et silencieux=true : le bot propre affiche alors sa vitrine.
export async function mesCommandesClient(v: VCtx, userId: string, silencieux = false): Promise<boolean> {
  if (!/^\d{4,20}$/.test(userId)) return false;
  let q = v.db.from("tenant_orders").select("ref,statut,boutique_id,cree_le").eq("client->>contact_valeur", userId)
    .eq("client->>contact_canal", "telegram").gte("cree_le", new Date(Date.now() - 60 * 864e5).toISOString())
    .order("cree_le", { ascending: false }).limit(10);
  if (v.botKey !== "shared") q = q.eq("boutique_id", v.botKey);
  const { data: l } = await q;
  const cmds = (l ?? []).filter((o: Any) => o.statut !== "archivee");
  if (!cmds.length) {
    if (silencieux) return false;
    await texte(v, v.chat, "🧾 Aucune commande suivie sur ce Telegram pour le moment.");
    return true;
  }
  const ids = [...new Set(cmds.map((o: Any) => o.boutique_id))];
  const { data: bs } = await v.db.from("platform_boutiques").select("id,nom,slug").in("id", ids);
  const nomDe = (id: string) => (bs ?? []).find((b: Any) => b.id === id) ?? { nom: "Boutique", slug: "" };
  const lignes = cmds.map((o: Any) => `${ETAT_CLIENT[o.statut] ?? esc(o.statut)} · <code>${esc(o.ref)}</code> · ${esc(court(nomDe(o.boutique_id).nom, 30))}`);
  const rows = cmds.slice(0, 6).map((o: Any) => {
    const b = nomDe(o.boutique_id), u = lienSuiviCommande(String(b.slug ?? ""), o.ref);
    return u ? [{ text: `📦 ${o.ref} · ${court(b.nom, 20)}`, url: u }] : null;
  }).filter(Boolean);
  await texte(v, v.chat, `🧾 <b>Mes commandes</b>\n\n${lignes.join("\n")}\n\nTouchez une commande pour voir son suivi.`, rows.length ? rows : undefined);
  return true;
}
