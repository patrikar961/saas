"use strict";
/* V112 — remplace le simulateur « tables directes » de V50 (obsolète : l'API passe par des RPC
   V82→V98). Contrat STATIQUE : chaque propriété de sécurité du test historique est vérifiée à sa
   source (Edge Function + migrations). Ne prouve pas le comportement sur PostgreSQL réel ;
   l'ancien simulateur est conservé dans tests/obsolete/ pour référence. */
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "..");
const rd = (p) => fs.readFileSync(path.join(root, p), "utf8");
const api = rd("supabase/functions/tenant-courier-api/index.ts");
const sqlAll = fs.readdirSync(path.join(root, "supabase/migrations")).map(f => rd("supabase/migrations/" + f)).join("\n");
const mig = (frag) => rd("supabase/migrations/" + fs.readdirSync(path.join(root, "supabase/migrations")).find(f => f.includes(frag)));
const v82 = mig("v82_atomic_courier_gps_revoke"), v87 = mig("v87_atomic_one_time"), v96 = mig("v96_atomic_courier_tour_read"),
  v95 = mig("v95_atomic_tracking_notes"), v86 = mig("v86_atomic_courier_session");
const checks = {
  "origine non autorisée refusée (403)": /Origine non autorisée\.", 403/.test(api),
  "sans jeton propriétaire : refusé (401)": /Authentification requise\.", 401/.test(api),
  // V224 : hors propriétaire actif, seul un administrateur avec une autorisation d'assistance valide passe.
  "propriétaire d'une autre boutique refusé (403)": /m\.role !== "owner"\) \{/.test(api) && /admins\.includes\(au\.user\.id\) \? await db\.rpc\("platform_assistance_fin_v224"/.test(api) && /if \(!fin\) return fail\("Vous n'êtes pas autorisé à gérer cette boutique\.", 403/.test(api),
  "jeton de session stocké en hash SHA-256 uniquement": /p_token_hash: await sha256\(sessionToken\)/.test(api) && /p_token_hash !~ '\^\[0-9a-f\]\{64\}\$'/.test(v86),
  "session recherchée par hash ET par boutique (pas de session croisée)": /\.eq\("token_hash", await sha256\(token\)\)\.eq\("boutique_id", bid\)/.test(api),
  "session expirée refusée (401)": /Session expirée\.", 401/.test(api),
  "code livreur : HMAC avec poivre serveur, jamais en clair": /hmac\(pepper, boutiqueId \+ ":" \+ secret\)/.test(api) && /secret_lookup = HMAC-SHA256/.test(mig("v50_courier_tours")),
  "connexion limitée à la boutique de la requête": /\.eq\("boutique_id", bid\)\.eq\("secret_lookup", lookup\)/.test(api),
  "livreur désactivé : accès refusé (403)": /Accès désactivé\.", 403/.test(api),
  "lien personnel à usage unique + expiration": /lien_utilise_le/.test(v87) && /v_link_used is not null/.test(v87) && /lien_expire_le/.test(v87),
  "montants masqués tant que non autorisés": /'montant_masque', true/.test(v96) && /voir_montants/.test(v96),
  "articles masqués tant que non autorisés": /'articles_masques', true/.test(v96),
  "aucune donnée de paiement/PCS dans la lecture de tournée": !/pcs|paiement/i.test(v96),
  "tournée lue sous l'identité de la session (hash), pas d'un courier_id client": /p_session_token_hash: await sha256\(token\)/.test(api),
  "livreur ne marque que 3 ou 4 (400)": /!\[3, 4\]\.includes\(etape\)/.test(api),
  "« parti » exige commande préparée (409)": /etape === 3 && cur < 2\) return fail\([^)]*409/.test(api),
  "pas de saut d'étape (409)": /etape > cur \+ 1\) return fail\([^)]*409/.test(api),
  "note vide refusée (400)": /if \(!texte\) return fail\("Écrivez un message\.", 400/.test(api),
  "suivi client : jeton haché, lecture atomique cloisonnée par boutique": /p_tracking_hash: await sha256\(suivi\)/.test(api) && /p_boutique_id/.test(v95),
  "tournée : doublons refusés (400)": /new Set\(refs\)\.size !== refs\.length\)\s*return fail\([^)]*400/.test(api),
  "tournée : livreur inconnu/autre boutique (404)": /Livreur inconnu dans cette boutique\.", 404/.test(api),
  "tournée : commande d'une autre boutique introuvable (404)": /\.eq\("boutique_id", bid\)\.in\("ref", refs\)/.test(api) && /Commande introuvable dans cette boutique/.test(api),
  "tournée : retrait en main propre exclu (409)": /!== "livraison"\) return fail\("Seules les livraisons à domicile[^)]*409/.test(api),
  "tournée : rang entier 1..9999, pas de correction silencieuse": /Number\.isInteger\(position\) \|\| position < 1 \|\| position > 9999/.test(api),
  "tournée : rang unique par livreur (SQL)": /Duplicate tour/.test(sqlAll),
  "tournée : plus de 200 arrêts refusé sans troncature (413)": /body\.items\.length > 200\) return fail\([^)]*413/.test(api),
  "désactiver un livreur purge ses positions GPS (atomique)": /delete from public\.tenant_courier_live_positions/.test(v82) && /tenant_courier_disable_atomic_v82/.test(api),
  "suppression refusée si historique (409), désactivation conseillée": /Désactivez-le plutôt que de le supprimer\.", 409/.test(api) && /tenant_courier_delete_if_unused_v82/.test(api),
  "charge utile > 16 Ko refusée (413)": /byteLength > 16384\) return fail\("Requête trop volumineuse\.", 413/.test(api),
};
let ok = 0;
for (const [label, pass] of Object.entries(checks)) { console.log((pass ? "OK — " : "ÉCHEC — ") + label); if (pass) ok++; }
console.log("\n" + ok + "/" + Object.keys(checks).length + " contrôles réussis (statiques)");
process.exit(ok === Object.keys(checks).length ? 0 : 1);
