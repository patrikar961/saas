// ShopTaVitrine — BOT PARTAGÉ de la plateforme : liaison du commerçant + gestion des commandes.
// Commerçant : « /start CODE » pour lier, puis « /commandes » pour suivre et faire avancer.
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_SHARED_TOKEN, TELEGRAM_WEBHOOK_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
type Any = any;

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
  return j;
}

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
async function messageClient(db: Any, boutiqueId: string, statut: string, mode: unknown) {
  if (statut === "confirmee") {
    const { data: reg } = await db.from("tenant_settings").select("donnees").eq("boutique_id", boutiqueId).maybeSingle();
    const d = isObj(reg?.donnees) ? reg!.donnees as Record<string, unknown> : {};
    let v = typeof d.vocabulaire === "string" ? d.vocabulaire : "auto";
    if (v !== "standard" && !CONFIRMATION_METIER[v]) {
      v = VOCABULAIRE_METIER[isObj(d.infos) ? String(d.infos.secteur ?? "") : ""] ?? "standard";
    }
    if (CONFIRMATION_METIER[v]) return CONFIRMATION_METIER[v];
  }
  return (ETAPES_MODE[String(mode)] ?? {})[statut] ?? ETAPES_CLIENT[statut];
}

// Boutiques que CE chat a le droit de gérer. Toujours relu en base : rien n'est cru venant du bouton.
async function mesBoutiques(db: Any, chat: string): Promise<{ id: string; nom: string; slug: string }[]> {
  const { data, error } = await db.from("platform_boutiques").select("id,nom,slug")
    .eq("telegram_chat_id", chat).eq("telegram_mode", "shared").eq("telegram_shared_allowed", true)
    .eq("statut", "active").eq("central_runtime_status", "ready");
  if (error) throw error;
  // V187 : la gestion par le bot fait partie de la formule Complète.
  const gardees = [];
  for (const b of data ?? []) {
    const { data: offre } = await db.rpc("platform_offre_v187", { p_boutique_id: b.id });
    if (offre === "complete") gardees.push(b);
  }
  return gardees;
}

async function liste(db: Any, token: string, chat: string) {
  const boutiques = await mesBoutiques(db, chat);
  if (!boutiques.length) return await envoyer(token, chat, "Aucune boutique ouverte n'est liée à ce compte Telegram.");
  const { data, error } = await db.from("tenant_orders").select("id,boutique_id,ref,statut,totaux,cree_le")
    .in("boutique_id", boutiques.map((b) => b.id)).in("statut", ["en_cours", "confirmee", "preparee", "expediee"])
    .order("cree_le", { ascending: false }).limit(10);
  if (error) throw error;
  const rafraichir = [{ text: "🔄 Actualiser", callback_data: "l" }];
  if (!data?.length) return await envoyer(token, chat, "👍 Aucune commande en attente.", [rafraichir]);
  const triees = [...data].sort((a: Any, b: Any) => PARCOURS.indexOf(a.statut) - PARCOURS.indexOf(b.statut));
  const resume = ["en_cours", "confirmee", "preparee", "expediee"]
    .map((st) => [st, data.filter((o: Any) => o.statut === st).length] as const)
    .filter(([, n]) => n > 0).map(([st, n]) => `${LIBELLE[st]} : <b>${n}</b>`).join("\n");
  const rows = triees.map((o: Any) => [{ text: `${LIBELLE[o.statut]} · ${o.ref} · ${eur(o.totaux?.total)}`, callback_data: `o:${o.id}` }]);
  return await envoyer(token, chat, `📋 <b>Commandes en cours</b>\n\n${resume}\n\nTouchez une commande.`, [...rows, rafraichir]);
}

const BOUTON = "📋 Mes commandes";
// Installe le bouton fixe sous la zone de saisie et l'entrée du menu, pour ce seul commerçant (pas pour les clients).
async function installerBouton(token: string, chat: string, texte: string) {
  await tg(token, "setMyCommands", {
    commands: [{ command: "commandes", description: "Mes commandes" }], scope: { type: "chat", chat_id: chat },
  });
  const corps = (style?: string) => ({
    chat_id: chat, text: texte, parse_mode: "HTML",
    reply_markup: { keyboard: [[{ text: BOUTON, ...(style ? { style } : {}) }]], resize_keyboard: true, is_persistent: true },
  });
  const j = await tg(token, "sendMessage", corps("primary"));
  if (!j.ok) await tg(token, "sendMessage", corps());
}

