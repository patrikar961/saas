/* Test V300 : fonction publique boutique-apercus — seulement ce que la vitrine montre déjà (nom, texte, une image de
   la boutique elle-même), jamais de secret ; boutiques fermées exclues. Empaquetée avec une base simulée. */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const ICI = dirname(fileURLToPath(import.meta.url)), RACINE = join(ICI, "..");
const sortie = join(mkdtempSync(join(tmpdir(), "ap300-")), "f.mjs");
execFileSync("/opt/npm-tools/node_modules/.bin/esbuild", [join(RACINE, "supabase/functions/boutique-apercus/index.ts"), "--bundle", "--format=esm", "--platform=neutral",
  "--alias:npm:@supabase/supabase-js@2=" + join(RACINE, "tests/notif/stub-supabase.mjs"), "--outfile=" + sortie], { stdio: "pipe" });
let gestionnaire = null;
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "k" })[k] }, serve: (f) => { gestionnaire = f; } };
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const BOUTIQUES = [
  { id: A, slug: "l-accessible-69", nom: "L’accessible 69", secteur: "mode", statut: "active", central_runtime_status: "ready", telegram_token: "SECRET" },
  { id: B, slug: "fermee", nom: "Fermée", secteur: "cafe", statut: "suspended", central_runtime_status: "ready" },
  { id: C, slug: "sans-image", nom: "Sans image", secteur: "cafe", statut: "active", central_runtime_status: "ready" },
  { id: D, slug: "prepa", nom: "Prépa", secteur: "cafe", statut: "active", central_runtime_status: "pending" },
];
const REGLAGES = {
  [A]: { nom: "L’accessible 69 🛍️", slogan: "", iban: "FR76 SECRET", contact: { email: "prive@x.fr" }, infos: { apercu_texte: "  Sneakers   et ensembles  " },
    catalogue_medias: [{ type: "video", path: A + "/catalog/v.mp4" }, { type: "image", path: B + "/catalog/autre-boutique.jpg" }, { type: "image", path: A + "/catalog/ban.jpg" }],
    prechargeur: { image: { path: A + "/catalog/logo.png" } } },
  [C]: { slogan: "", accroche: "Le **meilleur** café", infos: { apercu_image: "produit" } },
};
const PRODUITS = { [C]: [{ contenu: { media_gallery: [{ type: "image", path: "../etc/passwd.jpg" }] } }, { contenu: { media_gallery: [{ type: "image", path: C + "/products/esp/1.webp" }] } }] };
function q(rows) {
  const f = { eqs: [], ins: null };
  const o = { select() { return o; }, order() { return o; }, limit() { return o; },
    eq(k, v) { f.eqs.push([k, v]); return o; }, in(k, v) { f.ins = [k, v]; return o; },
    then(res, rej) { let r = rows(); f.eqs.forEach(([k, v]) => { r = r.filter(x => x[k] === v); }); if (f.ins) r = r.filter(x => f.ins[1].includes(x[f.ins[0]])); return Promise.resolve({ data: r, error: null }).then(res, rej); } };
  return o;
}
globalThis.__db = {
  from: (t) => t === "platform_boutiques" ? q(() => BOUTIQUES) :
    t === "tenant_settings" ? q(() => Object.entries(REGLAGES).map(([id, d]) => ({ boutique_id: id, donnees: d }))) :
    q(() => Object.entries(PRODUITS).flatMap(([id, l]) => l.map(p => Object.assign({ boutique_id: id, actif: true }, p)))),
  storage: { from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: "https://wsvhjliujvgsarjcnuzt.supabase.co/storage/v1/object/public/corner69-tenant-media/" + p } }) }) },
};
await import(pathToFileURL(sortie).href);
let n = 0; const ok = (c, t) => { if (!c) { console.log("ECHEC — " + t); process.exit(1); } n++; console.log("OK — " + t); };
const r = await gestionnaire(new Request("https://x/functions/v1/boutique-apercus")); const j = await r.json(), txt = JSON.stringify(j);
ok(r.status === 200 && j.boutiques.map(b => b.slug).join() === "l-accessible-69,sans-image", "seules les boutiques ouvertes sont listées");
const a = j.boutiques[0];
ok(a.nom === "L’accessible 69 🛍️" && a.description === "Sneakers et ensembles", "nom choisi par le commerçant, texte d'aperçu nettoyé");
ok(a.image.endsWith(A + "/catalog/ban.jpg"), "image : la photo de bannière de CETTE boutique (vidéo et photo d'une autre boutique écartées)");
ok(!/SECRET|prive@|FR76|iban|contact|telegram/i.test(txt), "aucun secret, e-mail ni paiement dans la réponse");
ok(Object.keys(a).sort().join() === "description,image,nom,slug", "seulement : identifiant, nom, texte, image");
const c = j.boutiques[1];
ok(c.description === "Le meilleur café" && c.image.endsWith(C + "/products/esp/1.webp"), "sans texte : l'accroche ; choix « photo d'un produit » (chemin piégé ignoré)");
REGLAGES[A].infos.apercu_image = "logo";
const j2 = await (await gestionnaire(new Request("https://x/functions/v1/boutique-apercus"))).json();
ok(j2.boutiques[0].image.endsWith(A + "/catalog/logo.png"), "choix « logo » respecté");
ok((await gestionnaire(new Request("https://x/functions/v1/boutique-apercus", { method: "POST" }))).status === 405, "lecture seule (GET)");
console.log("\nTOTAL " + n + " contrôles OK");
