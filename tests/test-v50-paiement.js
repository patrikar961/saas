/* CORNER69 V50 — messages de paiement : canal réel, modes de remise, pas de PCS. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const w = { localStorage: { getItem() { return null; } } }; w.window = w;
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../docs/paiement.js"), "utf8"), w);
const P = w.Corner69Paiement; let ok = 0, ko = 0;
const check = (c, m) => { c ? ok++ : ko++; console.log(c ? "  ✓" : "  ✗ ÉCHEC :", m); };
const base = { ref: "C1", client_nom: "Ana", client_tel: "0601020304", adresse: "1 rue X", code_postal: "56100", ville: "Lorient", articles: [{ nom: "Café", qte: 1, prix: 5 }], total: 5, paiement: "especes" };
for (const [canal, mot] of [["sms", "SMS"], ["telegram", "Telegram"], ["phone", "appel téléphonique"], ["whatsapp", "WhatsApp"]]) {
  const m = P.messageClient(Object.assign({ mode: "livraison", contact_canal: canal }, base), []);
  check(m.includes(mot) && (canal === "whatsapp" || !/WhatsApp/.test(m)), "canal " + canal + " : le message annonce « " + mot + " »" + (canal !== "whatsapp" ? " et jamais WhatsApp" : ""));
}
check(!/WhatsApp/.test(P.messageClient(Object.assign({ mode: "livraison" }, base), [])), "canal non précisé : aucune promesse WhatsApp");
const liv = P.messageClient(Object.assign({ mode: "livraison", contact_canal: "sms" }, base), []);
const env = P.messageClient(Object.assign({ mode: "envoi", contact_canal: "sms" }, base), []);
const meet = P.messageClient(Object.assign({ mode: "meetup", contact_canal: "sms", adresse: "", code_postal: "", ville: "" }, base), []);
check(/Livraison à domicile/.test(liv) && !/colis|Meet-up/.test(liv), "livraison à domicile clairement libellée");
check(/Envoi de colis/.test(env) && !/Livraison à domicile/.test(env), "envoi de colis distinct de la livraison");
check(/Retrait \/ remise en main propre/.test(meet) && !/Livraison/.test(meet) && /rendez-vous/.test(meet), "meet-up présenté comme retrait / main propre, jamais comme livraison");
const r = P.resume(Object.assign({ mode: "envoi", paiement: "pcs", codes_pcs: "1234-5678-SECRET", etape: 0 }, base), []);
check(!/1234-5678-SECRET/.test(r) && !/1234-5678-SECRET/.test(P.messageClient(Object.assign({ mode: "envoi", paiement: "pcs", codes_pcs: "1234-5678-SECRET" }, base), [])), "les codes PCS n'apparaissent dans aucun message / notification");
console.log("\n" + ok + " contrôles réussis, " + ko + " échec(s)."); process.exit(ko ? 1 : 0);