async function trouver(db: Any, chat: string, id: string) {
  const boutiques = await mesBoutiques(db, chat);
  if (!boutiques.length) return null;
  const { data, error } = await db.from("tenant_orders").select("id,boutique_id,ref,statut,client,lignes,totaux")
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

async function fiche(db: Any, token: string, chat: string, id: string, info = "", whatsapp: string | null = null) {
  const o = await trouver(db, chat, id);
  if (!o) return await envoyer(token, chat, "Commande introuvable.");
  const c = isObj(o.client) ? o.client as Record<string, unknown> : {};
  const articles = (Array.isArray(o.lignes) ? o.lignes : []).map((l: Any) =>
    `• ${Number(l.qte) || 0} × ${esc(court(l.nom, 120))}${l.option_nom ? ` (${esc(court(l.option_nom, 80))})` : ""}`).join("\n");
  const suivi = PARCOURS.includes(o.statut) ? PICTOS.map((p, i) => (i <= PARCOURS.indexOf(o.statut) ? p : "▫️")).join(" ") : "";
  const bloc = (...lignes: unknown[]) => lignes.filter(Boolean).join("\n");
  const texte = [
    bloc(`🧾 <b>Commande ${esc(o.ref)}</b> — ${esc(o.boutique)}`, `Statut : <b>${LIBELLE[o.statut] ?? esc(o.statut)}</b>`, suivi),
    bloc("<b>Client</b>", `👤 ${esc(court(c.nom, 80))}`, `📞 ${esc(court(c.tel, 30))}`,
      c.adresse ? `📍 ${esc([c.adresse, c.code_postal, c.ville].filter(Boolean).join(" "))}` : "",
      c.note ? `📝 ${esc(court(c.note, 400))}` : ""),
    bloc("<b>Articles</b>", articles, `💶 <b>Total : ${eur((o.totaux as Any)?.total)}</b>`),
    c.verification === "a_faire" ? "🪪 Identité à vérifier dans le tableau de bord avant confirmation." : "",
    info,
  ].filter(Boolean).join("\n\n");
  const rows: Any[] = [];
  if (whatsapp) rows.push([{ text: "💬 Prévenir sur WhatsApp", url: whatsapp }]);
  if (SUIVANT[o.statut]) {
    const [code, libelle] = SUIVANT[o.statut];
    rows.push([{ text: SUIVANT_MODE[String(c.mode)]?.[o.statut] ?? libelle, callback_data: `s:${o.id}:${code}`, style: "success" }]);
  }
  const avant = RETOUR[o.statut];
  if (avant) {
    const code = Object.keys(CODES_RETOUR).find((k) => CODES_RETOUR[k] === avant);
    rows.push([{ text: `↩️ Revenir à : ${LIBELLE[avant]}`, callback_data: `b:${o.id}:${code}`, style: "danger" }]);
  }
  rows.push([
    ...(SUIVANT[o.statut] ? [{ text: "❌ Annuler", callback_data: `x:${o.id}` }] : []),
    { text: "📋 Mes commandes", callback_data: "l" },
  ]);
  return await envoyer(token, chat, texte, rows);
}

async function changer(db: Any, token: string, chat: string, id: string, statut: string) {
  const avant = await trouver(db, chat, id);
  if (!avant) return await envoyer(token, chat, "Commande introuvable.");
  if (avant.statut === statut) return await fiche(db, token, chat, id); // double appui : rien à refaire
  if (avant.client?.verification === "a_faire" && statut !== "annulee") {
    return await envoyer(token, chat, "🪪 Nouveau client : vérifiez d'abord son identité dans le tableau de bord.");
  }
  const { data: r, error } = await db.rpc("tenant_business_order_set_status_atomic_v99", {
    p_boutique_id: avant.boutique_id, p_order_id: id, p_new_status: statut,
  });
  if (error) {
    if (String(error.message).includes("payment_required")) {
      return await envoyer(token, chat, "💶 Paiement non reçu : validez-le d'abord dans le tableau de bord.");
    }
    throw error;
  }
  if (!r?.item) {
    await envoyer(token, chat, "Ce changement n'est plus possible. Voici l'état actuel.");
    return await fiche(db, token, chat, id);
  }
  return await prevenir(db, token, chat, avant, statut, await messageClient(db, avant.boutique_id, statut, avant.client?.mode));
}

async function reculer(db: Any, token: string, chat: string, id: string, statut: string) {
  const avant = await trouver(db, chat, id);
  if (!avant) return await envoyer(token, chat, "Commande introuvable.");
  if (avant.statut === statut) return await fiche(db, token, chat, id); // double appui
  if (RETOUR[avant.statut] !== statut) {
    return await fiche(db, token, chat, id, "Ce retour n'est plus possible. Voici l'état actuel.");
  }
  // La condition sur l'ancien statut empêche d'écraser un changement fait au même moment ailleurs.
  const { data, error } = await db.from("tenant_orders").update({ statut, maj_le: new Date().toISOString() })
    .eq("boutique_id", avant.boutique_id).eq("id", id).eq("statut", avant.statut).select("id").maybeSingle();
  if (error) throw error;
  if (!data) return await fiche(db, token, chat, id, "La commande a changé entre-temps. Voici l'état actuel.");
  return await prevenir(db, token, chat, avant, statut, CORRECTION_CLIENT[statut]);
}

// Prévient le client et dit au commerçant si le message est réellement parti.
async function prevenir(db: Any, token: string, chat: string, commande: Any, statut: string, titre: string) {
  const c = commande.client ?? {};
  const texte = `${titre}\nCommande ${commande.ref}`;
  let parti = false;
  if (c.contact_canal === "telegram" && /^[1-9][0-9]{4,19}$/.test(String(c.contact_valeur ?? ""))) {
    // Une notification refusée ne doit pas faire échouer le changement déjà enregistré.
    // V184 : bouton « Suivre ma commande » sous le message du client (sauf commande livrée ou annulée).
    const suivi = ["livree", "annulee"].includes(statut) ? null : lienSuivi(commande.slug, commande.ref);
    const r = await envoyer(token, String(c.contact_valeur), `${titre}\nCommande <code>${esc(commande.ref)}</code>`,
      suivi ? [[{ text: "📦 Suivre ma commande", url: suivi }]] : undefined);
    // Si le bouton est refusé, le message part quand même, sans bouton.
    parti = !!r.ok || (!!suivi && !!(await envoyer(token, String(c.contact_valeur), `${titre}\nCommande <code>${esc(commande.ref)}</code>`)).ok);
  }
  const whatsapp = !parti && c.contact_canal === "whatsapp" ? lienWhatsApp(c.tel, texte) : null;
  const info = parti ? "📨 Client prévenu sur Telegram."
    : whatsapp ? "⚠️ Client pas encore prévenu : touchez le bouton WhatsApp puis Envoyer."
    : "⚠️ Client non prévenu automatiquement : contactez-le au numéro ci-dessus.";
  return await fiche(db, token, chat, commande.id, info, whatsapp);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok();
  const token = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "";
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
  if (!token || secret.length < 16) return new Response("non configuré", { status: 503 });
  // Telegram n'accepte que [A-Za-z0-9_-] : on lui transmet une empreinte de la clé ; l'ancienne forme reste acceptée.
  const recu = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  const empreinte = await sha256("webhook:" + secret);
  if (!equal(recu, empreinte) && !equal(recu, secret)) return new Response("refusé", { status: 401 });
  const base = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const update = await req.json();

    const cq = update?.callback_query;
    if (cq) {
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      const chat = String(cq.message?.chat?.id ?? "");
      // Gestion uniquement en conversation privée : dans un groupe, n'importe quel membre pourrait appuyer.
      if (cq.message?.chat?.type !== "private" || String(cq.from?.id) !== chat) return ok();
      const data = String(cq.data ?? "");
      const m = /^([osxb]):([0-9a-f-]{36})(?::([cpelan]))?$/i.exec(data);
      if (data === "l") await liste(base(), token, chat);
      else if (m?.[1] === "o") await fiche(base(), token, chat, m[2]);
      else if (m?.[1] === "x") {
        await envoyer(token, chat, "Confirmer l'annulation ? Elle est définitive.", [
          [{ text: "❌ Oui, annuler", callback_data: `s:${m[2]}:a` }],
          [{ text: "⬅️ Non, revenir", callback_data: `o:${m[2]}` }],
        ]);
      } else if (m?.[1] === "s" && CODES[m[3] ?? ""]) await changer(base(), token, chat, m[2], CODES[m[3]!]);
      else if (m?.[1] === "b" && CODES_RETOUR[m[3] ?? ""]) await reculer(base(), token, chat, m[2], CODES_RETOUR[m[3]!]);
      return ok();
    }

    const msg = update?.message;
    const chat = String(msg?.chat?.id ?? "");
    const texte = String(msg?.text ?? "").trim();
    if (!/^-?[0-9]{4,20}$/.test(chat)) return ok();
    const m = /^\/start(?:@\w+)?\s+([A-Fa-f0-9]{10})$/.exec(texte);
    if (!m) {
      if (texte === BOUTON || /^\/commandes(@\w+)?$/.test(texte)) {
        if (msg.chat?.type !== "private") {
          await envoyer(token, chat, "La gestion des commandes se fait en conversation privée avec le bot.");
          return ok();
        }
        // Demande à Telegram d'envoyer aussi les appuis sur les boutons (sans effet si déjà réglé).
        const w = await tg(token, "setWebhook", {
          url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-link`,
          secret_token: empreinte, allowed_updates: ["message", "callback_query"],
        });
        if (!w.ok) console.error("setWebhook", w.description);
        const db = base();
        if (texte !== BOUTON && (await mesBoutiques(db, chat)).length) {
          await installerBouton(token, chat, "👇 Le bouton <b>Mes commandes</b> reste en bas de l'écran.");
        }
        await liste(db, token, chat);
      } else if (texte.startsWith("/start")) {
        if (msg.chat?.type === "private" && (await mesBoutiques(base(), chat)).length) {
          await installerBouton(token, chat, "Bonjour 👋 Touchez <b>Mes commandes</b> en bas de l'écran.");
          return ok();
        }
        await envoyer(token, chat, "Bonjour 👋 Pour lier votre boutique, copiez le code affiché dans votre tableau de bord et envoyez-le ici : /start VOTRE_CODE\n\nBoutique déjà liée ? Envoyez /commandes");
      }
      return ok();
    }
    const db = base();
    const hash = await sha256(m[1].toUpperCase());
    // Consommation atomique : un code ne sert qu'une fois, et seulement avant son expiration.
    const { data: lien } = await db.from("platform_telegram_links").update({ used_at: new Date().toISOString() })
      .eq("code_hash", hash).is("used_at", null).gt("expires_at", new Date().toISOString()).select("boutique_id").maybeSingle();
    if (!lien) { await envoyer(token, chat, "Ce code est invalide ou expiré. Générez-en un nouveau dans votre tableau de bord."); return ok(); }
    const { data: b } = await db.from("platform_boutiques").update({ telegram_chat_id: chat, telegram_mode: "shared" })
      .eq("id", lien.boutique_id).eq("telegram_shared_allowed", true).select("nom").maybeSingle();
    const liee = b ? `✅ Boutique « ${esc(b.nom)} » liée. Vous recevrez ici les nouvelles commandes.` : "";
    if (b && msg.chat?.type === "private") await installerBouton(token, chat, `${liee}\nPour les gérer, touchez <b>Mes commandes</b>.`);
    else await envoyer(token, chat, liee || "Liaison impossible pour cette boutique.");
  } catch (e) { console.error("telegram-link", e instanceof Error ? e.message : "erreur"); }
  return ok();
});
