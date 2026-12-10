"use strict";
/* V112 — réaligné sur l'architecture RPC V96/V97 (les anciens motifs `select("order_id,...")`
   n'existent plus). Même exigence : un point géocodé est invalidé quand l'adresse change. */
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const rd = (p) => fs.readFileSync(path.join(root, p), "utf8");
const find = (frag) => fs.readdirSync(path.join(root, "supabase/migrations")).find(f => f.includes(frag));
const api = rd("supabase/functions/tenant-courier-api/index.ts"), map = rd("docs/livreur-map.js");
const v96 = rd("supabase/migrations/" + find("v96_atomic_courier_tour_read")), v97 = rd("supabase/migrations/" + find("v97_atomic_courier_geocode_save"));
assert.match(v96, /'adresse_hash', g\.adresse_hash/, "la lecture de tournée doit renvoyer le hash de l'adresse géocodée");
assert.match(v97, /adresse_hash = excluded\.adresse_hash/, "l'enregistrement du point doit mettre à jour le hash");
assert.match(api, /p_adresse_hash: str\(body\.adresse_hash, 64\)/, "l'API doit transmettre le hash à la RPC V97");
assert.match(map, /String\(c\.adresse_hash \|\| ""\) === hash\(adresseDe\(c\)\)/, "la carte doit refuser un point serveur calculé pour une ancienne adresse");
assert.match(map, /aFaire = aFaire\.filter\(function \(c\) \{ return !etat\.coords\[c\.ref\]; \}\)/, "une adresse dont le point serveur est périmé doit rester éligible au géocodage");
console.log("5 contrôles réussis : cache géographique invalidé lorsque l'adresse change (RPC V96/V97).");
