/* V162 : exécute le VRAI code de boutique-resolve (compilé par esbuild) avec une base simulée.
   Vérifie le préchargeur publié et qu'une erreur de lecture ne bloque jamais l'ouverture. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const ICI = path.dirname(fileURLToPath(import.meta.url));
const ESB = ["/opt/npm-tools/node_modules/.bin/esbuild", path.join(ICI, "..", "node_modules", ".bin", "esbuild")].find(existsSync);
if (!ESB) { console.log("SKIP — esbuild indisponible."); process.exit(0); }
const out = path.join(mkdtempSync(path.join(tmpdir(), "resolve-")), "fn.mjs");
execFileSync(ESB, [path.join(ICI, "..", "supabase/functions/boutique-resolve/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + path.join(ICI, "notif/stub-supabase.mjs"), "--outfile=" + out, "--log-level=warning"]);
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
const ID = "8b63eef7-0000-4000-8000-000000000001";
let reglages = null, panne = false;
const q = (data, err) => { const o = { select: () => o, eq: () => o, maybeSingle: async () => { if (err) throw new Error("panne"); return { data, error: null }; } }; return o; };
globalThis.__db = {
  from: (t) => t === "platform_boutiques" ? q({ id: ID, slug: "gazier", nom: "Mon Haz", secteur: "cafe", template_id: "", statut: "active", central_runtime_status: "ready" })
    : t === "tenant_settings" ? q(reglages ? { donnees: reglages } : null, panne) : q(null),
  rpc: async (n) => ({ data: n === "platform_offre_v187" ? "complete" : null, error: null }),
  storage: { from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: "https://x.supabase.co/storage/v1/object/public/corner69-tenant-media/" + p } }) }) },
};
await import(pathToFileURL(out).href);
const appel = async () => { const r = await handler(new Request("https://f/boutique-resolve?slug=gazier")); assert.equal(r.status, 200); return (await r.json()).boutique; };
let n = 0; const ok = (t) => { n++; console.log("OK — " + t); };
assert.equal((await appel()).prechargeur, null); ok("sans réglage : prechargeur nul, boutique résolue normalement");
reglages = { nom: "Gazier Express", prechargeur: { actif: true, style: "orbite", forme: "cercle", taille_logo: 999, taille: 10, couleur: "#ec4899", fond: "red",
  image: { path: ID + "/catalog/11111111-2222-3333-4444-555555555555.png", url: "https://pirate.example/x.png" } } };
let pl = (await appel()).prechargeur;
assert.equal(pl.style, "orbite"); assert.equal(pl.taille_logo, 240); assert.equal(pl.taille, 50); assert.equal(pl.fond, ""); assert.equal(pl.couleur, "#ec4899"); ok("valeurs bornées et couleurs invalides écartées");
assert.equal(pl.image.url, "https://x.supabase.co/storage/v1/object/public/corner69-tenant-media/" + ID + "/catalog/11111111-2222-3333-4444-555555555555.png"); ok("adresse de l'image recalculée par le serveur (l'adresse du navigateur est ignorée)");
assert.equal(pl.titre, "Gazier Express"); ok("titre : nom saisi dans les Réglages");
reglages.prechargeur.image.path = "autre-boutique/catalog/11111111-2222-3333-4444-555555555555.png";
assert.equal((await appel()).prechargeur.image, null); ok("image d'une autre boutique refusée");
reglages.prechargeur.style = "<script>"; assert.equal((await appel()).prechargeur.style, "anneau"); ok("style inconnu remplacé par le style par défaut");
reglages.prechargeur.actif = false; assert.equal((await appel()).prechargeur, null); ok("désactivé : rien n'est publié");
panne = true; reglages.prechargeur.actif = true; assert.equal((await appel()).prechargeur, null); ok("panne de lecture des réglages : la boutique s'ouvre quand même");
console.log(`\nTOTAL ${n} contrôles OK`);
