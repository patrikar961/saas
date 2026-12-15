/* CORNER69 V40 — page launch contract. Run: node tests-v40-launch.js */
const fs = require("fs");
const assert = require("assert");
const html = fs.readFileSync(require("path").resolve(__dirname, "../docs/lancer.html"), "utf8");
const loader = fs.readFileSync(require("path").resolve(__dirname, "../docs/tenant-loader.js"), "utf8");
assert.ok(html.includes("La boutique clé en main"));
assert.ok(html.includes("Choisis ton offre"));  /* V215 : ex-« Mon abonnement » (l’Essentielle n’est pas un abonnement) */
assert.ok(html.includes("Créer ma boutique de démonstration"));
assert.ok(html.includes('id="create-demo-dialog"'));
assert.ok(html.includes('id="demo-store-name"'));
assert.ok(html.includes('id="demo-store-sector"'));
assert.ok(html.includes('searchParams.set("mode", "local")'));
assert.ok(html.includes('searchParams.set("boutique", slug)'));
assert.ok(html.includes('searchParams.set("secteur", sectorInput.value)'));
assert.ok(loader.includes('secteur: params.get("secteur") || "cafe"'));
assert.ok(!/domaine|branchement technique|mise en ligne/i.test(
  html.slice(html.indexOf('<section class="offer-intro"'), html.indexOf('<aside class="notice"'))
));
console.log("PASS V40 — les deux offres sont présentées");
console.log("PASS V40 — le formulaire de création est intégré à lancer.html");
console.log("PASS V40 — les espaces conservent le même slug local et le secteur");
console.log("PASS V40 — aucune promesse de branchement ou de domaine dans les offres");
