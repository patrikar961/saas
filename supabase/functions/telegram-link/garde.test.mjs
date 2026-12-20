import assert from "node:assert/strict";
import { appliquerGarde, validerGarde, lireGarde, lienCanal } from "./garde.ts";

function monde({ membre = "left", apiOk = true } = {}) {
  let t = 1_000_000, etat = { captcha_ok_le: null, canal_ok_le: null, reponse: null, expire_le: null, essais: 0, bloque_jusqua: null };
  const envoyes = []; let seed = 7;
  const w = {
    etat: () => etat, envoyes, avance: (ms) => { t += ms; }, set: (o) => Object.assign(w.cfg, o), cfg: { membre, apiOk },
    deps: {
      chat: "42", userId: "42", maintenant: () => t,
      hasard: (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; },
      lire: async () => ({ ...etat }), ecrire: async (p) => { etat = { ...etat, ...p }; },
      tg: async (m, b) => {
        if (m === "getChatMember") return w.cfg.apiOk ? { ok: true, result: { status: w.cfg.membre } } : { ok: false, description: "Bad Request: chat not found" };
        envoyes.push({ m, b }); return { ok: true };
      },
    },
  };
  return w;
}
const bonneReponse = (w) => w.etat().reponse;
const dernier = (w) => w.envoyes[w.envoyes.length - 1];
const boutons = (msg) => msg.b.reply_markup.inline_keyboard.flat();
let n = 0; const ok = (nom) => console.log(`  ✓ ${++n}. ${nom}`);

// 1. aucune garde
{ const w = monde(); const r = await appliquerGarde(w.deps, lireGarde({}), { type: "entree" }); assert.deepEqual(r, { bloque: false, valide: false }); assert.equal(w.envoyes.length, 0); ok("garde désactivée : le client passe sans message"); }

// 2. captcha seul : défi, mauvaise réponse, bonne réponse
{ const w = monde(); const g = lireGarde({ captcha: true });
  let r = await appliquerGarde(w.deps, g, { type: "entree" });
  assert.equal(r.bloque, true); assert.match(dernier(w).b.text, /Combien font/);
  const bs = boutons(dernier(w)); assert.equal(bs.length, 4); assert.equal(new Set(bs.map(b => b.text)).size, 4, "4 réponses distinctes");
  assert.ok(bs.some(b => b.text === bonneReponse(w)), "la bonne réponse est proposée");
  const mauvaise = bs.find(b => b.text !== bonneReponse(w)).callback_data;
  r = await appliquerGarde(w.deps, g, { type: "bouton", data: mauvaise });
  assert.equal(r.bloque, true); assert.equal(w.etat().essais, 1); assert.match(dernier(w).b.text, /Mauvaise réponse/);
  r = await appliquerGarde(w.deps, g, { type: "bouton", data: `g:c:${bonneReponse(w)}` });
  assert.deepEqual(r, { bloque: false, valide: true }); assert.ok(w.etat().captcha_ok_le); assert.equal(w.etat().reponse, null);
  r = await appliquerGarde(w.deps, g, { type: "entree" }); assert.deepEqual(r, { bloque: false, valide: false });
  ok("captcha : défi → mauvaise réponse refusée → bonne réponse acceptée → acquis ensuite"); }

