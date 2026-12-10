// CORNER69 V122 — envoi Telegram par boutique (bot propre ou bot de la plateforme).
// Ne lève jamais d'exception vers l'appelant : une notification ne doit pas faire échouer une commande.
const b64d = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));

async function decryptToken(cipher: string, iv: string): Promise<string> {
  const raw = b64d(Deno.env.get("PLATFORM_ENCRYPTION_KEY") ?? "");
  if (raw.length !== 32) throw new Error("PLATFORM_ENCRYPTION_KEY invalide");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(iv) }, key, b64d(cipher)));
}

// deno-lint-ignore no-explicit-any
export async function resolveBot(db: any, boutiqueId: string): Promise<{ token: string; chat: string } | null> {
  const { data: b } = await db.from("platform_boutiques")
    .select("telegram_mode,telegram_active,telegram_chat_id,telegram_token_cipher,telegram_token_iv,telegram_shared_allowed")
    .eq("id", boutiqueId).maybeSingle();
  if (!b) return null;
  const chat = String(b.telegram_chat_id ?? "").trim();
  if (b.telegram_mode === "own" && b.telegram_active && b.telegram_token_cipher && b.telegram_token_iv) {
    try { return { token: await decryptToken(b.telegram_token_cipher, b.telegram_token_iv), chat }; } catch { return null; }
  }
  const shared = Deno.env.get("TELEGRAM_SHARED_TOKEN") ?? "";
  if (b.telegram_mode === "shared" && b.telegram_shared_allowed && shared) return { token: shared, chat };
  return null;
}

export async function sendTelegram(token: string, chatId: string, text: string): Promise<boolean> {
  if (!token || !/^-?\d{4,20}$/.test(chatId)) return false;
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 4000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: stop.signal,
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 3500), parse_mode: "HTML", disable_web_page_preview: true }),
    });
    return r.ok;
  } catch { return false; } finally { clearTimeout(t); }
}

export const esc = (v: unknown) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));

// deno-lint-ignore no-explicit-any
export async function notifyOwner(db: any, boutiqueId: string, text: string): Promise<boolean> {
  try { const bot = await resolveBot(db, boutiqueId); return bot ? await sendTelegram(bot.token, bot.chat, text) : false; } catch { return false; }
}
// deno-lint-ignore no-explicit-any
export async function notifyClient(db: any, boutiqueId: string, clientChatId: string, text: string): Promise<boolean> {
  try { const bot = await resolveBot(db, boutiqueId); return bot ? await sendTelegram(bot.token, clientChatId, text) : false; } catch { return false; }
}
