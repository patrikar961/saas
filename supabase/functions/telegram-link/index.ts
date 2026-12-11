// CORNER69 V122 — liaison d'un commerçant au BOT PARTAGÉ de la plateforme.
// Telegram appelle cette fonction (webhook du bot partagé). Le commerçant envoie « /start CODE » au bot.
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_SHARED_TOKEN, TELEGRAM_WEBHOOK_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";

const ok = () => new Response("ok", { status: 200 });
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (v: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
const equal = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
async function repondre(token: string, chat: string, text: string) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text }),
  }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok();
  const token = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "";
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
  if (!token || secret.length < 16) return new Response("non configuré", { status: 503 });
  // V163 : Telegram n'accepte que [A-Za-z0-9_-] dans la clé du webhook. On lui transmet donc une empreinte
  // (SHA-256 hexadécimal) de la clé enregistrée ; l'ancienne forme brute reste acceptée.
  const recu = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!equal(recu, await sha256("webhook:" + secret)) && !equal(recu, secret)) return new Response("refusé", { status: 401 });
  try {
    const update = await req.json();
    const msg = update?.message;
    const chat = String(msg?.chat?.id ?? "");
    const texte = String(msg?.text ?? "").trim();
    if (!/^-?[0-9]{4,20}$/.test(chat)) return ok();
    const m = /^\/start(?:@\w+)?\s+([A-Fa-f0-9]{10})$/.exec(texte);
    if (!m) {
      if (texte.startsWith("/start")) await repondre(token, chat, "Bonjour 👋 Pour lier votre boutique, copiez le code affiché dans votre tableau de bord et envoyez-le ici : /start VOTRE_CODE");
      return ok();
    }
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const hash = await sha256(m[1].toUpperCase());
    // Consommation atomique : un code ne sert qu'une fois, et seulement avant son expiration.
    const { data: lien } = await db.from("platform_telegram_links").update({ used_at: new Date().toISOString() })
      .eq("code_hash", hash).is("used_at", null).gt("expires_at", new Date().toISOString()).select("boutique_id").maybeSingle();
    if (!lien) { await repondre(token, chat, "Ce code est invalide ou expiré. Générez-en un nouveau dans votre tableau de bord."); return ok(); }
    const { data: b } = await db.from("platform_boutiques").update({ telegram_chat_id: chat, telegram_mode: "shared" })
      .eq("id", lien.boutique_id).eq("telegram_shared_allowed", true).select("nom").maybeSingle();
    await repondre(token, chat, b ? `✅ Boutique « ${b.nom} » liée. Vous recevrez ici les nouvelles commandes.` : "Liaison impossible pour cette boutique.");
  } catch (e) { console.error("telegram-link", e instanceof Error ? e.message : "erreur"); }
  return ok();
});
