// V246 : garde d'entrée du bot propre d'une boutique : captcha, puis « rejoindre le canal », avant la vitrine.
// Logique pure (aucune dépendance) : le stockage et Telegram sont fournis par l'appelant, ce qui permet de la tester seule.
// Règles :
//  - le captcha est un calcul simple à 4 boutons ; 3 erreurs = pause de 10 minutes ; un défi vaut 5 minutes ;
//  - une fois validé, le captcha est acquis pour ce client ;
//  - l'appartenance au canal est vérifiée à chaque entrée et à chaque appui sur « J'ai rejoint » ;
//  - si Telegram ne permet pas de vérifier, l'accès reste bloqué et le client reçoit une explication exploitable.
// deno-lint-ignore no-explicit-any
type Any = any;

export type Garde = { captcha: boolean; canal: string; lien: string };
export type Etat = {
  captcha_ok_le: string | null; canal_ok_le: string | null; reponse: string | null;
  expire_le: string | null; essais: number; bloque_jusqua: string | null;
};
export type Action = { type: "entree" } | { type: "bouton"; data: string };
export type Deps = {
  tg: (method: string, body: Any) => Promise<Any>;
  chat: string; userId: string;
  lire: () => Promise<Etat>;
  ecrire: (patch: Partial<Etat>) => Promise<void>;
  maintenant: () => number;
  hasard: (max: number) => number; // entier dans [0, max)
};
export type Resultat = { bloque: boolean; valide: boolean }; // valide = vient d'être accepté via un bouton

const DEFI_MS = 5 * 60_000, PAUSE_MS = 10 * 60_000, ESSAIS_MAX = 3;
const RE_CANAL = /^(@[A-Za-z][A-Za-z0-9_]{4,31}|-100[0-9]{5,16})$/;
const RE_LIEN = /^https:\/\/t\.me\/(\+|joinchat\/)?[A-Za-z0-9_-]{5,64}$/;

export function lireGarde(brut: unknown): Garde {
  const o: Any = brut && typeof brut === "object" && !Array.isArray(brut) ? brut : {};
  const canal = typeof o.canal === "string" && RE_CANAL.test(o.canal.trim()) ? o.canal.trim() : "";
  const lien = typeof o.lien === "string" && RE_LIEN.test(o.lien.trim()) ? o.lien.trim() : "";
  return { captcha: o.captcha === true, canal, lien };
}
export const gardeActive = (g: Garde) => g.captcha || !!g.canal;
export function validerGarde(brut: unknown): { ok: true; garde: Garde } | { ok: false; erreur: string } {
  const o: Any = brut && typeof brut === "object" && !Array.isArray(brut) ? brut : {};
  const canal = String(o.canal ?? "").trim(), lien = String(o.lien ?? "").trim();
  if (canal && !RE_CANAL.test(canal)) return { ok: false, erreur: "Canal invalide : indiquez @nomducanal (ou son identifiant -100…)." };
  if (lien && !RE_LIEN.test(lien)) return { ok: false, erreur: "Lien d'invitation invalide : il doit commencer par https://t.me/." };
  if (canal && /^-100/.test(canal) && !lien) return { ok: false, erreur: "Pour un canal privé, collez aussi son lien d'invitation https://t.me/+…" };
  return { ok: true, garde: { captcha: o.captcha === true, canal, lien: canal ? lien : "" } };
}
export const lienCanal = (g: Garde) => g.lien || (g.canal.startsWith("@") ? `https://t.me/${g.canal.slice(1)}` : "");

