"use strict";
/* Test COMPORTEMENTAL V112 : exécute le vrai code de docs/livreur.js (file d'envois GPS,
   gestionnaire « Quitter », bandeau hors carte) dans un bac à sable, avec un faux réseau
   différé. Ne remplace pas une recette sur appareil réel. */
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const src = fs.readFileSync(path.resolve(__dirname, "..", "docs/livreur.js"), "utf8");
const map = fs.readFileSync(path.resolve(__dirname, "..", "docs/livreur-map.js"), "utf8");

function between(start, end) {
  const a = src.indexOf(start); assert.ok(a >= 0, "introuvable : " + start);
  const b = src.indexOf(end, a); assert.ok(b > a, "introuvable : " + end);
  return src.slice(a, b);
}
const queueCode = between("var fileEnvoisGps", "function $(s, c)");
const bandeauCode = between("function bandeauGpsHorsCarte", "/* La carte est un module à part");
const m = /\$\("#lQuitter"\)\.addEventListener\("click", function \(\) \{([\s\S]*?)\n    \}\);/.exec(src);
assert.ok(m, "gestionnaire Quitter introuvable");
const handlerCode = m[1].replace("3000", "40"); /* plafond réduit pour le test uniquement */

function build(refs) {
  const log = []; const session = { valide: true }; let finir = [];
  const API = {
    livreurGeoLive: () => { log.push("live:start"); return new Promise(r => finir.push(() => { log.push("live:end"); r({ active: true }); })); },
    livreurStopGeo: () => { log.push("stop:" + (session.valide ? "session-valide" : "session-morte")); return Promise.resolve(); },
  };
  const ETAT = { commandes: refs.map(ref => ({ ref, etape: 3 })), suiviGpsClient: true, onglet: "tournee" };
  const win = { Corner69LivreurMap: { desactiverSuiviGps() { log.push("map:desactiver"); arreter(); }, suiviActif: () => true } };
  const factory = new Function("API", "ETAT", "window", "garderMdp", "rendreConnexion",
    queueCode + bandeauCode + "; return { transmettre: transmettreGpsPourCommandes, arreter: arreterGpsApresEnvois, bandeau: bandeauGpsHorsCarte };");
  const o = factory(API, ETAT, win, () => { session.valide = false; log.push("garderMdp"); }, () => log.push("rendreConnexion"));
  const arreter = o.arreter;
  const quit = new Function("API", "ETAT", "window", "garderMdp", "rendreConnexion", "arreterGpsApresEnvois",
    "return function(){" + handlerCode + "}")(API, ETAT, win, () => { session.valide = false; log.push("garderMdp"); }, () => log.push("rendreConnexion"), arreter);
  return { log, ETAT, win, o, quit, finir: () => finir.shift()() , pending: () => finir.length };
}
const tick = (ms) => new Promise(r => setTimeout(r, ms || 5));
let n = 0; const ok = (m) => { n++; console.log("OK — " + m); };

(async () => {
  /* 1. envoi en vol puis « Quitter » : purge APRÈS l'envoi, session encore valide, sortie ensuite */
  let t = build(["A1"]);
  t.o.transmettre(1, 2, 3); await tick();
  t.quit(); await tick();
  assert.ok(!t.log.includes("garderMdp"), "la session ne doit pas être fermée tant que l'envoi en vol n'est pas fini");
  t.finir(); await tick(20);
  const i = (x) => t.log.indexOf(x);
  assert.ok(i("live:end") < i("stop:session-valide") && i("stop:session-valide") < i("garderMdp") && i("garderMdp") < i("rendreConnexion"), "ordre attendu : " + t.log.join(" > "));
  ok("déconnexion : fin de l'envoi en vol → geo-stop avec session valide → fermeture de session → écran de connexion");

  /* 2. envois en file non démarrés : annulés */
  t = build(["A1", "A2", "A3"]);
  t.o.transmettre(1, 2, 3); await tick();
  assert.equal(t.log.filter(x => x === "live:start").length, 1, "un seul envoi démarre à la fois");
  t.quit(); t.finir(); await tick(30);
  assert.equal(t.log.filter(x => x === "live:start").length, 1, "les envois en file ne doivent pas partir après « Quitter »");
  ok("déconnexion : les envois GPS encore en file sont annulés");

  /* 3. réseau bloqué : la sortie n'est jamais bloquée au-delà du plafond */
  t = build(["A1"]);
  t.o.transmettre(1, 2, 3); await tick();
  t.quit(); await tick(120);
  assert.ok(t.log.includes("garderMdp") && t.log.includes("rendreConnexion"), "sortie forcée par le plafond : " + t.log.join(" > "));
  assert.equal(t.log.filter(x => x === "garderMdp").length, 1, "sortie exécutée une seule fois");
  ok("déconnexion : un envoi bloqué n'empêche pas de quitter (plafond) et la sortie est unique");

  /* 4. bandeau d'arrêt GPS sur l'onglet « Livrées » */
  t = build(["A1"]); const en = [{ ref: "A1" }];
  t.ETAT.onglet = "finies";
  assert.match(t.o.bandeau(en), /data-arreter-gps/);
  ok("onglet Livrées + tournée non vide + partage actif : bouton « Arrêter le partage » affiché");
  assert.equal(t.o.bandeau([]), "");
  ok("tournée vide : pas de bandeau");
  t.ETAT.onglet = "tournee"; assert.equal(t.o.bandeau(en), "");
  ok("onglet À livrer : pas de bandeau (la carte porte déjà le bouton)");
  t.ETAT.onglet = "finies"; t.win.Corner69LivreurMap.suiviActif = () => false; assert.equal(t.o.bandeau(en), "");
  ok("partage inactif : pas de bandeau");

  /* 5. message d'arrêt conditionné au partage réellement actif */
  assert.match(map, /if \(partageActif\) dire\("Le partage GPS est arrêté/);
  ok("module carte : message d'arrêt seulement si un partage ou un watch était actif");
  console.log("\n" + n + "/" + n + " vérifications réussies");
})().catch(e => { console.error("ÉCHEC —", e.message); process.exit(1); });
