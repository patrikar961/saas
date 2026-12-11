/* ShopTavitrine — parcours par métier (étape 1 : questions au client).
   Module partagé par la vitrine, la gestion et la démo. Chaque métier propose par défaut
   les questions utiles ; le commerçant active ou coupe chacune dans ses réglages
   (réglages.questions_client = { offrir: true, date: false, … }). */
(function () {
  "use strict";
  var QUESTIONS = {
    offrir: { titre: "C’est pour offrir", aide: "Le client indique le destinataire et le message de la carte.", emoji: "🎁" },
    date: { titre: "Date souhaitée", aide: "Le client choisit le jour où il souhaite recevoir ou retirer sa commande.", emoji: "📅" },
    allergies: { titre: "Allergies et précisions", aide: "Le client signale une allergie ou une précision de préparation.", emoji: "⚠️" },
    perso: { titre: "Personnalisation", aide: "Le client écrit le texte à graver ou à personnaliser (prénom, initiales…).", emoji: "✍️" }
  };
  var ORDRE = ["offrir", "date", "allergies", "perso"];
  var PAR_METIER = {
    fleuriste: ["offrir", "date"],
    bijoux: ["offrir", "perso"],
    luxe: ["offrir"],
    enfants: ["offrir"],
    cafe: ["allergies"],
    restaurant: ["allergies"],
    alimentation: ["allergies"],
    artisanat: ["perso", "date"],
    services: ["date"]
  };
  function parDefaut(secteur) { return (PAR_METIER[secteur] || []).slice(); }
  /* Questions actives : le choix du commerçant fait foi ; sinon celles de son métier. */
  function actives(reglages, secteur) {
    var q = reglages && reglages.questions_client;
    if (q && typeof q === "object" && !Array.isArray(q)) return ORDRE.filter(function (k) { return q[k] === true; });
    return parDefaut(secteur);
  }
  function aujourdhui() {
    var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function dateLisible(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    try { return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); } catch (e) { return m[3] + "/" + m[2] + "/" + m[1]; }
  }
  /* Nettoie les réponses (mêmes limites que le serveur). Ne garde que les questions actives. */
  function nettoyer(rep, liste) {
    rep = rep && typeof rep === "object" ? rep : {};
    var s = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n); };
    var out = {};
    if (liste.indexOf("offrir") !== -1 && rep.offrir && typeof rep.offrir === "object") {
      var o = { destinataire: s(rep.offrir.destinataire, 80), tel: s(rep.offrir.tel, 30), message: s(rep.offrir.message, 300) };
      if (o.destinataire || o.message) out.offrir = o;
    }
    if (liste.indexOf("date") !== -1 && /^\d{4}-\d{2}-\d{2}$/.test(s(rep.date, 10))) out.date = s(rep.date, 10);
    if (liste.indexOf("allergies") !== -1 && s(rep.allergies, 300)) out.allergies = s(rep.allergies, 300);
    if (liste.indexOf("perso") !== -1 && s(rep.perso, 120)) out.perso = s(rep.perso, 120);
    return out;
  }
  /* Lignes lisibles (fiche commande, page livreur, messages). */
  function lignes(m) {
    m = m && typeof m === "object" ? m : {};
    var l = [];
    if (m.offrir && (m.offrir.destinataire || m.offrir.message)) {
      l.push({ cle: "offrir", emoji: "🎁", libelle: "Pour offrir", texte: [m.offrir.destinataire, m.offrir.tel].filter(Boolean).join(" · ") || "Oui" });
      if (m.offrir.message) l.push({ cle: "message", emoji: "💌", libelle: "Message de la carte", texte: m.offrir.message });
    }
    if (m.date) l.push({ cle: "date", emoji: "📅", libelle: "Date souhaitée", texte: dateLisible(m.date) || m.date });
    if (m.allergies) l.push({ cle: "allergies", emoji: "⚠️", libelle: "Allergies et précisions", texte: m.allergies });
    if (m.perso) l.push({ cle: "perso", emoji: "✍️", libelle: "Personnalisation", texte: m.perso });
    return l;
  }
  window.STVParcours = { QUESTIONS: QUESTIONS, ORDRE: ORDRE, PAR_METIER: PAR_METIER, parDefaut: parDefaut, actives: actives,
    nettoyer: nettoyer, lignes: lignes, dateLisible: dateLisible, aujourdhui: aujourdhui };
})();
