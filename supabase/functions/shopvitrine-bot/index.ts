// ShopTaVitrine — bot Telegram avec captcha.
// 1er message : bouton ✅ VÉRIFICATION seul. Captcha réussi → 2e message : présentation + boutons.
// Secrets requis : SHOPVITRINE_BOT_TOKEN, SHOPVITRINE_WEBHOOK_SECRET (16 caractères min.).
// Secrets optionnels : SHOPVITRINE_MINIAPP_URL, SHOPVITRINE_CONTACT_URL, SHOPVITRINE_ADMIN_CHAT_ID.
// Installation du webhook : ouvrir  <URL de la fonction>?setup=<SHOPVITRINE_WEBHOOK_SECRET>
import { createClient } from "npm:@supabase/supabase-js@2";
import React from "https://esm.sh/react@18.2.0";
import { ImageResponse } from "https://deno.land/x/og_edge/mod.ts";

const TOKEN = Deno.env.get("SHOPVITRINE_BOT_TOKEN") ?? "";
const SECRET = Deno.env.get("SHOPVITRINE_WEBHOOK_SECRET") ?? "";
const MINIAPP_URL = Deno.env.get("SHOPVITRINE_MINIAPP_URL") ?? "";
const CONTACT_URL = Deno.env.get("SHOPVITRINE_CONTACT_URL") ?? "";
const ADMIN_CHAT = Deno.env.get("SHOPVITRINE_ADMIN_CHAT_ID") ?? "";
const T = "shopvitrine_bot_users";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// ---------- utilitaires ----------
const hex = (buf: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (v: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
const equal = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const now = () => new Date();
const inMin = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

// deno-lint-ignore no-explicit-any
type Any = any;

async function tg(method: string, body: Any) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return await r.json().catch(() => ({ ok: false, description: "réponse illisible" }));
}

// Retire les couleurs de boutons si la version de Telegram les refuse.
const sansStyle = (m: Any) => ({
  ...m,
  inline_keyboard: m.inline_keyboard?.map((row: Any[]) => row.map(({ style: _s, ...b }) => b)),
});

async function send(method: string, body: Any) {
  let j = await tg(method, body);
  if (!j.ok && body.reply_markup?.inline_keyboard) j = await tg(method, { ...body, reply_markup: sansStyle(body.reply_markup) });
  if (!j.ok && !String(j.description).includes("not modified")) console.error(method, j.description);
  return j;
}

// ---------- contenus ----------
const INTRO =
  "Veuillez valider ci-dessous que vous n'êtes pas un robot pour accéder à notre application !";
const introMarkup = { inline_keyboard: [[{ text: "✅ VÉRIFICATION", callback_data: "v", style: "success" }]] };

const PRESENTATION = [
  "<b>🏪 ShopTaVitrine</b>",
  "",
  "Le soir, un client vous écrit. Personne ne répond. Le lendemain, il a déjà choisi quelqu'un d'autre.",
  "",
  "Ici, vous trouvez de quoi réparer ça, sans travailler une heure de plus :",
  "",
  "► Logo, flyer et identité",
  "► Site vitrine",
  "► Bot Telegram et mini-app",
  "► Boutique en ligne",
  "► Montage vidéo vertical",
  "► Pack contenu mensuel",
  "",
  "<i>Réponse sous 24 h · du lundi au vendredi, de 9 h à 18 h</i>",
].join("\n");

function presentationMarkup() {
  const rows: Any[] = [
    [{ text: "💬 Demander un devis", callback_data: "devis", style: "primary" }],
    [
      { text: "▶️ Prestations", callback_data: "prest", style: "success" },
      { text: "✨ Pourquoi nous", callback_data: "why", style: "success" },
    ],
    [
      { text: "❓ Une question ?", callback_data: "faq", style: "success" },
      { text: "🕘 Horaires", callback_data: "hours", style: "success" },
    ],
  ];
  if (MINIAPP_URL) rows.push([{ text: "📱 Ouvrir la mini-app", web_app: { url: MINIAPP_URL }, style: "success" }]);
  rows.push([
    CONTACT_URL
      ? { text: "📞 Nous contacter", url: CONTACT_URL, style: "primary" }
      : { text: "📞 Nous contacter", callback_data: "contact", style: "primary" },
  ]);
  return { inline_keyboard: rows };
}

const SECTIONS: Record<string, string> = {
  devis:
    "<b>💬 Demander un devis</b>\n\nDécrivez votre projet en un message, ici même : votre activité, ce dont vous avez besoin (logo, site, bot, boutique…) et votre délai idéal.\n\nNous revenons vers vous sous 24 h ouvrées avec une proposition.",
  prest:
    "<b>▶️ Nos prestations</b>\n\n► <b>Logo, flyer et identité</b> : une image claire et reconnaissable.\n► <b>Site vitrine</b> : vos services, vos horaires, vos contacts, lisibles sur mobile.\n► <b>Bot Telegram et mini-app</b> : vos clients ont une réponse, même le soir.\n► <b>Boutique en ligne</b> : vendez sans intermédiaire.\n► <b>Montage vidéo vertical</b> : Reels, TikTok, Shorts.\n► <b>Pack contenu mensuel</b> : des publications régulières, sans y penser.",
  why:
    "<b>✨ Pourquoi nous</b>\n\n► Un seul interlocuteur pour l'image, le site et le bot.\n► Des outils pensés pour le mobile, là où sont vos clients.\n► Réponse sous 24 h ouvrées.\n► Vous restez concentré sur votre métier.",
  faq:
    "<b>❓ Une question ?</b>\n\nÉcrivez-la directement dans ce chat. Nous vous répondons sous 24 h ouvrées.",
  hours:
    "<b>🕘 Horaires</b>\n\nDu lundi au vendredi, de 9 h à 18 h.\nLes messages reçus en dehors de ces horaires sont traités le jour ouvré suivant.",
  contact:
    "<b>📞 Nous contacter</b>\n\nÉcrivez-nous directement ici, dans ce chat. Nous vous répondons sous 24 h ouvrées.",
};
const retour = { inline_keyboard: [[{ text: "⬅️ Menu", callback_data: "menu" }]] };

// Catégories du captcha image : [libellé affiché, variantes d'images]
const CATS: [string, string[]][] = [
  ["motos", ["🏍️", "🛵"]],
  ["voitures", ["🚗", "🚙", "🚕", "🏎️"]],
  ["vélos", ["🚲"]],
  ["bus", ["🚌", "🚍"]],
  ["camions", ["🚚", "🚛"]],
  ["feux tricolores", ["🚦", "🚥"]],
  ["arbres", ["🌳", "🌲", "🌴"]],
  ["chats", ["🐱", "🐈"]],
  ["chiens", ["🐶", "🐕"]],
  ["bateaux", ["⛵", "🚤", "🛥️"]],
  ["avions", ["✈️", "🛩️"]],
  ["fleurs", ["🌻", "🌷", "🌹"]],
];
const BGS = ["#c9d6df", "#d8d2c4", "#b9c7b0", "#cfc6d9", "#e3d3c1", "#bfcfd6", "#d6d6d6", "#c4cdbb", "#dcc9c9"];

// ---------- état utilisateur ----------
async function getUser(userId: number, chatId: number) {
  await db.from(T).upsert({ telegram_user_id: userId, chat_id: chatId }, { onConflict: "telegram_user_id", ignoreDuplicates: true });
  const { data } = await db.from(T).select("*").eq("telegram_user_id", userId).maybeSingle();
  return data;
}
const setUser = (userId: number, v: Any) =>
  db.from(T).update({ ...v, updated_at: now().toISOString() }).eq("telegram_user_id", userId);

const sendIntro = (chat: number) =>
  send("sendMessage", { chat_id: chat, text: INTRO, reply_markup: introMarkup });
const sendPresentation = (chat: number) =>
  send("sendMessage", { chat_id: chat, text: PRESENTATION, parse_mode: "HTML", reply_markup: presentationMarkup() });

// ---------- captcha image ----------
const shuffle = <X>(a: X[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

function newChallenge() {
  const cats = shuffle(CATS.map((_, i) => i));
  const target = cats[0];
  const others = cats.slice(1);
  const k = 2 + rnd(3); // 2 à 4 bonnes cases
  const positions = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, k);
  let mask = 0;
  const bgs = shuffle(BGS);
  const tiles = Array.from({ length: 9 }, (_, i) => {
    const isTarget = positions.includes(i);
    if (isTarget) mask |= 1 << i;
    const cat = isTarget ? target : others[rnd(others.length)];
    const variants = CATS[cat][1];
    return {
      emoji: variants[rnd(variants.length)],
      bg: bgs[i],
      size: 90 + rnd(45),
      rot: rnd(41) - 20,
      dx: rnd(41) - 20,
      dy: rnd(41) - 20,
    };
  });
  return { label: CATS[target][0], tiles, mask };
}

async function renderPng(label: string, tiles: ReturnType<typeof newChallenge>["tiles"]) {
  const h = React.createElement;
  const el = h(
    "div",
    { style: { width: 600, height: 780, display: "flex", flexDirection: "column", background: "#ffffff", padding: 16 } },
    h(
      "div",
      { style: { display: "flex", flexDirection: "column", background: "#3b78e7", color: "#ffffff", padding: "22px 26px" } },
      h("div", { style: { fontSize: 26 } }, "Sélectionnez toutes les images avec des"),
      h("div", { style: { fontSize: 50, fontWeight: 700 } }, label),
      h("div", { style: { fontSize: 24 } }, "puis touchez Valider"),
    ),
    h(
      "div",
      { style: { display: "flex", flexWrap: "wrap", marginTop: 8, width: 568 } },
      ...tiles.map((t, i) =>
        h(
          "div",
          {
            key: String(i),
            style: {
              width: 185, height: 185, margin: 2, background: t.bg, display: "flex",
              alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden",
            },
          },
          h("div", {
            style: { display: "flex", fontSize: t.size, marginLeft: t.dx, marginTop: t.dy, transform: `rotate(${t.rot}deg)` },
          }, t.emoji),
          h("div", {
            style: {
              display: "flex", position: "absolute", top: 6, left: 6, background: "rgba(0,0,0,0.6)",
              color: "#ffffff", fontSize: 24, padding: "0 9px", borderRadius: 6,
            },
          }, String(i + 1)),
        )
      ),
    ),
  );
  const res = new ImageResponse(el, { width: 600, height: 780, emoji: "twemoji" });
  return new Uint8Array(await res.arrayBuffer());
}

function gridMarkup(nonce: string, selected: number) {
  const rows: Any[] = [0, 1, 2].map((r) =>
    [0, 1, 2].map((c) => {
      const i = r * 3 + c;
      return { text: selected & (1 << i) ? `✅ ${i + 1}` : `${i + 1}`, callback_data: `t:${nonce}:${i}` };
    })
  );
  rows.push([
    { text: "🔄 Autre image", callback_data: `r:${nonce}` },
    { text: "✔️ VALIDER", callback_data: `ok:${nonce}` },
  ]);
  return { inline_keyboard: rows };
}

async function tgForm(method: string, fields: Record<string, Any>, file: [string, Uint8Array]) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, typeof v === "string" ? v : JSON.stringify(v));
  fd.append(file[0], new Blob([file[1] as BlobPart], { type: "image/png" }), "captcha.png");
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: "POST", body: fd });
  const j = await r.json().catch(() => ({ ok: false, description: "réponse illisible" }));
  if (!j.ok) console.error(method, j.description);
  return j;
}

