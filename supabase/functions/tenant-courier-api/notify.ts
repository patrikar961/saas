// CORNER69 V122 — envoi Telegram par boutique (bot propre ou bot de la plateforme). V184 : boutons de suivi.
// Ne lève jamais d'exception vers l'appelant : une notification ne doit pas faire échouer une commande.
const b64d = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));

async function decryptToken(cipher: string, iv: string): Promise<string> {
  const raw = b64d(Deno.env.get("PLATFORM_ENCRYPTION_KEY") ?? "");
  if (raw.length !== 32) throw new Error("PLATFORM_ENCRYPTION_KEY invalide");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(iv) }, key, b64d(cipher)));
}

// deno-lint-ignore no-explicit-any
export async function resolveBot(db: any, boutiqueId: string): Promise<{ token: string; chat: string; mode?: string; nom?: string } | null> {
  const { data: b } = await db.from("platform_boutiques")
    .select("nom,telegram_mode,telegram_active,telegram_chat_id,telegram_token_cipher,telegram_token_iv,telegram_shared_allowed")
    .eq("id", boutiqueId).maybeSingle();
  if (!b) return null;
  // V187 : le bot Telegram (commerçant et suivi client) fait partie de la formule Complète.
  const { data: offre } = await db.rpc("platform_offre_v187", { p_boutique_id: boutiqueId });
  if (offre !== "complete") return null;
  const chat = String(b.telegram_chat_id ?? "").trim();
  if (b.telegram_mode === "own" && b.telegram_active && b.telegram_token_cipher && b.telegram_token_iv) {
    try { return { token: await decryptToken(b.telegram_token_cipher, b.telegram_token_iv), chat, mode: "own", nom: String(b.nom ?? "") }; } catch { return null; }
  }
  const shared = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "";
  if (b.telegram_mode === "shared" && b.telegram_shared_allowed && shared) return { token: shared, chat, mode: "shared", nom: String(b.nom ?? "") };
  return null;
}

// V184 : boutons facultatifs sous le message (liens ou actions du bot). Si Telegram refuse les boutons,
// le message part quand même, sans boutons.
// deno-lint-ignore no-explicit-any
export type Bouton = { text: string; url?: string; callback_data?: string; web_app?: { url: string } };
export async function sendTelegram(token: string, chatId: string, text: string, boutons?: Bouton[][]): Promise<boolean> {
  if (!token || !/^-?\d{4,20}$/.test(chatId)) return false;
  const envoi = async (avecBoutons: boolean) => {
    const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 4000);
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: stop.signal,
        body: JSON.stringify({
          chat_id: chatId, text: text.slice(0, 3500), parse_mode: "HTML", disable_web_page_preview: true,
          ...(avecBoutons && boutons?.length ? { reply_markup: { inline_keyboard: boutons } } : {}),
        }),
      });
      return r.ok;
    } catch { return false; } finally { clearTimeout(t); }
  };
  if (boutons?.length && await envoi(true)) return true;
  return await envoi(false);
}

// V184 : adresse publique du site (la même que celle autorisée pour les appels du navigateur).
function sitePublic(): string {
  const o = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
  // Une adresse github.io sans chemin de projet mènerait à une page introuvable : pas de bouton dans ce cas.
  return /^https:\/\/[a-z0-9.-]+$/i.test(o) && !/\.github\.io$/i.test(o) ? o : "";
}
// Bouton « Suivre ma commande » : ouvre la page de suivi de la boutique avec la référence déjà remplie.
export function boutonsSuivi(slug: string, ref: string): Bouton[][] | undefined {
  const site = sitePublic();
  if (!site || !/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) || !ref) return undefined;
  return [[{ text: "📦 Suivre ma commande", url: `${site}/index.html?boutique=${slug}&ref=${encodeURIComponent(ref)}#suivi` }]];
}
// Boutons du commerçant pour une nouvelle commande : la traiter dans le bot (partagé ou propre, V188) et ouvrir le tableau de bord.
// V209 : en conversation privée (identifiant positif), le tableau de bord s'ouvre en mini app Telegram (web_app) ;
// dans un groupe, Telegram refuse ce type de bouton : on garde un lien classique.
function boutonsCommercant(mode: string | undefined, slug?: string, orderId?: string, chat?: string): Bouton[][] | undefined {
  const rows: Bouton[][] = [];
  if ((mode === "shared" || mode === "own") && orderId && /^[0-9a-f-]{36}$/i.test(orderId)) rows.push([{ text: "📋 Voir et traiter", callback_data: `o:${orderId}` }]);
  const site = sitePublic();
  if (site && slug && /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) {
    const u = `${site}/gestion.html?boutique=${slug}`;
    rows.push([/^\d{4,20}$/.test(chat ?? "") ? { text: "🖥️ Ouvrir mon tableau de bord", web_app: { url: u } } : { text: "🖥️ Ouvrir mon tableau de bord", url: u }]);
  }
  return rows.length ? rows : undefined;
}

