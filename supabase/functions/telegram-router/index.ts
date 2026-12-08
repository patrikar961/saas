import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Secret serveur manquant : ${name}`);
  return value;
};
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const sha256 = async (value: string) => b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
const equal = (a: string, b: string) => {
  const aa = new TextEncoder().encode(a), bb = new TextEncoder().encode(b);
  if (aa.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
};
const esc = (v: unknown) => String(v ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const euro = (v: unknown) => {
  const amount = Number(v ?? 0);
  return `${(Number.isFinite(amount) ? amount : 0).toFixed(2).replace(".", ",")} €`;
};

async function decryptToken(cipherText: string, ivText: string) {
  const raw = fromB64(required("PLATFORM_ENCRYPTION_KEY"));
  if (raw.length !== 32) throw new Error("PLATFORM_ENCRYPTION_KEY doit contenir 32 octets base64.");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivText) }, key, fromB64(cipherText));
  return new TextDecoder().decode(clear);
}

function formatMessage(event: string, record: Record<string, unknown>, oldRecord: Record<string, unknown> | null) {
  if (event === "INSERT" || event === "nouvelle_commande") {
    const items = Array.isArray(record.articles) ? record.articles.slice(0, 40) : [];
    const lines = items.map((item: any) => {
      const name = esc(item?.nom ?? item?.name ?? "Article");
      const qty = Math.max(0, Math.min(999, Number(item?.quantite ?? item?.qty ?? 1)));
      return `• ${name} × ${qty}`;
    }).join("\n");
    return `🧾 <b>Nouvelle commande ${esc(record.ref)}</b>\n\n` +
      `👤 ${esc(record.client_nom)}\n📞 ${esc(record.client_tel)}\n` +
      `📍 ${esc(record.adresse)} ${esc(record.code_postal)} ${esc(record.ville)}\n` +
      `🚚 ${esc(record.mode)}\n\n${lines}\n\n` +
      `💶 <b>${euro(record.total)}</b>`;
  }
  if (event === "UPDATE" || event === "ETAPE") {
    // Database Webhook UPDATE events must include old_record; otherwise we
    // cannot prove that the order stage actually changed.
    if (!oldRecord || Number(oldRecord.etape ?? -1) === Number(record.etape ?? 0)) return null;
    const labels = ["Commande reçue", "En préparation", "En cours de livraison", "Livrée", "Terminée"];
    const step = Math.max(0, Math.min(labels.length - 1, Number(record.etape ?? 0)));
    return `📦 <b>${labels[step]}</b>\nCommande <code>${esc(record.ref)}</code>\n\nLe suivi de votre commande a été mis à jour.`;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  try {
    const contentLength = Number(req.headers.get("content-length") ?? 0);
    if (contentLength > 1_000_000) return json({ error: "Charge utile trop volumineuse." }, 413);
    const body = await req.json();
    if (body.schema && body.schema !== "public") return json({ error: "Schéma non autorisé." }, 400);
    if (body.table && body.table !== "commandes") return json({ error: "Table non autorisée." }, 400);
    const slug = String(req.headers.get("x-corner69-store") ?? body.slug ?? "").trim().toLowerCase();
    const secret = req.headers.get("x-corner69-webhook-secret") ?? "";
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) || secret.length < 32 || secret.length > 256) {
      return json({ error: "Requête invalide." }, 400);
    }
    const db = createClient(required("SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const { data: store, error } = await db.from("platform_boutiques")
      .select("slug,statut,telegram_active,telegram_token_cipher,telegram_token_iv,telegram_chat_id,telegram_webhook_secret_hash")
      .eq("slug", slug).maybeSingle();
    if (error) throw error;
    if (!store || store.statut !== "active" || !store.telegram_active) return json({ error: "Boutique ou bot indisponible." }, 404);
    const suppliedHash = await sha256(secret);
    if (!store.telegram_webhook_secret_hash || !equal(suppliedHash, store.telegram_webhook_secret_hash)) {
      return json({ error: "Authentification du webhook refusée." }, 401);
    }
    if (!store.telegram_token_cipher || !store.telegram_token_iv) return json({ error: "Bot non configuré." }, 409);

    const event = String(body.type ?? body.event ?? "").toUpperCase();
    if (!["INSERT", "UPDATE"].includes(event)) return json({ error: "Événement non pris en charge." }, 400);
    const record = body.record && typeof body.record === "object" && !Array.isArray(body.record) ? body.record : {};
    const oldRecord = body.old_record && typeof body.old_record === "object" && !Array.isArray(body.old_record) ? body.old_record : null;
    const text = formatMessage(event, record, oldRecord);
    if (!text) return json({ ok: true, ignored: true });
    const destination = event === "INSERT" ? String(store.telegram_chat_id ?? "") : String(record.telegram_id ?? "");
    if (!destination) return json({ ok: true, skipped: true, reason: "destination_absente" });

    // Deduplicate Supabase webhook retries. A failed Telegram delivery releases
    // the claim so Supabase can retry; successful events remain recorded.
    const identity = String(record.id ?? record.ref ?? "sans-identifiant");
    const revision = String(record.maj_le ?? record.cree_le ?? JSON.stringify(record));
    const eventKey = await sha256(`${event}:${identity}:${revision}:${event === "UPDATE" ? record.etape : ""}`);
    const { error: claimError } = await db.from("platform_telegram_events").insert({
      boutique_slug: slug, event_key: eventKey, event_type: event,
      record_identity: identity.slice(0, 120),
    });
    if (claimError?.code === "23505") return json({ ok: true, duplicate: true });
    if (claimError) throw claimError;

    try {
      const token = await decryptToken(store.telegram_token_cipher, store.telegram_token_iv);
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: destination, text, parse_mode: "HTML", disable_web_page_preview: true }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        console.error("Telegram sendMessage failed", { slug, status: response.status, description: result.description });
        await db.from("platform_telegram_events").delete().eq("boutique_slug", slug).eq("event_key", eventKey);
        return json({ error: "Telegram n'a pas accepté le message." }, 502);
      }
      return json({ ok: true, duplicate: false, message_id: result.result?.message_id ?? null });
    } catch (sendError) {
      await db.from("platform_telegram_events").delete().eq("boutique_slug", slug).eq("event_key", eventKey);
      throw sendError;
    }
  } catch (error) {
    console.error("telegram-router", error);
    return json({ error: "Erreur interne du routage Telegram." }, 500);
  }
});
