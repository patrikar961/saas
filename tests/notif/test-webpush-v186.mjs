/* V186 : chiffrement des notifications (RFC 8291) et jeton VAPID (RFC 8292).
   Compile le VRAI webpush.ts de push-api, chiffre un message pour un « navigateur » simulé,
   puis le fait déchiffrer et vérifier par une implémentation Python indépendante (bibliothèque cryptography).
   Usage : node tests/notif/test-webpush-v186.mjs */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const dossier = mkdtempSync(path.join(tmpdir(), "webpush-"));
const out = path.join(dossier, "webpush.mjs");
execFileSync(ESB, [path.join(ICI, "..", "..", "supabase/functions/push-api/webpush.ts"), "--format=esm", "--platform=neutral", "--outfile=" + out, "--log-level=warning"]);
const { chiffrer, genererClesVapid, jetonVapid, b64u, deb64u } = await import(pathToFileURL(out).href);

// Aller-retour base64url.
const o = crypto.getRandomValues(new Uint8Array(77));
assert.deepEqual(deb64u(b64u(o)), o);

let python = true;
try { execFileSync("python3", ["-c", "import cryptography"], { stdio: "ignore" }); } catch { python = false; }
for (let essai = 1; essai <= 3; essai++) {
  // « Navigateur » simulé : sa propre paire ECDH et son secret auth, comme pushManager.subscribe().
  const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const p256dh = b64u(new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey)));
  const auth = b64u(crypto.getRandomValues(new Uint8Array(16)));
  const uaJwk = await crypto.subtle.exportKey("jwk", ua.privateKey);
  const message = JSON.stringify({ titre: "🧾 Nouvelle commande", corps: "Essai " + essai + " · 12,50 € — accents éèà", url: "https://shoptavitrine.com/gestion.html?boutique=gazier" });
  const corps = await chiffrer({ endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh, auth }, new TextEncoder().encode(message));
  assert.equal(corps.length, 16 + 4 + 1 + 65 + new TextEncoder().encode(message).length + 1 + 16, "taille aes128gcm");
  const v = await genererClesVapid();
  assert.equal(deb64u(v.publique).length, 65);
  const jwt = await jetonVapid("https://fcm.googleapis.com/fcm/send/abc", { ...v, sujet: "mailto:contact@shoptavitrine.fr" }, 1765000000000);
  assert.equal(jwt.split(".").length, 3);
  if (!python) continue;
  const cas = path.join(dossier, "cas" + essai + ".json");
  writeFileSync(cas, JSON.stringify({ message, corps: b64u(corps), ua_d: uaJwk.d, auth, p256dh, vapid_pub: v.publique, jwt }));
  execFileSync("python3", ["-I", path.join(ICI, "verif-webpush-v186.py"), cas], { stdio: "inherit" });
}
// Abonnement invalide refusé.
await assert.rejects(() => chiffrer({ endpoint: "https://x", p256dh: "AAAA", auth: "AAAAAAAAAAAAAAAAAAAAAA" }, new Uint8Array(1)));
console.log(python ? "OK — chiffrement et VAPID vérifiés par Python (3 essais)" : "OK — chiffrement et VAPID (vérification Python indisponible : NON VÉRIFIÉE ici)");