export const esc = (v: unknown) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));

// deno-lint-ignore no-explicit-any
export async function notifyOwner(db: any, boutiqueId: string, text: string, opts?: { slug?: string; orderId?: string }): Promise<boolean> {
  try {
    const bot = await resolveBot(db, boutiqueId);
    return bot ? await sendTelegram(bot.token, bot.chat, text, opts ? boutonsCommercant(bot.mode, opts.slug, opts.orderId, bot.chat) : undefined) : false;
  } catch { return false; }
}
// deno-lint-ignore no-explicit-any
// V211 : sur le bot partagé, le nom de la boutique est en tête du message (un client peut suivre plusieurs
// boutiques dans le même bot) ; et la boutique devient « active » pour ce client : s'il répond, son message
// part chez ELLE (relais du bot, telegram-link/vitrine.ts).
export async function notifyClient(db: any, boutiqueId: string, clientChatId: string, text: string, boutons?: Bouton[][]): Promise<boolean> {
  try {
    const bot = await resolveBot(db, boutiqueId);
    if (!bot) return false;
    const envoye = await sendTelegram(bot.token, clientChatId, bot.mode === "shared" && bot.nom ? `🏪 <b>${esc(bot.nom)}</b>\n${text}` : text, boutons);
    if (envoye && /^\d{4,20}$/.test(clientChatId)) {
      const t = new Date().toISOString(), cle = bot.mode === "shared" ? "shared" : boutiqueId;
      try {
        await db.from("platform_bot_sessions").upsert({ bot_key: cle, telegram_user_id: clientChatId, boutique_id: boutiqueId, maj_le: t });
        await db.from("platform_bot_clients").upsert({ bot_key: cle, telegram_user_id: clientChatId, boutique_id: boutiqueId, vu_le: t });
      } catch { /* la session n'empêche jamais l'envoi */ }
    }
    return envoye;
  } catch { return false; }
}

// V188 : messages au client réglés par le commerçant (Réglages → Alertes et suivi → « Messages du bot »).
//   bot.messages[statut] : texte personnalisé (variables {client} {ref} {boutique} {total}) ;
//   bot.muets            : étapes où le client n'est PAS prévenu ;
//   bot.signature        : ligne ajoutée tout à la fin de chaque message (signatureBot).
// Le texte du commerçant est toujours échappé (jamais de HTML injecté dans Telegram).
// deno-lint-ignore no-explicit-any
export async function reglagesBot(db: any, boutiqueId: string): Promise<Record<string, any>> {
  try {
    const { data } = await db.from("tenant_settings").select("donnees").eq("boutique_id", boutiqueId).maybeSingle();
    const d = data && typeof data.donnees === "object" && data.donnees ? data.donnees : {};
    return d.bot && typeof d.bot === "object" && !Array.isArray(d.bot) ? d.bot : {};
  } catch { return {}; }
}
export function prenomClient(client: unknown): string {
  const c = client && typeof client === "object" ? client as Record<string, unknown> : {};
  return String(c.nom ?? "").trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
}
// deno-lint-ignore no-explicit-any
export function messagePerso(bot: Record<string, any>, statut: string, defaut: string,
  vars: Record<string, string>, html = true): string | null {
  const e = html ? esc : (v: unknown) => String(v ?? "");
  if (Array.isArray(bot.muets) && bot.muets.includes(statut)) return null;
  const perso = bot.messages && typeof bot.messages[statut] === "string" ? String(bot.messages[statut]).trim().slice(0, 300) : "";
  return (perso ? e(perso) : defaut).replace(/\{(client|ref|boutique|total)\}/g, (_m: string, k: string) => e(vars[k] ?? ""));
}
// Signature du commerçant, placée tout à la fin du message (après la ligne « Commande … »). Vide si aucune.
// deno-lint-ignore no-explicit-any
export function signatureBot(bot: Record<string, any>, html = true): string {
  const sig = typeof bot.signature === "string" ? bot.signature.trim().slice(0, 120) : "";
  return sig ? `\n\n${html ? esc(sig) : sig}` : "";
}
