// CORNER69 V123 — PRÉPARÉ, NON BRANCHÉ, NON DÉPLOYÉ.
// Envoi de notifications par l'API WhatsApp Business Cloud (Meta). Tant que le compte Meta Business n'est pas
// vérifié et que les modèles ne sont pas approuvés, le site garde le lien WhatsApp pré-rempli (wa.me).
// Pour l'activer plus tard : voir docs/PREPARATION-WHATSAPP-V123.md.
//
// Même principe que Telegram : un mode par boutique (off | own | shared), jamais de secret côté navigateur,
// jamais de code PCS ni de coordonnée de paiement dans un message.

export type WhatsAppBot = { phoneNumberId: string; token: string; graphVersion: string };

// Modèles à créer et faire approuver chez Meta (langue fr). Le corps utilise {{1}}, {{2}}… dans cet ordre.
export const MODELES = {
  commande_recue: { nom: "corner69_commande_recue", variables: ["reference", "total"] },
  etape_commande: { nom: "corner69_etape_commande", variables: ["reference", "etape"] },
  paiement_confirme: { nom: "corner69_paiement_confirme", variables: ["reference"] },
} as const;

// Numéro international sans « + » ni espaces (format attendu par Meta), ou null s'il n'est pas plausible.
export function numeroInternational(brut: string, indicatifParDefaut = "33"): string | null {
  let n = String(brut ?? "").replace(/[^\d+]/g, "");
  if (n.startsWith("+")) n = n.slice(1);
  else if (n.startsWith("00")) n = n.slice(2);
  else if (n.startsWith("0")) n = indicatifParDefaut + n.slice(1);
  return /^[1-9][0-9]{7,14}$/.test(n) ? n : null;
}

export async function envoyerModeleWhatsApp(
  bot: WhatsAppBot, destinataire: string, modele: keyof typeof MODELES, valeurs: string[],
): Promise<boolean> {
  const to = numeroInternational(destinataire);
  const def = MODELES[modele];
  if (!to || !bot.phoneNumberId || !bot.token || valeurs.length !== def.variables.length) return false;
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 4000);
  try {
    const r = await fetch(`https://graph.facebook.com/${bot.graphVersion}/${bot.phoneNumberId}/messages`, {
      method: "POST", signal: stop.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${bot.token}` },
      body: JSON.stringify({
        messaging_product: "whatsapp", to, type: "template",
        template: { name: def.nom, language: { code: "fr" },
          components: [{ type: "body", parameters: valeurs.map((v) => ({ type: "text", text: String(v).slice(0, 200) })) }] },
      }),
    });
    return r.ok;
  } catch { return false; } finally { clearTimeout(t); }
}