// Envoie un nouveau test (nouveau message photo), ou remplace l'image du message `editMid`.
async function challenge(userId: number, chat: number, editMid?: number, prefix = "") {
  const c = newChallenge();
  const nonce = hex(crypto.getRandomValues(new Uint8Array(4)));
  let png: Uint8Array;
  try {
    png = await renderPng(c.label, c.tiles);
  } catch (e) {
    console.error("rendu captcha", e instanceof Error ? e.message : "erreur");
    await send("sendMessage", { chat_id: chat, text: "Le test n'a pas pu se charger. Réessayez.", reply_markup: introMarkup });
    return;
  }
  const caption = `${prefix}🔐 Sélectionnez toutes les images avec des <b>${c.label}</b>, puis touchez <b>VALIDER</b>.`;
  const markup = gridMarkup(nonce, 0);
  let mid = editMid;
  if (editMid) {
    const j = await tgForm("editMessageMedia", {
      chat_id: String(chat), message_id: String(editMid),
      media: { type: "photo", media: "attach://img", caption, parse_mode: "HTML" }, reply_markup: markup,
    }, ["img", png]);
    if (!j.ok) mid = undefined;
  }
  if (!mid) {
    const j = await tgForm("sendPhoto", { chat_id: String(chat), caption, parse_mode: "HTML", reply_markup: markup }, ["photo", png]);
    mid = j.result?.message_id;
  }
  await setUser(userId, {
    captcha_mask: c.mask, captcha_selected: 0, captcha_nonce: nonce,
    captcha_expires_at: inMin(3), captcha_message_id: mid ?? null,
  });
}

