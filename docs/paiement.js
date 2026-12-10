/* =========================================================
   SHOPTAVITRINE — PAIEMENTS
   Le tunnel est calqué sur celui du dépôt `jeu` :
     - chaque moyen déclare pour quel mode de réception il vaut
       (espèces en livraison, PCS / crypto / virement en envoi) ;
     - une commande en envoi naît en « paiement attendu » et
       RIEN ne part avant que la boutique ait validé ;
     - le client déclare son règlement, la boutique vérifie ;
     - les codes PCS ne s'affichent que sur demande : ils
       valent de l'argent.

   Trois états, et trois seulement :
     attendu  → le client doit payer
     declare  → il dit avoir payé, à vérifier sur le relevé
     recu     → la boutique a confirmé
   ========================================================= */
(function () {
  "use strict";

  /* ---------- La configuration des moyens -------------------
     Tout se règle ici. `modes` dit pour quels modes de
     réception le moyen est proposé. */
  var MOYENS = {
    especes: {
      label: "En espèces, à la remise",
      emoji: "💶",
      note: "Vous réglez en main propre, au moment où vous recevez votre commande.",
      modes: ["meetup", "livraison"],
      declaratif: false,          /* rien à déclarer : on encaisse à la remise */
      etatInitial: "attendu"
    },
    crypto: {
      label: "Crypto (USDT, BTC)",
      emoji: "₿",
      note: "Vous recevez l'adresse de destination après la commande, puis vous collez le hash de la transaction.",
      modes: ["envoi"],
      declaratif: true,
      champ: "hash",
      etatInitial: "attendu"
    },
    pcs: {
      label: "Coupon PCS",
      emoji: "🎫",
      note: "Vous recevez le montant à charger sur votre coupon. L'envoi part dès vérification.",
      modes: ["envoi"],
      declaratif: true,
      champ: "codes",
      etatInitial: "attendu"
    },
    virement: {
      label: "Virement instantané",
      emoji: "🏦",
      note: "Vous recevez les coordonnées bancaires après la commande. L'envoi part dès réception.",
      modes: ["envoi"],
      declaratif: true,
      champ: "reference",
      etatInitial: "attendu"
    }
  };

  /* ---------- Les trois modes de service ---------------------
     Chacun a son interrupteur côté commerçant. Un mode éteint
     n'apparaît pas dans le formulaire : on ne propose pas ce
     qu'on ne peut pas honorer. */
  var MODES = {
    meetup: {
      cle: "meetup", label: "Meet-up", emoji: "📍",
      note: "Vous venez chercher votre commande. Le point de rendez-vous vous est envoyé par la boutique.",
      adresse: false, frais: false, tournee: false
    },
    livraison: {
      cle: "livraison", label: "Livraison", emoji: "🛵",
      note: "Nous vous apportons votre commande, dans la zone desservie.",
      adresse: true, frais: true, tournee: true
    },
    envoi: {
      cle: "envoi", label: "Envoi de colis", emoji: "📮",
      note: "Votre commande part par transporteur, en France et en Europe.",
      adresse: true, frais: true, tournee: false
    }
  };

  function modeDe(cle) { return MODES[cle] || null; }

  /* Les modes ouverts par le commerçant, dans l'ordre d'affichage. */
  function modesOuverts(reglages) {
    var m = (reglages && reglages.modes) || {};
    var ordre = ["meetup", "livraison", "envoi"];
    return ordre.filter(function (k) {
      /* Sans réglage connu, on n'ouvre que les deux modes de base :
         mieux vaut une boutique utilisable qu'un formulaire vide. */
      if (m[k] === undefined) return k !== "envoi";
      return !!m[k];
    });
  }

  /* ---------- Les états ------------------------------------- */
  var ETATS = {
    attendu: { label: "Paiement attendu", court: "En attente", classe: "att" },
    declare: { label: "Paiement déclaré, à vérifier", court: "À vérifier", classe: "dec" },
    recu: { label: "Paiement reçu", court: "Reçu", classe: "recu" }
  };

  function moyenDe(cle) { return MOYENS[cle] || null; }

  /* Les moyens proposables pour un mode de service donné. */
  function pourMode(mode) {
    var m = MODES[mode] ? mode : "livraison";
    return Object.keys(MOYENS).filter(function (k) {
      return MOYENS[k].modes.indexOf(m) !== -1;
    });
  }

  function etatDe(c) {
    if (!c) return "attendu";
    if (c.paiement === "especes") {
      /* Meet-up comme livraison : on encaisse en main propre.
         C'est l'étape finale qui fait foi, pas une déclaration. */
      return Number(c.etape) >= 4 ? "recu" : "attendu";
    }
    return c.paye_etat || "attendu";
  }

  /* V115 : le libellé dépend du moyen. En espèces on ne « attend » aucun paiement : on règle à la remise. */
  function libelleEtat(c) {
    var e = etatDe(c);
    if (c && c.paiement === "especes") return e === "recu" ? "Payé en espèces" : "À régler en espèces à la remise";
    return ETATS[e].label;
  }
  /* Texte de la première étape du suivi, cohérent avec le moyen de paiement choisi. */
  function texteReception(c) {
    var base = "Nous avons bien reçu votre commande. ";
    var p = c && c.paiement;
    if (p === "especes") return base + "Vous réglerez en espèces à la remise : rien à faire de votre côté pour l’instant.";
    var e = etatDe(c);
    if (e === "recu") return base + "Votre paiement est confirmé.";
    if (e === "declare") return base + "Votre paiement est déclaré : la boutique le vérifie avant d’expédier.";
    return base + "Réglez puis déclarez votre paiement : la boutique prépare l’envoi dès sa confirmation.";
  }

  function enAttente(c) {
    if (!c) return false;
    if (c.mode !== "envoi") return false;
    return etatDe(c) !== "recu";
  }

  /* ---------- Validation des déclarations ------------------- */
  function validerDeclaration(cle, valeur) {
    var m = moyenDe(cle);
    var v = String(valeur || "").trim();
    if (!m || !m.declaratif) return { ok: false, erreur: "Ce moyen ne se déclare pas." };
    if (!v) return { ok: false, erreur: "Renseignez le champ demandé." };

    if (m.champ === "hash") {
      /* Un hash de transaction : 0x suivi de 64 caractères
         hexadécimaux (EVM), ou 64 caractères seuls (BTC). */
      var propre = v.replace(/\s+/g, "");
      var ok = /^0x[a-fA-F0-9]{64}$/.test(propre) || /^[a-fA-F0-9]{64}$/.test(propre);
      if (!ok) {
        return { ok: false, erreur: "Le hash doit faire 64 caractères (avec ou sans « 0x » au début)." };
      }
      return { ok: true, valeur: propre };
    }
    if (m.champ === "codes") {
      /* La règle du dépôt d'origine : au moins un chiffre. */
      if (!/\d/.test(v)) return { ok: false, erreur: "Des codes sans chiffre ne ressemblent pas à un coupon." };
      var lignes = v.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (lignes.length > 10) return { ok: false, erreur: "Dix codes au maximum." };
      return { ok: true, valeur: lignes.join("\n") };
    }
    /* Référence de virement : lettres, chiffres, tirets. */
    if (!/^[A-Za-z0-9._\- ]{4,60}$/.test(v)) {
      return { ok: false, erreur: "Une référence courte : lettres, chiffres, tirets." };
    }
    return { ok: true, valeur: v };
  }

  /* ---------- Le message envoyé à la boutique ---------------
     Même esprit que `lienVersBoutique` du dépôt d'origine :
     tout ce qu'il faut pour vérifier sans rouvrir la fiche. */
  /* Le message que le CLIENT envoie au commerçant sur WhatsApp.
     Il est pré-rempli : le client n'a rien à taper. On y met
     tout ce qui permet au commerçant de retrouver la commande
     sans rouvrir la fiche : la référence, le nom, le contact,
     l'adresse, le créneau, le moyen de paiement, le détail et
     les totaux. */
  /* Les trois modes de remise ne se confondent jamais :
     livraison à domicile ≠ envoi de colis ≠ retrait / main propre. */
  function libelleRemise(mode) {
    if (mode === "envoi") return "Envoi de colis";
    if (mode === "meetup") return "Retrait / remise en main propre (meet-up)";
    return "Livraison à domicile";
  }
  function emojiRemise(mode) { return mode === "envoi" ? "📮" : (mode === "meetup" ? "🤝" : "🛵"); }
  function ligneLieu(c) {
    var adr = [c.adresse, c.code_postal, c.ville].filter(Boolean).join(", ");
    if (c.mode === "meetup") return "📍 Point de rendez-vous : " + (adr || "communiqué par la boutique");
    return "📍 " + (adr || "—");
  }
  /* Le canal RÉELLEMENT choisi par le client (jamais WhatsApp par défaut). */
  var CANAUX = { whatsapp: "WhatsApp", sms: "SMS", phone: "appel téléphonique", telegram: "Telegram" };
  function canalChoisi(c) {
    var k = String((c && (c.contact_canal || c.contact)) || "").toLowerCase();
    return CANAUX[k] ? k : "";
  }
  function ligneContact(c) {
    var k = canalChoisi(c);
    if (!k) return "Canal de contact : non précisé, utiliser le téléphone indiqué ci-dessous.";
    if (k === "phone") return "Je préfère être contacté par appel téléphonique.";
    return "Je souhaite être contacté par " + CANAUX[k] + ".";
  }

  function messageClient(c, etapes, remise) {
    var m = moyenDe(c.paiement);
    var l = [];
    l.push("Bonjour 👋");
    l.push("");
    l.push("Je suis " + (c.client_nom || "un client") + " et je viens de passer la commande " + c.ref + ".");
    l.push(ligneContact(c));
    l.push("");
    l.push("📞 " + (c.client_tel || "—"));
    l.push(ligneLieu(c));
    l.push(emojiRemise(c.mode) + " " + libelleRemise(c.mode));
    if (c.creneau) l.push("🕒 Créneau : " + c.creneau);
    if (c.note) l.push("📝 " + c.note);
    l.push("");
    l.push("🧺 Ma commande :");
    (c.articles || []).forEach(function (a) {
      l.push("  • " + a.qte + " × " + a.nom + (a.option ? " (" + a.option + ")" : "") +
        " — " + euros(a.prix * a.qte));
    });
    l.push("");
    l.push("💳 Paiement : " + (m ? m.label : c.paiement));
    if (c.remise_parrainage) {
      l.push("🎁 Remise parrainage : −" + euros(c.remise_parrainage));
    }
    l.push("📦 Port : " + (c.frais ? euros(c.frais) : "offert"));
    l.push("💶 Total : " + euros(c.total));
    return l.join("\n");
  }

  function resume(c, etapes) {
    var m = moyenDe(c.paiement);
    var l = [];
    l.push("🧾 Commande " + c.ref);
    l.push("👤 " + (c.client_nom || ""));
    if (c.client_tel) l.push("📞 " + c.client_tel);
    l.push(ligneLieu(c));
    l.push(emojiRemise(c.mode) + " " + libelleRemise(c.mode));
    if (c.creneau) l.push("🕒 " + c.creneau);
    l.push("");
    (c.articles || []).forEach(function (a) {
      l.push("  • " + a.qte + " × " + a.nom + (a.option ? " (" + a.option + ")" : "") +
        " — " + euros(a.prix * a.qte));
    });
    l.push("");
    l.push("💶 Total : " + euros(c.total) + " (port " + (c.frais ? euros(c.frais) : "offert") + ")");
    l.push("💳 " + (m ? m.label : c.paiement) + " · " + libelleEtat(c));
    if (c.ref_virement) l.push("🔖 Référence virement : " + c.ref_virement);
    if (c.hash_crypto) l.push("₿ Transaction : " + c.hash_crypto);
    /* Les codes PCS valent de l'argent : ils ne sont jamais copiés dans un
       message, une notification ou un journal. Le commerçant les consulte
       uniquement dans sa gestion, sur demande. */
    if (c.codes_pcs) l.push("🎫 Coupon PCS déclaré (codes à consulter dans la gestion)");
    if (c.note) l.push("📝 " + c.note);
    if (etapes && etapes.length) {
      var i = Math.max(0, Math.min(etapes.length - 1, Number(c.etape || 0)));
      l.push("");
      l.push("📦 Étape : " + etapes[i].label);
    }
    return l.join("\n");
  }

  function euros(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    return v.toFixed(2).replace(".", ",") + " €";
  }

  window.Corner69Paiement = {
    moyens: MOYENS,
    modes: MODES,
    modeDe: modeDe,
    modesOuverts: modesOuverts,
    etats: ETATS,
    moyenDe: moyenDe,
    pourMode: pourMode,
    etatDe: etatDe,
    libelleEtat: libelleEtat,
    texteReception: texteReception,
    enAttente: enAttente,
    validerDeclaration: validerDeclaration,
    resume: resume,
    messageClient: messageClient,
    libelleRemise: libelleRemise,
    canalChoisi: canalChoisi,
    euros: euros
  };
})();