// 3. trois erreurs = pause 10 min, puis nouveau défi
{ const w = monde(); const g = lireGarde({ captcha: true });
  await appliquerGarde(w.deps, g, { type: "entree" });
  for (let i = 0; i < 3; i++) { const faux = String(Number(bonneReponse(w)) + 1); await appliquerGarde(w.deps, g, { type: "bouton", data: `g:c:${faux}` }); }
  assert.ok(w.etat().bloque_jusqua); assert.match(dernier(w).b.text, /Trop d'erreurs/);
  let r = await appliquerGarde(w.deps, g, { type: "entree" }); assert.equal(r.bloque, true); assert.match(dernier(w).b.text, /Réessayez dans \d+ min/);
  const avant = w.envoyes.length; w.avance(11 * 60_000);
  r = await appliquerGarde(w.deps, g, { type: "entree" }); assert.equal(r.bloque, true); assert.match(dernier(w).b.text, /Combien font/); assert.ok(w.envoyes.length > avant);
  ok("trois erreurs : pause de 10 min, puis nouveau défi"); }

// 4. défi expiré
{ const w = monde(); const g = lireGarde({ captcha: true });
  await appliquerGarde(w.deps, g, { type: "entree" }); const rep = bonneReponse(w); w.avance(6 * 60_000);
  const r = await appliquerGarde(w.deps, g, { type: "bouton", data: `g:c:${rep}` });
  assert.equal(r.bloque, true); assert.match(dernier(w).b.text, /expiré/); assert.equal(w.etat().captcha_ok_le, null);
  ok("une bonne réponse arrivée après 5 min est refusée (défi expiré)"); }

// 5. canal seul
{ const w = monde({ membre: "left" }); const g = lireGarde({ canal: "@monCanal" });
  let r = await appliquerGarde(w.deps, g, { type: "entree" });
  assert.equal(r.bloque, true); const bs = boutons(dernier(w));
  assert.equal(bs[0].url, "https://t.me/monCanal"); assert.equal(bs[1].callback_data, "g:j");
  r = await appliquerGarde(w.deps, g, { type: "bouton", data: "g:j" }); assert.equal(r.bloque, true); assert.match(dernier(w).b.text, /ne vous voyons pas/);
  w.set({ membre: "member" });
  r = await appliquerGarde(w.deps, g, { type: "bouton", data: "g:j" }); assert.deepEqual(r, { bloque: false, valide: true });
  w.set({ membre: "left" }); r = await appliquerGarde(w.deps, g, { type: "entree" }); assert.equal(r.bloque, false, "revérifié au plus une fois par 24 h");
  w.avance(25 * 3600_000); r = await appliquerGarde(w.deps, g, { type: "entree" }); assert.equal(r.bloque, true, "parti du canal : bloqué après 24 h");
  ok("canal : lien + « J'ai rejoint », vérifié, revérifié après 24 h"); }

// 6. captcha PUIS canal
{ const w = monde({ membre: "left" }); const g = lireGarde({ captcha: true, canal: "@monCanal" });
  await appliquerGarde(w.deps, g, { type: "entree" });
  let r = await appliquerGarde(w.deps, g, { type: "bouton", data: `g:c:${bonneReponse(w)}` });
  assert.equal(r.bloque, true); assert.match(dernier(w).b.text, /Vérification réussie[\s\S]*Dernière étape/);
  w.set({ membre: "administrator" }); r = await appliquerGarde(w.deps, g, { type: "bouton", data: "g:j" });
  assert.deepEqual(r, { bloque: false, valide: true });
  ok("captcha puis canal : le menu n'est atteint qu'après les deux étapes"); }

// 7. vérification impossible : on ne bloque pas
{ const w = monde({ apiOk: false }); const g = lireGarde({ canal: "@monCanal" });
  const r = await appliquerGarde(w.deps, g, { type: "entree" }); assert.equal(r.bloque, false);
  ok("canal non vérifiable (bot non administrateur) : le client n'est pas bloqué"); }

// 8. validation des réglages
assert.equal(validerGarde({ captcha: true, canal: "@bad name" }).ok, false);
assert.equal(validerGarde({ canal: "-1001234567890" }).ok, false);
assert.equal(validerGarde({ canal: "-1001234567890", lien: "https://t.me/+AbCdEf12345" }).ok, true);
assert.equal(validerGarde({ canal: "@monCanal", lien: "http://evil.example/x" }).ok, false);
assert.equal(validerGarde({ canal: "@monCanal", lien: "https://t.me/+AbCdEf12345" }).garde.lien, "https://t.me/+AbCdEf12345");
assert.equal(lienCanal(lireGarde({ canal: "@monCanal" })), "https://t.me/monCanal");
assert.deepEqual(lireGarde({ captcha: "oui", canal: "n'importe quoi" }), { captcha: false, canal: "", lien: "" });
ok("réglages : canal @nom ou -100…, lien https://t.me/ uniquement, lien obligatoire pour un canal privé");
console.log(`\n${n} scénarios réussis`);
