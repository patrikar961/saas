// SHOPTAVITRINE V186 — envoi Web Push sans bibliothèque externe (WebCrypto seulement).
// Chiffrement du message : RFC 8291 (aes128gcm). Signature du serveur : RFC 8292 (VAPID, ES256).
// Fonctionne à l'identique dans Deno (Supabase) et dans Node ≥ 20 (tests).

const enc = new TextEncoder();

export function b64u(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function deb64u(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = t.length % 4 ? "=".repeat(4 - (t.length % 4)) : "";
  return Uint8Array.from(atob(t + pad), (c) => c.charCodeAt(0));
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

export type Abonnement = { endpoint: string; p256dh: string; auth: string };
export type ClesVapid = { publique: string; privee: JsonWebKey; sujet: string };

/* Clés VAPID du serveur : paire ECDSA P-256. La clé publique (65 octets, base64url) est donnée aux navigateurs. */
export async function genererClesVapid(): Promise<{ publique: string; privee: JsonWebKey }> {
  const paire = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const brute = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const privee = await crypto.subtle.exportKey("jwk", paire.privateKey);
  return { publique: b64u(brute), privee };
}

/* Jeton VAPID (JWT ES256) : prouve au service de notification (Google, Apple, Mozilla) que l'envoi vient de nous. */
export async function jetonVapid(endpoint: string, cles: ClesVapid, maintenant = Date.now()): Promise<string> {
  const aud = new URL(endpoint).origin;
  const entete = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corps = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: cles.sujet })));
  const cle = await crypto.subtle.importKey("jwk", { ...cles.privee, key_ops: ["sign"], ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cle, enc.encode(entete + "." + corps)));
  return entete + "." + corps + "." + b64u(sig);
}

/* Chiffrement RFC 8291 : seul le téléphone abonné (clé p256dh + secret auth) peut lire le message.
   `fixe` sert uniquement aux tests (vecteurs connus) ; en service, sel et clé éphémère sont aléatoires. */
export async function chiffrer(abo: Abonnement, message: Uint8Array, fixe?: { sel: Uint8Array; paire: CryptoKeyPair }): Promise<Uint8Array> {
  const uaPublic = deb64u(abo.p256dh);
  const authSecret = deb64u(abo.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("p256dh invalide");
  if (authSecret.length !== 16) throw new Error("auth invalide");
  const paire = fixe?.paire ?? await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const uaCle = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaCle }, paire.privateKey, 256));
  // IKM = HKDF(auth_secret, ecdh, "WebPush: info" 0x00 ua_public as_public, 32)
  const prkCle = await hmac(authSecret, ecdh);
  const ikm = await hmac(prkCle, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
  const sel = fixe?.sel ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(sel, ikm);
  const cek = (await hmac(prk, concat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const cleAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // Un seul enregistrement : message suivi du délimiteur de fin 0x02.
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cleAes, concat(message, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // taille d'enregistrement 4096
  return concat(sel, rs, new Uint8Array([asPublic.length]), asPublic, chiffre);
}

/* Envoi d'une notification. Renvoie le code HTTP : 201 = remise, 404/410 = abonnement expiré (à supprimer). */
export async function envoyer(abo: Abonnement, donnees: unknown, cles: ClesVapid, ttl = 86400): Promise<number> {
  const corps = await chiffrer(abo, enc.encode(JSON.stringify(donnees)));
  const jwt = await jetonVapid(abo.endpoint, cles);
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 8000);
  try {
    const r = await fetch(abo.endpoint, {
      method: "POST", signal: stop.signal,
      headers: {
        "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm",
        "TTL": String(ttl), "Urgency": "high", "Authorization": `vapid t=${jwt}, k=${cles.publique}`,
      },
      body: corps,
    });
    return r.status;
  } catch { return 0; } finally { clearTimeout(t); }
}
