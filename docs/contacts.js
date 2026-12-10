/* =========================================================
   SHOPTAVITRINE — CONTACTS ET RÉSEAUX
   Une seule liste décrit tous les canaux possibles : leur
   libellé, leur type, leur logo, et la forme de lien qu'ils
   acceptent.

   Deux familles, et la distinction compte :
     - « notif » : le canal me prévient quand une commande
       arrive. Telegram, WhatsApp, e-mail, SMS.
     - « vitrine » : le canal s'affiche au client dans Infos,
       derrière un logo. Instagram, Facebook, TikTok…

   Un canal est VIDE et ÉTEINT au départ. Il ne s'affiche au
   client que s'il est rempli ET allumé : deux conditions, pas
   une.

   Les logos sont dessinés en SVG ici même : aucune police
   d'icônes, aucune requête vers l'extérieur, donc rien qui
   traîne au chargement dans un WebView Telegram.
   ========================================================= */
(function () {
  "use strict";

  /* ---------- Les logos -------------------------------------
     Chaque entrée est le contenu d'un <svg viewBox="0 0 24 24">.
     On reste sur des tracés simples et reconnaissables. */
  var LOGOS = {
    telegram:
      '<path d="M21.6 4.3 18.9 19c-.2 1-.8 1.2-1.6.8l-4.4-3.3-2.1 2c-.2.2-.4.4-.9.4l.3-4.5 8.2-7.4c.4-.3-.1-.5-.6-.2L7.7 13.2 3.3 11.8c-1-.3-1-1 .2-1.4l17-6.6c.8-.3 1.5.2 1.1 1.5z" fill="currentColor" stroke="none"/>',
    whatsapp:
      '<path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20z" fill="currentColor" stroke="none"/><path d="M8.9 7.3c.2-.4.4-.4.6-.4h.5c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.5l-.5.6c-.1.2-.2.3 0 .6a6 6 0 0 0 2.8 2.4c.3.2.4 0 .6-.1l.6-.7c.2-.2.3-.2.5-.1l1.7.8c.3.1.4.2.4.4a2.6 2.6 0 0 1-.3 1.2c-.3.4-1 .8-1.6.8a7.6 7.6 0 0 1-6.9-7.2 2.4 2.4 0 0 1 .5-1.5z" fill="currentColor" stroke="none"/>',
    mail:
      '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    sms:
      '<path d="M20.5 12a8 8 0 0 1-8 8H5l-2.5 2v-9.5a8 8 0 0 1 8-8h2a8 8 0 0 1 8 7.5z"/><path d="M9 12h.01"/><path d="M12.5 12h.01"/><path d="M16 12h.01"/>',
    instagram:
      '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" stroke="none"/>',
    facebook:
      '<path d="M14.5 8.5H17V5h-2.5A4 4 0 0 0 10.5 9v2.5H8.5V15h2v6h3.5v-6h2.4l.6-3.5h-3V9c0-.3.2-.5.5-.5z" fill="currentColor" stroke="none"/>',
    snapchat:
      '<path d="M12 3c2.6 0 4.3 2 4.3 4.6v1.7c.4.3 1 .1 1.5-.2.6-.3 1.2.4.8 1-.4.6-1.3 1-2.2 1.2.4 1.6 1.5 3 3 3.6.5.2.4.9-.1 1.1-.9.4-1.9.5-2.6.4-.3.6-.6 1.2-1.1 1.2-.6 0-1.2-.3-2.3-.3s-1.7.3-2.3.3c-.5 0-.8-.6-1.1-1.2-.7.1-1.7 0-2.6-.4-.5-.2-.6-.9-.1-1.1 1.5-.6 2.6-2 3-3.6-.9-.2-1.8-.6-2.2-1.2-.4-.6.2-1.3.8-1 .5.3 1.1.5 1.5.2V7.6C7.7 5 9.4 3 12 3z"/>',
    tiktok:
      '<path d="M14.5 3h2.6c.2 1.9 1.3 3.3 3.4 3.6v2.5c-1.3 0-2.5-.4-3.5-1v6.2a5.4 5.4 0 1 1-5.4-5.4c.3 0 .5 0 .8.1v2.6a2.8 2.8 0 1 0 2 2.7V3z" fill="currentColor" stroke="none"/>',
    x:
      '<path d="M4 3h4.2l4 5.3L16.6 3H20l-6 7.6L20.4 21H16l-4.3-5.7L6.9 21H3.5l6.3-8L4 3zm2.6 1.6 9.6 14.8h1.7L8.3 4.6H6.6z" fill="currentColor" stroke="none"/>',
    linkedin:
      '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7.5 10v7"/><circle cx="7.5" cy="7.2" r="1.3" fill="currentColor" stroke="none"/><path d="M11.5 17v-7"/><path d="M11.5 13a3 3 0 0 1 5.5 1.7V17"/>',
    youtube:
      '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10.5 9.5 5 2.5-5 2.5z" fill="currentColor" stroke="none"/>',
    phone:
      '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7 2 2 0 0 1 6.5 3.5z"/>',
    site:
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
    maps:
      '<path d="M12 21s6.5-6.2 6.5-10.5A6.5 6.5 0 0 0 5.5 10.5C5.5 14.8 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.4"/>'
  };

  /* ---------- Les types de champ -----------------------------
     Chaque type dit comment construire le lien, et ce qu'on
     accepte comme saisie. Le contrôle se fait ici ET côté
     base : un champ rempli avec « javascript: » ne doit
     jamais devenir un lien cliquable. */
  var TYPES = {
    telegram: {
      prefixe: "https://t.me/",
      nettoyer: function (v) {
        return String(v || "").trim()
          .replace(/^https?:\/\//i, "").replace(/^(www\.)?t\.me\//i, "")
          .replace(/^@/, "").replace(/\/+$/, "");
      },
      valide: function (v) { return /^[a-zA-Z0-9_]{3,40}$/.test(v); },
      exemple: "@ma_boutique"
    },
    whatsapp: {
      prefixe: "https://wa.me/",
      nettoyer: function (v) { return String(v || "").replace(/[^\d]/g, ""); },
      valide: function (v) { return v.length >= 8 && v.length <= 15; },
      exemple: "33612345678"
    },
    mail: {
      prefixe: "mailto:",
      nettoyer: function (v) { return String(v || "").trim(); },
      valide: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); },
      exemple: "contact@exemple.fr"
    },
    sms: {
      prefixe: "sms:",
      nettoyer: function (v) { return String(v || "").replace(/[^\d+]/g, ""); },
      valide: function (v) { return v.replace(/\D/g, "").length >= 8; },
      exemple: "+33612345678"
    },
    instagram: {
      prefixe: "https://instagram.com/",
      nettoyer: fonctionPseudo("instagram.com/"),
      valide: pseudoOK, exemple: "@maboutique"
    },
    facebook: {
      prefixe: "https://facebook.com/",
      nettoyer: fonctionPseudo("facebook.com/"),
      valide: pseudoOK, exemple: "maboutique"
    },
    snapchat: {
      prefixe: "https://snapchat.com/add/",
      nettoyer: fonctionPseudo("snapchat.com/add/"),
      valide: pseudoOK, exemple: "maboutique"
    },
    tiktok: {
      prefixe: "https://tiktok.com/@",
      nettoyer: fonctionPseudo("tiktok.com/@"),
      valide: pseudoOK, exemple: "@maboutique"
    },
    x: {
      prefixe: "https://x.com/",
      nettoyer: fonctionPseudo("x.com/"),
      valide: pseudoOK, exemple: "@maboutique"
    },
    linkedin: {
      prefixe: "https://linkedin.com/company/",
      nettoyer: fonctionPseudo("linkedin.com/company/"),
      valide: pseudoOK, exemple: "maboutique"
    },
    youtube: {
      prefixe: "https://youtube.com/@",
      nettoyer: fonctionPseudo("youtube.com/@"),
      valide: pseudoOK, exemple: "@maboutique"
    },
    phone: {
      prefixe: "tel:",
      nettoyer: function (v) { return String(v || "").replace(/[^\d+]/g, ""); },
      valide: function (v) { return v.replace(/\D/g, "").length >= 8; },
      exemple: "+33612345678"
    },
    site: {
      prefixe: "",
      nettoyer: function (v) { return String(v || "").trim(); },
      valide: function (v) { return /^https:\/\/[^\s]+\.[^\s]{2,}$/i.test(v); },
      exemple: "https://maboutique.fr"
    }
  };

  function fonctionPseudo(aRetirer) {
    return function (v) {
      return String(v || "").trim()
        .replace(/^https?:\/\//i, "")
        .replace(/^(www\.)?/i, "")
        .replace(new RegExp("^" + aRetirer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), "")
        .replace(/^@/, "").replace(/\/+$/, "");
    };
  }
  function pseudoOK(v) { return /^[a-zA-Z0-9_.\-]{2,40}$/.test(v); }

  /* ---------- Le catalogue des canaux -----------------------
     `famille` : « notif » ou « vitrine ».
     `vide`    : rempli et éteint au premier lancement.
     L'ordre est celui de l'affichage dans Réglages. */
  var CANAUX = [
    { cle: "telegram",  nom: "Telegram",        famille: "notif",   type: "telegram",
      emoji: "✈️", note: "Le canal le plus fiable : votre bot vous prévient à chaque commande.", marche: "auto" },
    { cle: "whatsapp",  nom: "WhatsApp",        famille: "notif",   type: "whatsapp",
      emoji: "💬", note: "Un numéro au format international, sans « + » ni espaces (33612345678).", marche: "compte" },
    { cle: "mail",      nom: "E-mail",          famille: "notif",   type: "mail",
      emoji: "✉️", note: "Canal de secours, utile si Telegram tombe.", marche: "compte" },
    { cle: "sms",       nom: "SMS",             famille: "notif",   type: "sms",
      emoji: "📱", note: "Demande un compte opérateur (Twilio, OVH…).", marche: "compte" },

    { cle: "phone",     nom: "Téléphone",       famille: "vitrine", type: "phone",
      emoji: "📞", note: "Un appui sur le logo lance l'appel. Le numéro reste caché." },
    { cle: "site",      nom: "Site web",        famille: "vitrine", type: "site",
      emoji: "🌐", note: "Adresse complète, avec https://" },
    { cle: "instagram", nom: "Instagram",       famille: "vitrine", type: "instagram",
      emoji: "📸", note: "Votre profil, sans le @ si vous préférez." },
    { cle: "facebook",  nom: "Facebook",        famille: "vitrine", type: "facebook",
      emoji: "👥", note: "Le nom de la page." },
    { cle: "tiktok",    nom: "TikTok",          famille: "vitrine", type: "tiktok",
      emoji: "🎵", note: "Votre pseudo." },
    { cle: "snapchat",  nom: "Snapchat",        famille: "vitrine", type: "snapchat",
      emoji: "👻", note: "Votre pseudo." },
    { cle: "x",         nom: "X (Twitter)",     famille: "vitrine", type: "x",
      emoji: "𝕏", note: "Votre pseudo." },
    { cle: "linkedin",  nom: "LinkedIn",        famille: "vitrine", type: "linkedin",
      emoji: "💼", note: "Le nom de la page entreprise." },
    { cle: "youtube",   nom: "YouTube",         famille: "vitrine", type: "youtube",
      emoji: "▶️", note: "Votre chaîne." }
  ];

  var PAR_CLE = {};
  CANAUX.forEach(function (c) { PAR_CLE[c.cle] = c; });

  /* ---------- Fabriquer un lien sûr --------------------------
     Le contrôle qui compte : on reconstruit le lien depuis le
     type déclaré, jamais depuis la valeur brute. Une saisie
     farfelue ne peut donc pas produire « javascript:… ». */
  function lien(cle, valeur) {
    var c = PAR_CLE[cle];
    if (!c) return "";
    var t = TYPES[c.type];
    if (!t) return "";
    var v = t.nettoyer(valeur);
    if (!t.valide(v)) return "";
    if (c.type === "site") return v;
    if (c.type === "mail") return "mailto:" + v;
    if (c.type === "phone") return "tel:" + v;
    if (c.type === "sms") return "sms:" + v;
    return t.prefixe + encodeURIComponent(v).replace(/%2F/g, "/");
  }

  function estValide(cle, valeur) {
    var c = PAR_CLE[cle];
    if (!c) return false;
    var t = TYPES[c.type];
    if (!t) return false;
    return t.valide(t.nettoyer(valeur));
  }

  /* ---------- Afficher un canal au client -------------------
     Deux conditions cumulatives : rempli ET allumé. */
  function visible(canal) {
    return !!(canal && canal.actif && canal.valeur &&
      canal.valeur.length && estValide(canal.cle, canal.valeur));
  }

  /* ---------- Le logo, en SVG -------------------------------
     `aria-hidden` sur le dessin, le libellé lisible est porté
     par le bouton qui l'entoure : un logo seul serait muet
     pour un lecteur d'écran. */
  function svg(cle, taille) {
    var c = PAR_CLE[cle];
    var d = LOGOS[c ? c.type : cle] || LOGOS.site;
    var t = taille || 22;
    return '<svg viewBox="0 0 24 24" width="' + t + '" height="' + t + '" ' +
      'fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }

  /* ---------- Le rang de logos pour l'onglet Infos ---------- */
  function rangee(contacts) {
    var vus = (contacts || []).filter(visible);
    if (!vus.length) return "";
    return '<div class="contacts">' +
      '<span class="contacts__titre">Nous joindre</span>' +
      '<div class="contacts__rang">' +
      vus.map(function (c) {
        var def = PAR_CLE[c.cle];
        return '<a class="contact" href="' + lien(c.cle, c.valeur) + '" ' +
          (def.type === "phone" || def.type === "sms" ? "" : 'target="_blank" rel="noopener" ') +
          'title="' + def.nom + '" aria-label="' + def.nom + '">' +
          svg(c.cle, 22) + '</a>';
      }).join("") +
      '</div></div>';
  }

  window.Corner69Contacts = {
    canaux: CANAUX,
    parCle: PAR_CLE,
    types: TYPES,
    logo: svg,
    lien: lien,
    estValide: estValide,
    visible: visible,
    rangee: rangee,
    famille: function (f) {
      return CANAUX.filter(function (c) { return c.famille === f; });
    }
  };
})();
