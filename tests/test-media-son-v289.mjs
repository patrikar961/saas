/* Test V289 : tenant-media-api accepte les sons (dossier « sons », 10 Mo) sans changer les règles des images et vidéos.
   La fonction réelle est empaquetée (esbuild) avec une base simulée ; aucun appel réseau. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const ICI = dirname(fileURLToPath(import.meta.url)), RACINE = join(ICI, "..");
const dossier = mkdtempSync(join(tmpdir(), "media289-")), sortie = join(dossier, "f.mjs");
execFileSync("/opt/npm-tools/node_modules/.bin/esbuild", [join(RACINE, "supabase/functions/tenant-media-api/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + join(RACINE, "tests/notif/stub-supabase.mjs"), "--outfile=" + sortie], { stdio: "pipe" });
let gestionnaire = null;
globalThis.Deno = { env: { get: (k) => ({ ADMIN_ORIGIN: "https://shoptavitrine.com", SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "k", ADMIN_USER_IDS: "" })[k] }, serve: (f) => { gestionnaire = f; } };
const envois = [];
function table(nom) {
  const q = { select() { return q; }, eq() { return q; },
    maybeSingle: async () => nom === "platform_boutiques" ? { data: { id: "b1", statut: "active", central_runtime_status: "ready" } } : { data: { role: "owner", statut: "active" } } };
  return q;
}
globalThis.__db = {
  auth: { getUser: async (t) => t === "bon" ? { data: { user: { id: "u1" } } } : { data: {}, error: new Error("x") } },
  from: table,
  storage: { from: () => ({
    createSignedUploadUrl: async (path) => { envois.push(["sign", path]); return { data: { signedUrl: "https://signe/" + path } }; },
    upload: async (path, buf, o) => { envois.push(["upload", path, o.contentType]); return { error: null }; },
    getPublicUrl: (path) => ({ data: { publicUrl: "https://public/" + path } }),
    remove: async () => ({ error: null }) }) },
};
await import(pathToFileURL(sortie).href);
let n = 0; const ok = (c, t) => { if (!c) { console.log("ECHEC — " + t); process.exit(1); } n++; console.log("OK — " + t); };
async function appel(champs, fichier) {
  const f = new FormData(); Object.entries(Object.assign({ slug: "gazier" }, champs)).forEach(([k, v]) => f.append(k, v));
  if (fichier) f.append("file", fichier);
  const r = await gestionnaire(new Request("https://x/functions/v1/tenant-media-api", { method: "POST", headers: { Origin: "https://shoptavitrine.com", Authorization: "Bearer bon" }, body: f }));
  return { s: r.status, j: await r.json() };
}
let r = await appel({ action: "sign", scope: "sound", type: "audio/mpeg", size: String(3e6), name: "jingle.mp3" });
ok(r.s === 200 && r.j.media.type === "audio" && /\/sons\/[0-9a-f-]+\.mp3$/.test(r.j.media.path) && r.j.upload.url, "son MP3 3 Mo : autorisation d'envoi dans le dossier « sons », type audio");
r = await appel({ action: "sign", scope: "sound", type: "audio/x-m4a", size: String(2e6), name: "voix.m4a" }); ok(r.s === 200 && /\.m4a$/.test(r.j.media.path), "son M4A (enregistrement iPhone) accepté");
r = await appel({ action: "sign", scope: "sound", type: "audio/mpeg", size: String(11 * 1024 * 1024) }); ok(r.s === 413 && /Son limité à 10 Mo/.test(r.j.error), "son de plus de 10 Mo refusé");
r = await appel({ action: "sign", scope: "catalog", type: "audio/mpeg", size: String(1e6) }); ok(r.s === 415, "un son hors du dossier des sons est refusé");
r = await appel({ action: "sign", scope: "sound", type: "image/png", size: String(1e5) }); ok(r.s === 415, "une image dans le dossier des sons est refusée");
r = await appel({ action: "sign", scope: "sound", type: "audio/x-flac", size: String(1e5) }); ok(r.s === 415 && /MP3, M4A/.test(r.j.error), "format audio inconnu refusé avec la liste des formats");
r = await appel({ action: "upload", scope: "sound" }, new File([new Uint8Array(2000)], "a.ogg", { type: "audio/ogg" }));
ok(r.s === 200 && r.j.media.type === "audio" && envois.at(-1)[2] === "audio/ogg", "envoi direct d'un petit son OGG");
r = await appel({ action: "sign", scope: "product", product_id: "p1", type: "video/mp4", size: String(40e6) }); ok(r.s === 200 && r.j.media.type === "video", "vidéo produit 40 Mo : inchangé");
r = await appel({ action: "sign", scope: "product", product_id: "p1", type: "video/mp4", size: String(60e6) }); ok(r.s === 413 && /50 Mo/.test(r.j.error), "vidéo de plus de 50 Mo : toujours refusée");
r = await appel({ action: "upload", scope: "catalog" }, new File([new Uint8Array(500)], "a.png", { type: "image/png" })); ok(r.s === 200 && r.j.media.type === "image", "image du catalogue : inchangé");
console.log("\nTOTAL " + n + " contrôles OK");
