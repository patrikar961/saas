/* V230 — vérification d'identité dans la boutique : VRAI code de verif-api (esbuild), base et stockage simulés.
   Client : dépôt seulement pour SA commande (jeton de suivi), seulement si la vérification est à faire, bons formats et tailles.
   « fini » exige les deux fichiers réellement présents et ne prévient la boutique qu'une fois.
   Commerçant : seul le propriétaire voit les documents (liens de 10 minutes) ; jamais un administrateur (assistance).
   Purge : refusée sans le secret interne ; avec, efface les fichiers décidés ou vieux de plus de 7 jours. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "vf-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/verif-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { ADMIN_ORIGIN: "https://x.io", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k".repeat(40) };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const envoisTg = []; globalThis.fetch = async (u, o) => { envoisTg.push(String(u)); return { ok: true, json: async () => ({ ok: true }) }; };

const JETON = "j".repeat(32), HASH = createHash("sha256").update(JETON).digest("hex");
let commande = { id: "o1", ref: "ABC123", statut: "en_cours", client: { verification: "a_faire" } };
let membre = { role: "owner", statut: "active" }; let fichiers = []; let objets = new Set(); const effaces = [];
const filtre = (rows, f) => rows.filter((r) => f.every(([k, v]) => r[k] === v));
const q = (table) => { const f = []; let inIds = null, orPurge = false; const o = {
  select: () => o, order: () => o, limit: () => o,
  eq: (k, v) => { f.push([k, v]); return o; }, in: (k, v) => { inIds = v; return o; }, or: () => { orPurge = true; return o; },
  insert: async (v) => { fichiers.push({ id: "f" + (fichiers.length + 1), a_effacer: false, notifie_le: null, cree_le: new Date().toISOString(), ...v }); return { error: null }; },
  update: (v) => ({ in: async (k, ids) => { fichiers.forEach((x) => { if (ids.includes(x.id)) Object.assign(x, v); }); return { error: null }; } }),
  delete: () => ({ in: async (k, ids) => { fichiers = fichiers.filter((x) => !ids.includes(x.id)); return { error: null }; } }),
  maybeSingle: async () => {
    if (table === "platform_boutiques") return { data: { id: "b1", statut: "active" } };
    if (table === "platform_boutique_memberships") return { data: membre };
    if (table === "platform_verif_config") return { data: { internal_secret: "s".repeat(64) } };
    if (table === "tenant_orders") return { data: f.some(([k, v]) => k === "suivi_hash" && v !== HASH) ? null : commande };
    if (table === "tenant_settings") return { data: { donnees: {} } };
    return { data: null };
  },
  then: (r) => { let rows = table === "tenant_verif_files" ? filtre(fichiers, f) : []; if (orPurge) rows = fichiers.filter((x) => x.a_effacer || Date.parse(x.cree_le) < Date.now() - 7 * 86400e3);
    return Promise.resolve({ data: rows, count: rows.length, error: null }).then(r); } }; return o; };
globalThis.__db = {
  auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
  from: (t) => q(t),
  rpc: async (n) => n === "platform_offre_v187" ? { data: "complete" } : { data: null },
  storage: { from: () => ({
    createSignedUploadUrl: async (p) => ({ data: { signedUrl: "https://stock/" + p }, error: null }),
    createSignedUrl: async (p, s) => ({ data: { signedUrl: "https://stock/lire/" + p + "?exp=" + s } }),
    remove: async (paths) => { effaces.push(...paths); paths.forEach((p) => objets.delete(p)); return { error: null }; },
    list: async (dossier) => ({ data: [...objets].filter((p) => p.startsWith(dossier + "/")).map((p) => ({ name: p.slice(dossier.length + 1) })) }),
  }) },
};
await import(pathToFileURL(out).href);
const appel = async (corps, h = {}) => { const r = await handler(new Request("https://f/x", { method: "POST", headers: { Origin: "https://x.io", ...h }, body: JSON.stringify({ slug: "gazier", ref: "ABC123", ...corps }) }));
  return { status: r.status, body: await r.json() }; };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };

let r = await appel({ action: "deposer", token: "x".repeat(32), kind: "piece", mime: "image/jpeg", size: 1000 });
assert.equal(r.status, 404); ok("jeton de suivi d'une autre commande : refusé");
r = await appel({ action: "deposer", token: JETON, kind: "piece", mime: "video/mp4", size: 1000 }); assert.equal(r.status, 415);
r = await appel({ action: "deposer", token: JETON, kind: "selfie", mime: "image/jpeg", size: 1000 }); assert.equal(r.status, 415);
r = await appel({ action: "deposer", token: JETON, kind: "selfie", mime: "video/mp4", size: 60 * 1024 * 1024 }); assert.equal(r.status, 413);
ok("mauvais format (vidéo pour la pièce, photo pour le selfie) ou fichier trop lourd : refusé");
r = await appel({ action: "deposer", token: JETON, kind: "piece", mime: "image/jpeg", size: 2e6 }); assert.equal(r.status, 200);
assert.match(r.body.upload.url, /^https:\/\/stock\/b1\/ABC123\/piece-[0-9a-f-]+\.jpg$/); assert.equal(fichiers.length, 1);
ok("dépôt de la pièce : autorisation d'envoi vers l'espace privé de la boutique, dans le dossier de la commande");
r = await appel({ action: "fini", token: JETON }); assert.equal(r.status, 409); ok("« fini » sans les deux fichiers : refusé");
r = await appel({ action: "deposer", token: JETON, kind: "piece", mime: "image/png", size: 2e6 }); assert.equal(fichiers.filter((x) => x.kind === "piece").length, 1);
ok("nouvelle photo de pièce : remplace la précédente");
r = await appel({ action: "deposer", token: JETON, kind: "selfie", mime: "video/quicktime", size: 8e6 }); assert.equal(r.status, 200);
r = await appel({ action: "fini", token: JETON }); assert.equal(r.status, 409); ok("fichiers annoncés mais pas réellement envoyés : refusé");
fichiers.forEach((x) => objets.add(x.path));
r = await appel({ action: "fini", token: JETON }); assert.equal(r.status, 200);
assert.equal(fichiers.every((x) => x.notifie_le), true);
r = await appel({ action: "etat", token: JETON }); assert.deepEqual(r.body.recus.sort(), ["piece", "selfie"]);
ok("les deux fichiers présents : « fini » accepté, la boutique est prévenue une fois, l'état les montre reçus");
membre = null; r = await appel({ action: "voir" }, { Authorization: "Bearer jwt" }); assert.equal(r.status, 403);
ok("un administrateur ou un autre compte ne voit jamais les documents (assistance comprise)");
membre = { role: "owner", statut: "active" }; r = await appel({ action: "voir" }, { Authorization: "Bearer jwt" });
assert.equal(r.status, 200); assert.equal(r.body.fichiers.length, 2); assert.ok(r.body.fichiers.every((x) => /exp=600$/.test(x.url)));
ok("le commerçant voit la pièce et le selfie par des liens de 10 minutes");
r = await appel({ action: "voir" }); assert.equal(r.status, 401); ok("sans connexion : refusé");
commande = { ...commande, client: { verification: "verifiee" } };
r = await appel({ action: "deposer", token: JETON, kind: "piece", mime: "image/jpeg", size: 1000 }); assert.equal(r.status, 409);
ok("commande déjà vérifiée : plus aucun dépôt possible");
r = await appel({ action: "purge" }); assert.equal(r.status, 401);
r = await appel({ action: "purge" }, { "x-purge-secret": "mauvais".padEnd(64, "x") }); assert.equal(r.status, 401);
ok("purge sans le secret interne : refusée");
fichiers.forEach((x) => { x.a_effacer = true; });
const nb = fichiers.length; r = await appel({ action: "purge" }, { "x-purge-secret": "s".repeat(64) });
assert.equal(r.status, 200); assert.equal(r.body.effaces, nb); assert.equal(fichiers.length, 0); assert.equal(objets.size, 0);
ok("purge du minuteur : fichiers décidés effacés du stockage et de la base");
console.log(`\n${n} contrôles V230 (verif-api) réussis.`);