// ---------- traitement ----------
async function onMessage(msg: Any) {
  if (msg.chat?.type !== "private" || !msg.from) return;
  const chat = msg.chat.id as number;
  const user = await getUser(msg.from.id, chat);
  const texte = String(msg.text ?? "").trim();

  if (!user?.verified_at) return void (await sendIntro(chat));
  if (/^\/(start|menu)(@\w+)?\b/.test(texte)) return void (await sendPresentation(chat));

  if (ADMIN_CHAT) {
    await send("forwardMessage", { chat_id: ADMIN_CHAT, from_chat_id: chat, message_id: msg.message_id });
    await send("sendMessage", { chat_id: chat, text: "✅ Message bien reçu ! Nous vous répondons sous 24 h ouvrées." });
  } else {
    await sendPresentation(chat);
  }
}

async function onCallback(cq: Any) {
  const data = String(cq.data ?? "");
  const chat = cq.message?.chat?.id as number;
  const mid = cq.message?.message_id as number;
  if (!chat || !mid || cq.message?.chat?.type !== "private") return void (await tg("answerCallbackQuery", { callback_query_id: cq.id }));
  const user = await getUser(cq.from.id, chat);
  const answer = (text?: string, alert = false) =>
    tg("answerCallbackQuery", { callback_query_id: cq.id, ...(text ? { text, show_alert: alert } : {}) });

  // Bouton VÉRIFICATION
  if (data === "v") {
    if (user?.verified_at) { await answer(); return void (await sendPresentation(chat)); }
    if (user?.locked_until && new Date(user.locked_until) > now()) {
      return void (await answer("Trop d'essais. Réessayez dans quelques minutes.", true));
    }
    await answer("Chargement du test…");
    if (user?.captcha_message_id) await tg("deleteMessage", { chat_id: chat, message_id: user.captcha_message_id });
    return void (await challenge(cq.from.id, chat));
  }

  // Captcha image : case cochée (t:), autre image (r:), validation (ok:)
  if (/^(t|r|ok):/.test(data)) {
    if (user?.verified_at) { await answer("Vous êtes déjà vérifié ✅"); return; }
    if (user?.locked_until && new Date(user.locked_until) > now()) {
      return void (await answer("Trop d'essais. Réessayez dans quelques minutes.", true));
    }
    const [kind, nonce, idx] = data.split(":");
    const valide = user?.captcha_nonce && nonce === user.captcha_nonce &&
      user.captcha_expires_at && new Date(user.captcha_expires_at) > now();
    if (!valide) {
      await answer("Ce test a expiré, voici une nouvelle image.");
      return void (await challenge(cq.from.id, chat, mid, "⏱ Le test précédent a expiré.\n\n"));
    }

    if (kind === "t") {
      const i = Number(idx);
      if (!(i >= 0 && i < 9)) return void (await answer());
      const selected = (user.captcha_selected ?? 0) ^ (1 << i);
      await setUser(cq.from.id, { captcha_selected: selected });
      await answer();
      return void (await tg("editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: gridMarkup(nonce, selected) }));
    }

    if (kind === "r") {
      await answer("Nouvelle image…");
      return void (await challenge(cq.from.id, chat, mid));
    }

    // kind === "ok"
    if ((user.captcha_selected ?? 0) === user.captcha_mask) {
      await setUser(cq.from.id, {
        verified_at: now().toISOString(), captcha_mask: null, captcha_selected: 0, captcha_nonce: null,
        captcha_expires_at: null, captcha_attempts: 0, locked_until: null, captcha_message_id: null,
      });
      await answer("Vérification réussie ✅");
      await tg("deleteMessage", { chat_id: chat, message_id: mid });
      await send("sendMessage", { chat_id: chat, text: "✅ Vérification réussie, bienvenue !" });
      return void (await sendPresentation(chat));
    }

    const essais = (user.captcha_attempts ?? 0) + 1;
    if (essais >= 5) {
      await setUser(cq.from.id, {
        captcha_attempts: 0, captcha_nonce: null, captcha_mask: null, captcha_selected: 0,
        captcha_message_id: null, locked_until: inMin(10),
      });
      await answer("Trop d'essais. Réessayez dans 10 minutes.", true);
      await tg("deleteMessage", { chat_id: chat, message_id: mid });
      return void (await send("sendMessage", { chat_id: chat, text: "❌ Trop d'essais. Réessayez dans 10 minutes.\n\n" + INTRO, reply_markup: introMarkup }));
    }
    await setUser(cq.from.id, { captcha_attempts: essais });
    await answer("Ce n'est pas tout à fait ça, réessayez.");
    return void (await challenge(cq.from.id, chat, mid, "❌ Ce n'est pas tout à fait ça, réessayez.\n\n"));
  }

  // Tous les autres boutons : réservés aux utilisateurs vérifiés
  if (!user?.verified_at) {
    await answer("Validez d'abord la vérification ✅", true);
    return void (await sendIntro(chat));
  }
  await answer();
  if (data === "menu") return void (await sendPresentation(chat));
  if (SECTIONS[data]) {
    await send("sendMessage", { chat_id: chat, text: SECTIONS[data], parse_mode: "HTML", reply_markup: retour });
  }
}

/* V209 : le bot partagé des alertes commerçants peut être CE bot (même jeton). Telegram n'envoie les messages qu'à une
   seule adresse : on transmet à telegram-link (gestion des commandes) ce qui le concerne — boutons des alertes
   (« Voir et traiter », filtres, étapes), code de liaison /start, et tout message d'un commerçant déjà lié.
   La transmission est signée avec la même empreinte que celle attendue par telegram-link. */
const GESTION_BOUTON = /^(?:[osxb]:[0-9a-f-]{36}(?::[cpelan])?|f:[tncpe]:\d{1,3}|[lhjr])$/i;
// V211 : boutons de la vitrine d'une boutique (même motif que telegram-link/vitrine.ts).
const BOUTON_VITRINE = /^(?:v[tp]:[0-9a-f-]{36}(?::\d)?|vl|vm|kx|kv:[0-9a-f-]{36}:[01]|vb:[a-z0-9][a-z0-9-]{1,48})$/;
async function relaisExiste(chat: string, id: number) {
  const { data } = await db.from("platform_bot_relais").select("id").eq("bot_key", "shared").eq("marchand_chat", chat).eq("marchand_message_id", id).limit(1);
  return !!(data && data.length);
}
async function pourGestion(update: Any): Promise<boolean> {
  const partage = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "", cle = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
  if (!partage || partage !== TOKEN || cle.length < 16) return false;
  let viser = false;
  if (update.callback_query) viser = GESTION_BOUTON.test(String(update.callback_query.data ?? "")) || BOUTON_VITRINE.test(String(update.callback_query.data ?? ""));
  else if (update.message) {
    const m = update.message, texte = String(m.text ?? "").trim(), chat = String(m.chat?.id ?? "");
    const prive = m.chat?.type === "private";
    // V211 : « /start » seul : le client revient à la présentation ShopTavitrine (plus de boutique active).
    if (prive && /^\/start(?:@\w+)?$/.test(texte) && /^\d{4,20}$/.test(String(m.from?.id ?? ""))) {
      await db.from("platform_bot_sessions").update({ boutique_id: null, etape: null, commande_id: null, maj_le: now().toISOString() }).eq("bot_key", "shared").eq("telegram_user_id", m.from.id);
    }
    if (/^\/start(?:@\w+)?\s+[A-Fa-f0-9]{10}$/.test(texte)) viser = true;
    // V211 : lien d'une boutique (t.me/<bot>?start=b_<boutique>) → sa vitrine.
    else if (/^\/start(?:@\w+)?\s+b_[a-z0-9][a-z0-9-]{1,48}$/.test(texte)) viser = true;
    // V211 : vérification d'identité guidée (lien « Vérifier dans le bot » de la page de commande).
    else if (/^\/start(?:@\w+)?\s+v_[A-Z0-9]{6,12}_[a-z0-9][a-z0-9-]{1,48}$/.test(texte)) viser = true;
    // V213 : « Activer le suivi Telegram » après une commande (relie la commande à ce compte).
    else if (/^\/start(?:@\w+)?\s+s_[A-Z0-9]{6,12}_[a-z0-9][a-z0-9-]{1,48}$/.test(texte)) viser = true;
    // V211 : réponse d'un commerçant à un message de client relayé.
    else if (prive && m.reply_to_message?.message_id && await relaisExiste(chat, m.reply_to_message.message_id)) viser = true;
    // V210 : client venu du bouton « Trouver mon ID » d'une boutique : le bot de gestion lui donne son identifiant.
    else if (/^\/start(?:@\w+)?\s+id(?:_[a-z0-9][a-z0-9-]{1,48})?$/.test(texte)) viser = true;
    else if (/^-?\d{4,20}$/.test(chat)) {
      const { data } = await db.from("platform_boutiques").select("id").eq("telegram_chat_id", chat).eq("telegram_mode", "shared").limit(1);
      viser = !!(data && data.length);
    }
    // V211 : client qui a ouvert une boutique dans le bot : ses messages libres partent chez cette boutique.
    if (!viser && prive && !texte.startsWith("/") && /^\d{4,20}$/.test(chat)) {
      const { data: s } = await db.from("platform_bot_sessions").select("boutique_id,maj_le").eq("bot_key", "shared").eq("telegram_user_id", chat).maybeSingle();
      viser = !!s?.boutique_id && Date.now() - new Date(s.maj_le).getTime() < 30 * 864e5;
    }
  }
  if (!viser) return false;
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-link`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": await sha256("webhook:" + cle) },
      body: JSON.stringify(update),
    });
    return r.ok;
  } catch { return false; }
}

async function setup(key: string) {
  if (!SECRET || !equal(key, SECRET)) return new Response("refusé", { status: 401 });
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/shopvitrine-bot`;
  const webhook = await tg("setWebhook", {
    url,
    secret_token: await sha256("webhook:" + SECRET),
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
  const commands = await tg("setMyCommands", { commands: [{ command: "start", description: "Démarrer" }, { command: "menu", description: "Afficher le menu" }] });
  return new Response(JSON.stringify({ webhook, commands }, null, 2), { headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (!TOKEN || SECRET.length < 16) return new Response("non configuré", { status: 503 });
  const u = new URL(req.url);
  if (req.method === "GET" && u.searchParams.has("setup")) return await setup(u.searchParams.get("setup") ?? "");
  // Aperçu d'un test (protégé par la clé) : ?preview=<SHOPVITRINE_WEBHOOK_SECRET>
  if (req.method === "GET" && u.searchParams.has("preview")) {
    if (!equal(u.searchParams.get("preview") ?? "", SECRET)) return new Response("refusé", { status: 401 });
    const c = newChallenge();
    return new Response((await renderPng(c.label, c.tiles)) as BodyInit, { headers: { "Content-Type": "image/png" } });
  }
  if (req.method !== "POST") return new Response("ok");

  const recu = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!equal(recu, await sha256("webhook:" + SECRET))) return new Response("refusé", { status: 401 });

  try {
    const update = await req.json();
    if (await pourGestion(update)) return new Response("ok");
    if (update.message) await onMessage(update.message);
    else if (update.callback_query) await onCallback(update.callback_query);
  } catch (e) {
    console.error("shopvitrine-bot", e instanceof Error ? e.message : "erreur");
  }
  return new Response("ok");
});