function melanger<T>(a: T[], hasard: (n: number) => number): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) { const j = hasard(i + 1); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
async function envoyerDefi(d: Deps, intro: string) {
  const a = 2 + d.hasard(8), b = 2 + d.hasard(8), bonne = a + b;
  const choix = new Set<number>([bonne]);
  while (choix.size < 4) { const x = bonne + d.hasard(9) - 4; if (x !== bonne && x > 0) choix.add(x); }
  await d.ecrire({ reponse: String(bonne), expire_le: new Date(d.maintenant() + DEFI_MS).toISOString() });
  await d.tg("sendMessage", {
    chat_id: d.chat, parse_mode: "HTML",
    text: `${intro}🤖 <b>Vérification rapide</b>\nCombien font <b>${a} + ${b}</b> ?`,
    reply_markup: { inline_keyboard: [melanger([...choix], d.hasard).map((n) => ({ text: String(n), callback_data: `g:c:${n}` }))] },
  });
}
async function inviterCanal(d: Deps, g: Garde, intro = "") {
  const url = lienCanal(g);
  const rangs: Any[][] = [];
  if (url) rangs.push([{ text: "📢 Rejoindre le canal", url }]);
  // Le bouton de confirmation rouvre le bot avec un /start dédié :
  // l'entrée repasse dans gardeBot, qui revérifie l'adhésion avant d'ouvrir la vitrine.
  const me = await d.tg("getMe", {});
  const username = me?.ok && /^[A-Za-z0-9_]{5,32}$/.test(String(me.result?.username ?? ""))
    ? String(me.result.username) : "";
  if (username) rangs.push([{ text: "✅ J'ai rejoint", url: `https://t.me/${username}?start=retour_canal` }]);
  else rangs.push([{ text: "✅ J'ai rejoint", callback_data: "g:j" }]);
  await d.tg("sendMessage", {
    chat_id: d.chat, parse_mode: "HTML",
    text: `${intro}📢 <b>Dernière étape</b>\nRejoignez notre canal, puis touchez « J'ai rejoint » pour revenir au bot. Votre accès sera vérifié automatiquement.`,
    reply_markup: { inline_keyboard: rangs },
  });
}
// true = membre ; false = pas membre ; null = vérification impossible.
async function estMembre(d: Deps, g: Garde): Promise<boolean | null> {
  const r = await d.tg("getChatMember", { chat_id: g.canal, user_id: Number(d.userId) });
  if (!r?.ok) { console.error("garde getChatMember", String(r?.description ?? "").slice(0, 120)); return null; }
  const s = String(r.result?.status ?? "");
  return ["creator", "administrator", "member"].includes(s) || (s === "restricted" && r.result?.is_member === true);
}

export async function appliquerGarde(d: Deps, g: Garde, action: Action): Promise<Resultat> {
  if (!gardeActive(g)) return { bloque: false, valide: false };
  const maintenant = d.maintenant();
  let etat = await d.lire();
  const bouton = action.type === "bouton" ? action.data : "";
  let valide = false;

  if (etat.bloque_jusqua && Date.parse(etat.bloque_jusqua) > maintenant) {
    const min = Math.max(1, Math.ceil((Date.parse(etat.bloque_jusqua) - maintenant) / 60_000));
    await d.tg("sendMessage", { chat_id: d.chat, text: `⏳ Trop d'essais. Réessayez dans ${min} min.` });
    return { bloque: true, valide: false };
  }

  if (g.captcha && !etat.captcha_ok_le) {
    const rep = /^g:c:(\d{1,3})$/.exec(bouton);
    if (!rep) { await envoyerDefi(d, ""); return { bloque: true, valide: false }; }
    const defiValide = !!etat.reponse && !!etat.expire_le && Date.parse(etat.expire_le) > maintenant;
    if (defiValide && rep[1] === etat.reponse) {
      await d.ecrire({ captcha_ok_le: new Date(maintenant).toISOString(), reponse: null, expire_le: null, essais: 0 });
      etat = { ...etat, captcha_ok_le: new Date(maintenant).toISOString() };
      valide = true;
    } else {
      const essais = (etat.essais ?? 0) + 1;
      if (essais >= ESSAIS_MAX) {
        await d.ecrire({ essais: 0, reponse: null, expire_le: null, bloque_jusqua: new Date(maintenant + PAUSE_MS).toISOString() });
        await d.tg("sendMessage", { chat_id: d.chat, text: "❌ Trop d'erreurs. Réessayez dans 10 min." });
        return { bloque: true, valide: false };
      }
      await d.ecrire({ essais });
      await envoyerDefi(d, defiValide ? "❌ Mauvaise réponse, essayez encore.\n\n" : "⌛ Ce défi a expiré, en voici un nouveau.\n\n");
      return { bloque: true, valide: false };
    }
  }

  if (g.canal) {
    // Ne jamais se fier à une ancienne validation : le client peut avoir quitté le canal depuis.
    const membre = await estMembre(d, g);
    if (membre === false) {
      await inviterCanal(d, g, bouton === "g:j" ? "🙁 Nous ne vous voyons pas encore dans le canal.\\n\\n" : valide ? "✅ Vérification réussie.\\n\\n" : "");
      return { bloque: true, valide: false };
    }
    if (membre === null) {
      await inviterCanal(
        d, g,
        "⚠️ Vérification impossible pour le moment. Le bot de la boutique doit être administrateur du canal pour contrôler l'abonnement. Prévenez la boutique, puis réessayez.\\n\\n",
      );
      return { bloque: true, valide: false };
    }
    await d.ecrire({ canal_ok_le: new Date(maintenant).toISOString() });
    if (bouton) valide = true;
  }
  return { bloque: false, valide: valide && !!bouton };
}

// Stockage Supabase (table platform_telegram_garde), une ligne par client et par boutique.
export function stockSupabase(db: Any, boutiqueId: string, userId: string): Pick<Deps, "lire" | "ecrire"> {
  return {
    async lire() {
      const { data } = await db.from("platform_telegram_garde").select("captcha_ok_le,canal_ok_le,reponse,expire_le,essais,bloque_jusqua")
        .eq("boutique_id", boutiqueId).eq("telegram_id", userId).maybeSingle();
      return { captcha_ok_le: null, canal_ok_le: null, reponse: null, expire_le: null, essais: 0, bloque_jusqua: null, ...(data ?? {}) };
    },
    async ecrire(patch) {
      const { error } = await db.from("platform_telegram_garde").upsert(
        { boutique_id: boutiqueId, telegram_id: userId, ...patch, maj_le: new Date().toISOString() }, { onConflict: "boutique_id,telegram_id" });
      if (error) throw error;
    },
  };
}
