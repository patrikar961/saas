/* =========================================================
   CORNER69 — GESTION
   La page de la boutique : commandes, avancement des étapes,
   avis à modérer, chiffres du jour, catalogue.

   Elle parle aux MÊMES fonctions que le SQL Editor
   (gestion_commandes, gestion_avancer, gestion_recap…), qui
   vérifient le mot de passe EN BASE. Le mot de passe n'est
   jamais stocké en clair : il vit dans sessionStorage, le
   temps de l'onglet, et repart à la fermeture.
   ========================================================= */
(function () {
  "use strict";

  var API = window.Corner69API || { enLigne: false };
  var ETAT = {
    commandes: [],
    recap: null,
    filtre: "toutes",
    avis: [],
    produits: [],
    parrainage: null,
    onglet: "commandes",
    commandesVue: "commandes",
    filtreEnvoi: "tous"
  };
  var CLE_MDP = "corner69.gestion.mdp";
  var DEMO_MDP = "corner69";
  var CLE_COMMANDES = "corner69.commandes.demo";

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function euros(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    return v.toFixed(2).replace(".", ",") + " €";
  }
  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function heure(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("fr-FR", {
        day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
      });
    } catch (e) { return ""; }
  }
  function mdp() {
    try { return sessionStorage.getItem(CLE_MDP) || ""; } catch (e) { return ""; }
  }
  function garderMdp(v) {
    try { v ? sessionStorage.setItem(CLE_MDP, v) : sessionStorage.removeItem(CLE_MDP); } catch (e) {}
  }

  function dire(txt, genre) {
    var zone = $("#messagesGestion");
    var m = document.createElement("div");
    m.className = "msg" + (genre ? " msg--" + genre : "");
    m.textContent = txt;
    zone.appendChild(m);
    setTimeout(function () {
      m.style.transition = "opacity .25s ease";
      m.style.opacity = "0";
      setTimeout(function () { m.remove(); }, 260);
    }, 3000);
  }

  /* =======================================================
     LES ÉTAPES
     ======================================================= */
  function etapes() {
    var l = (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.etapes) || [];
    var d = [
      { emoji: "🧾", label: "Commande reçue", texte: "Commande enregistrée" },
      { emoji: "📦", label: "Commande en préparation", texte: "Commande validée" },
      { emoji: "🛵", label: "Prête / en tournée", texte: "Préparation terminée" },
      { emoji: "🎯", label: "En route vers vous", texte: "Colis expédié" },
      { emoji: "✅", label: "Livrée", texte: "Commande livrée" }
    ];
    return d.map(function (e, i) { return Object.assign({}, e, l[i] || {}, { label: e.label }); });
  }

  /* =======================================================
     CONNEXION
     ======================================================= */
  function rendreConnexion() {
    $("#pileGestion").innerHTML =
      '<div class="g-connexion">' +
        '<p class="g-logo">CORNER<b>69</b></p>' +
        '<h1 class="titre" style="font-size:20px">Espace gestion</h1>' +
        '<p class="plomb">Commandes, avancement des étapes, avis et chiffres de la boutique.</p>' +
        (!API.enLigne
          ? '<p class="r-aide">Mode démo : les essais restent sur cet appareil.</p>'
          : '') +
        '<div class="bloc-champ"><label class="etiquette" for="gMdp">Mot de passe de gestion</label>' +
          '<input class="champ" id="gMdp" type="password" autocomplete="current-password" ' +
            'placeholder="••••••••"></div>' +
        '<button class="btn btn--accent btn--large" id="gEntrer" type="button">Entrer</button>' +
        '<p class="plomb" style="margin-top:14px;font-size:12px;text-align:center">' +
          (API.enLigne
            ? 'Par défaut <code>corner69</code> — changez-le avec <code>gestion_changer_mot_de_passe</code>.'
            : 'Démonstration : <code>corner69</code>.') +
        '</p>' +
      '</div>';

    var bouton = $("#gEntrer");
    var champ = $("#gMdp");
    if (champ) champ.addEventListener("keydown", function (e) { if (e.key === "Enter") entrer(); });
    if (bouton) bouton.addEventListener("click", entrer);
  }

  function entrer() {
    var v = ($("#gMdp") && $("#gMdp").value) || "";
    if (!v) { dire("Entrez le mot de passe.", "ko"); return; }
    var b = $("#gEntrer");
    if (b) { b.disabled = true; b.textContent = "Vérification…"; }

    /* Hors ligne, le mot de passe est comparé sur place : la
       démonstration doit s'ouvrir sans aucune base. */
    if (!API.enLigne) {
      if (v !== DEMO_MDP) {
        if (b) { b.disabled = false; b.textContent = "Entrer"; }
        dire("Mot de passe refusé.", "ko");
        return;
      }
      garderMdp(v);
      dire("Connecté en mode démonstration", "ok");
      charger();
      return;
    }

    API.gestionVerifier(v).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Mot de passe refusé.");
      garderMdp(v);
      dire("Connecté", "ok");
      charger();
    }).catch(function (e) {
      if (b) { b.disabled = false; b.textContent = "Entrer"; }
      dire(e.message, "ko");
    });
  }

  function sortir() {
    garderMdp("");
    ETAT.commandes = [];
    rendreConnexion();
  }

  /* =======================================================
     CHARGEMENT
     ======================================================= */
  function charger() {
    if (!mdp()) { rendreConnexion(); return; }
    var disposition = "classic";
    try { disposition = JSON.parse(localStorage.getItem("corner69.dashboard.layout")) || "classic"; } catch (e) {}
    document.documentElement.setAttribute("data-dashboard-layout", disposition);
    $("#pileGestion").innerHTML =
      '<div class="g-tete">' +
        '<div><p class="g-logo">CORNER<b>69</b></p>' +
        '<span class="g-sous">Espace gestion</span></div>' +
        '<button class="btn btn--fantome btn--mini" id="gSortir" type="button">Quitter</button>' +
      '</div>' +
      '<div class="g-onglets">' +
        '<button class="g-onglet actif" data-onglet="commandes" type="button">Commandes</button>' +
        '<button class="g-onglet" data-onglet="recap" type="button">Chiffres</button>' +
        '<button class="g-onglet" data-onglet="avis" type="button">Avis</button>' +
        '<button class="g-onglet" data-onglet="catalogue" type="button">Catalogue</button>' +
        '<button class="g-onglet" data-onglet="livreurs" type="button">Livreurs</button>' +
        '<button class="g-onglet" data-onglet="crypto" type="button">Règlement</button>' +
        '<button class="g-onglet" data-onglet="parrainage" type="button">Parrainage</button>' +
        '<a class="g-onglet" href="reglages.html">Réglages</a>' +
      '</div>' +
      '<div id="gCorpsGestion"><div class="squelette" style="height:150px"></div></div>';

    $("#gSortir").addEventListener("click", sortir);

    /* --- Mode démonstration : tout vient du navigateur -------- */
    if (!API.enLigne) {
      var loc = lire(CLE_COMMANDES, {}) || {};
      ETAT.commandes = Object.keys(loc).map(function (ref) {
        var c = loc[ref] || {};
        c.ref = ref;
        c.demo = true;
        if (!c.maj_le) c.maj_le = c.cree_le;
        return c;
      }).sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
      ETAT.recap = recapDemo();
      ETAT.avis = lire("corner69.avis.demo", []) || [];
      ETAT.produits = (window.CORNER69_PRODUITS || []);
      ETAT.parrainage = parrainageDemo();
      rendre();
      return;
    }

    Promise.all([
      API.gestionCommandes(mdp(), "toutes").catch(function (e) { return { ok: false, erreur: e.message }; }),
      API.gestionRecap(mdp()).catch(function (e) { return { ok: false, erreur: e.message }; }),
      API.avis().catch(function () { return []; }),
      API.catalogue().catch(function () { return []; }),
      API.gestionParrainage(mdp()).catch(function () { return null; }),
      API.reglagesGestion(mdp()).catch(function () { return null; })
    ]).then(function (r) {
      if (r[0] && r[0].ok === false && /mot de passe/i.test(r[0].erreur || "")) {
        garderMdp("");
        rendreConnexion();
        dire(r[0].erreur, "ko");
        return;
      }
      ETAT.commandes = (r[0] && r[0].commandes) || [];
      ETAT.recap = (r[1] && r[1].ok) ? r[1] : null;
      ETAT.avis = Array.isArray(r[2]) ? r[2] : [];
      ETAT.produits = Array.isArray(r[3]) ? r[3] : [];
      ETAT.parrainage = (r[4] && r[4].ok) ? r[4] : null;
      var prefs = r[5] && r[5].ok ? (r[5].reglages || {}) : {};
      var infosPrefs = prefs.infos || {};
      if (infosPrefs.dashboard_layout) {
        try { localStorage.setItem("corner69.dashboard.layout", JSON.stringify(infosPrefs.dashboard_layout)); } catch (e) {}
        document.documentElement.setAttribute("data-dashboard-layout", infosPrefs.dashboard_layout);
      }
      rendre();
    });
  }

  function rendre() {
    $$(".g-onglet").forEach(function (b) {
      b.classList.toggle("actif", b.getAttribute("data-onglet") === ETAT.onglet);
    });
    if (ETAT.onglet === "commandes") { if (ETAT.commandesVue === "envois") rendreEnvois(); else rendreCommandes(); }
    if (ETAT.onglet === "recap") rendreRecap();
    if (ETAT.onglet === "avis") rendreAvis();
    if (ETAT.onglet === "catalogue") rendreEditeur();
    if (ETAT.onglet === "livreurs") rendreLivreurs();
    if (ETAT.onglet === "crypto") { $("#gCorpsGestion").innerHTML = blocCrypto(); }
    if (ETAT.onglet === "parrainage") rendreParrainage();
  }

  /* =======================================================
     VUE : COMMANDES
     ======================================================= */
  function listeFiltree() {
    /* Le chiffre d'affaires actuel additionne les commandes non archivées.
       Le raccourci CA ouvre donc exactement cet ensemble, sans prétendre
       distinguer les paiements encaissés des paiements en attente. */
    if (ETAT.filtre === "ca") return ETAT.commandes;
    if (ETAT.filtre === "toutes") return ETAT.commandes;
    if (ETAT.filtre === "en_cours") return ETAT.commandes.filter(function (c) { return c.statut === "en_cours"; });
    if (ETAT.filtre === "attente") return ETAT.commandes.filter(function (c) { return Number(c.etape) === 0; });
    if (ETAT.filtre === "livree") return ETAT.commandes.filter(function (c) { return c.statut === "livree"; });
    return ETAT.commandes;
  }

  function lire(cle, defaut) {
    try {
      var v = localStorage.getItem(cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (e) { return defaut; }
  }
  function ecrire(cle, valeur) {
    try {
      var contenu = JSON.stringify(valeur);
      localStorage.setItem(cle, contenu);
      return localStorage.getItem(cle) === contenu;
    } catch (e) {
      return false;
    }
  }

  /* Les chiffres de la démonstration : calculés sur les
     commandes du navigateur, comme le ferait la base. */
  function recapDemo() {
    var l = ETAT.commandes;
    var chiffre = l.reduce(function (t, c) { return t + (Number(c.total) || 0); }, 0);
    var jours = {};
    l.forEach(function (c) {
      var j = String(c.cree_le || "").slice(0, 10);
      if (!j) return;
      if (!jours[j]) jours[j] = { jour: j, nb: 0, ca: 0 };
      jours[j].nb += 1;
      jours[j].ca += Number(c.total) || 0;
    });
    return {
      chiffres: {
        commandes: l.length,
        attente: l.filter(function (c) { return Number(c.etape) === 0; }).length,
        en_cours: l.filter(function (c) { return c.statut === "en_cours" && Number(c.etape) > 0; }).length,
        livrees: l.filter(function (c) { return c.statut === "livree"; }).length,
        chiffre: chiffre
      },
      jours: Object.keys(jours).sort().reverse().slice(0, 14).map(function (k) { return jours[k]; }),
      avis_en_attente: 0
    };
  }

  /* Le parrainage en démonstration : les codes vivent dans le
     navigateur, avec les mêmes règles que la base. */
  function parrainageDemo() {
    var reg = {};
    try { reg = JSON.parse(localStorage.getItem("corner69.reglages.demo")) || {}; } catch (e) {}
    var r = reg.parrainage || {
      actif: true, type: "pct", parrain: 10, filleul: 10, minimum: 20, max_remise: 30
    };
    var codes = lire("corner69.parrains.demo", []) || [];
    var liens = (ETAT.commandes || []).filter(function (c) { return c.code_parrain; })
      .map(function (c) {
        return {
          parrain: c.code_parrain, ref_filleul: c.ref, contact_filleul: c.client_tel,
          remise_filleul: Number(c.remise_parrainage) || 0,
          remise_parrain: 0, etat: Number(c.etape) >= 4 ? "acquis" : "en_cours",
          cree_le: c.cree_le
        };
      });
    return {
      reglages: r, codes: codes, liens: liens,
      chiffres: {
        codes: codes.length,
        acquis: liens.filter(function (x) { return x.etat === "acquis"; }).length,
        remises_filleuls: liens.reduce(function (t, x) { return t + x.remise_filleul; }, 0),
        remises_parrains: 0
      }
    };
  }

  function rendreCommandes() {
    var l = listeFiltree();
    var et = etapes();
    var enAttente = ETAT.commandes.filter(function (c) { return Number(c.etape) === 0; }).length;

    var nbEnvois = ETAT.commandes.filter(function (c) { return c.mode === "envoi" && c.statut !== "archivee" && c.statut !== "annulee"; }).length;
    $("#gCorpsGestion").innerHTML =
      '<div class="g-commandes-sousnav" role="group" aria-label="Commandes et envois">' +
        '<button type="button" data-command-view="commandes" aria-pressed="true">Commandes</button>' +
        '<button type="button" data-command-view="envois" aria-pressed="false">📦 Envois <span>' + nbEnvois + '</span></button>' +
      '</div>' +
      (enAttente && (ETAT.filtre === "toutes" || ETAT.filtre === "attente")
        ? '<div class="bandeau bandeau--accent">' + enAttente + ' commande' + (enAttente > 1 ? "s" : "") +
          ' à préparer.</div>'
        : "") +
      (ETAT.filtre === "ca"
        ? '<div class="bandeau bandeau--accent">Commandes prises en compte dans le chiffre d\'affaires affiché. Le total actuel additionne les commandes non archivées, indépendamment de leur statut de paiement.</div>'
        : "") +
      '<div class="g-filtres">' +
        [["toutes", "Toutes"], ["ca", "Incluses dans le CA"], ["attente", "À préparer"], ["en_cours", "En cours"], ["livree", "Livrées"]]
          .map(function (f) {
            return '<button class="puce" type="button" data-gfiltre="' + f[0] + '" aria-pressed="' +
              (ETAT.filtre === f[0] ? "true" : "false") + '">' + f[1] + '</button>';
          }).join("") +
      '</div>' +
      (l.length
        ? l.map(function (c) {
            var i = Math.max(0, Math.min(et.length - 1, Number(c.etape || 0)));
            var etCommande = et.slice();
            if (c.mode === "envoi") {
              etCommande[2] = Object.assign({}, etCommande[2], { label: "Colis prêt à expédier" });
              etCommande[3] = Object.assign({}, etCommande[3], { label: "Colis expédié" });
            }
            if (c.mode === "meetup") {
              etCommande[2] = Object.assign({}, etCommande[2], { label: "Prête pour le retrait" });
              etCommande[3] = Object.assign({}, etCommande[3], { label: "Rendez-vous en cours" });
              etCommande[4] = Object.assign({}, etCommande[4], { label: "Remise effectuée" });
            }
            var articles = (c.articles || []).map(function (a) {
              return a.qte + " × " + esc(a.nom) + (a.option ? ' <span style="color:var(--c-doux)">(' + esc(a.option) + ')</span>' : "");
            }).join("<br>");
            return '<article class="g-cmd' + (i === et.length - 1 ? " g-cmd--finie" : "") + '">' +
              '<div class="g-cmd__tete">' +
                '<span><b class="g-cmd__ref">' + esc(c.ref) + '</b>' +
                '<span class="g-cmd__heure">' + heure(c.cree_le) + '</span></span>' +
                '<b class="g-cmd__total">' + euros(c.total) + '</b>' +
              '</div>' +
              '<div class="g-cmd__etat">' +
                '<span class="g-cmd__puce">' + esc(etCommande[i].emoji) + " " + esc(etCommande[i].label) + '</span>' +
                '<span class="g-cmd__puce">' + esc(libelleMode(c.mode)) + '</span>' +
                '<span class="g-cmd__puce">' + esc(libellePaie(c)) + '</span>' +
                (i === 1 ? '<span class="g-cmd__fin">Commande validée</span>' : (c.statut === "livree" ? '<span class="g-cmd__fin">' + (c.mode === "meetup" ? "Remise effectuée" : "Livrée") + '</span>' : "")) + '</div>' +
              '<div class="g-cmd__client">' +
                '<b>' + esc(c.client_nom) + '</b> · <a href="tel:' + esc(c.client_tel) + '">' + esc(c.client_tel) + '</a><br>' +
                esc(c.adresse) + (c.ville ? ", " + esc(c.code_postal || "") + " " + esc(c.ville) : "") +
                (c.creneau ? '<br>Créneau : ' + esc(c.creneau) : "") +
                (c.note ? '<br><i>« ' + esc(c.note) + ' »</i>' : "") +
              '</div>' +
              '<div class="g-cmd__articles">' + articles + '</div>' +
              blocSuite(c) +
              '<div class="g-cmd__actions">' +
                '<button class="btn btn--fantome btn--mini" type="button" data-rec="' + esc(c.ref) + '" data-sens="-1"' +
                  (i === 0 ? " disabled" : "") + '>← Retour</button>' +
                '<button class="btn btn--accent btn--mini" type="button" data-rec="' + esc(c.ref) + '" data-sens="1"' +
                  (i === et.length - 1 ? " disabled" : "") + '>Étape suivante →</button>' +
                (c.paye_etat === "declare"
                  ? '<button class="btn btn--accent btn--mini" type="button" data-precu="' + esc(c.ref) + '">Paiement reçu</button>'
                  : "") +
                '<button class="btn btn--fantome btn--mini" type="button" data-suppr="' + esc(c.ref) + '">Archiver</button>' +
              '</div>' +
            '</article>';
          }).join("")
        : '<div class="vide"><p class="vide__ico">🧾</p><p>Aucune commande dans ce filtre.</p></div>');
  }

  /* Ce que le commerçant pilote sur chaque commande :
     le mot pour le livreur, le véhicule, et le fait de prévenir
     le client sur le canal qu'il a choisi. */
  function messagesLivreur() {
    try { return JSON.parse(localStorage.getItem("corner69.messages.livreur")) || {}; }
    catch (e) { return {}; }
  }
  function ecrireMessage(ref, txt) {
    var m = messagesLivreur();
    m[ref] = String(txt || "").slice(0, 400);
    try { localStorage.setItem("corner69.messages.livreur", JSON.stringify(m)); } catch (e) {}
  }
  function vehicules() {
    try {
      var v = JSON.parse(localStorage.getItem("corner69.vehicules"));
      if (v && v.length) return v;
    } catch (e) {}
    return ["À pied", "Vélo", "Scooter", "Voiture", "Camionnette"];
  }
  function vehiculeDe(ref) {
    try { return (JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {})[ref] || ""; }
    catch (e) { return ""; }
  }
  function ecrireVehicule(ref, v) {
    var m = {};
    try { m = JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {}; } catch (e) {}
    m[ref] = v;
    try { localStorage.setItem("corner69.vehicule.cmd", JSON.stringify(m)); } catch (e) {}
  }

  function blocSuite(c) {
    var v = vehiculeDe(c.ref);
    return '<div class="g-suite">' +
      '<label class="etiquette" for="veh' + esc(c.ref) + '">Véhicule du livreur</label>' +
      '<select class="champ" id="veh' + esc(c.ref) + '" data-vehicule="' + esc(c.ref) + '">' +
        '<option value="">— à définir —</option>' +
        vehicules().map(function (x) {
          return '<option' + (x === v ? " selected" : "") + '>' + esc(x) + '</option>';
        }).join("") +
      '</select>' +
      '<label class="etiquette" style="margin-top:9px" for="ml' + esc(c.ref) + '">' +
        'Mot pour le livreur (il seul le lit)</label>' +
      '<textarea class="champ" id="ml' + esc(c.ref) + '" rows="2" ' +
        'data-message="' + esc(c.ref) + '" placeholder="Code porte, étage, consigne…">' +
        esc(messagesLivreur()[c.ref] || c.message_livreur || "") + '</textarea>' +
      '<div class="g-cmd__actions" style="margin-top:9px">' +
        '<button class="btn btn--fantome btn--mini" type="button" data-notifier="' + esc(c.ref) + '">' +
          'Prévenir le client</button>' +
      '</div>' +
      '<p class="r-aide" id="not' + esc(c.ref) + '"></p>' +
    '</div>';
  }

  /* Prévenir le client sur le canal qu'il a choisi. */
  function notifierClient(ref) {
    var c = null;
    for (var i = 0; i < ETAT.commandes.length; i++) {
      if (ETAT.commandes[i].ref === ref) c = ETAT.commandes[i];
    }
    if (!c) return;
    var zone = document.getElementById("not" + ref);
    var canal = c.contact || "";
    var tel = c.client_tel || "";
    var texte = "Bonjour " + (c.client_nom || "") + ", votre commande " + ref +
      " avance. Répondez ici pour toute question.";

    if (canal === "whatsapp" || (!canal && tel)) {
      var num = (c.whatsapp || tel).replace(/\D/g, "");
      var url = "https://wa.me/" + num + "?text=" + encodeURIComponent(texte);
      window.open(url, "_blank", "noopener");
      if (zone) zone.textContent = "WhatsApp ouvert — envoyez le message.";
      return;
    }
    if (canal === "telegram" && (c.telegram || c.id_telegram)) {
      var id = String(c.telegram || c.id_telegram).replace(/^@/, "");
      window.open("https://t.me/" + id, "_blank", "noopener");
      if (zone) zone.textContent = "Discussion Telegram ouverte.";
      return;
    }
    if (!API.enLigne) {
      if (zone) zone.textContent = "Aucun canal enregistré pour ce client. " +
        "En mode démonstration, la notification part d'un simple lien.";
      return;
    }
    API.notifierTest(mdp(), "", "", "").then(function () {
      if (zone) zone.textContent = "Notification transmise.";
    }).catch(function (e) {
      if (zone) zone.textContent = "Échec : " + e.message;
    });
  }

  function libelleMode(m) {
    return m === "meetup" ? "📍 Meet-up" : (m === "envoi" ? "📮 Envoi" : "🛵 Livraison");
  }
  function libellePaie(c) {
    var l = {
      especes: "💶 Espèces", crypto: "₿ Crypto", pcs: "🎫 PCS", virement: "🏦 Virement"
    };
    /* V115 : en espèces, rien n'est « en attente » : on encaisse à la remise (étape finale = encaissé). */
    if (c.paiement === "especes") return l.especes + " · " + ((c.paye_etat === "recu" || Number(c.etape) >= 4) ? "encaissé" : "à encaisser à la remise");
    var etat = c.paye_etat === "recu" ? "reçu" : (c.paye_etat === "declare" ? "à vérifier" : "en attente");
    return (l[c.paiement] || "Paiement") + " · " + etat;
  }

  function avancer(ref, sens) {
    /* Mode démonstration : on avance sur place, sans base. */
    if (!API.enLigne) {
      var loc = lire(CLE_COMMANDES, {}) || {};
      var c0 = null;
      for (var i = 0; i < ETAT.commandes.length; i++) if (ETAT.commandes[i].ref === ref) c0 = ETAT.commandes[i];
      if (!c0) return;
      var e0 = Math.max(0, Math.min(4, Number(c0.etape || 0) + sens));
      if (c0.mode === "envoi" && e0 >= 2 && c0.paye_etat !== "recu") {
        dire("Paiement non confirmé : impossible de passer à l'étape expédition.", "ko");
        return;
      }
      var nouveauStatut = e0 === 4 ? "livree" : "en_cours";
      var maj = new Date().toISOString();
      if (!loc[ref]) {
        dire("Commande introuvable dans le stockage local. Aucun changement effectué.", "ko");
        return;
      }
      loc[ref].etape = e0;
      loc[ref].statut = nouveauStatut;
      loc[ref].maj_le = maj;
      if (!ecrire(CLE_COMMANDES, loc)) {
        dire("Enregistrement impossible sur cet appareil. La commande n'a pas été modifiée.", "ko");
        return;
      }
      c0.etape = e0;
      c0.statut = nouveauStatut;
      c0.maj_le = maj;
      dire(ref + " → étape " + (e0 + 1) + "/5", "ok");
      ETAT.recap = recapDemo();
      rendre();
      return;
    }
    API.gestionAvancer(mdp(), ref, sens).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Refusé.");
      dire(ref + " → étape " + (Number(r.etape) + 1) + "/5", "ok");
      var c = null;
      for (var i = 0; i < ETAT.commandes.length; i++) if (ETAT.commandes[i].ref === ref) c = ETAT.commandes[i];
      if (c) { c.etape = r.etape; c.statut = r.statut; }
      rendre();
      return API.gestionRecap(mdp()).then(function (x) { if (x && x.ok) ETAT.recap = x; });
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  function archiver(ref) {
    if (!window.confirm("Archiver la commande " + ref + " ? Elle disparaîtra de la liste, sans être supprimée.")) return;
    if (!API.enLigne) {
      var loc2 = lire(CLE_COMMANDES, {}) || {};
      if (!Object.prototype.hasOwnProperty.call(loc2, ref)) {
        dire("Commande introuvable dans le stockage local. Archivage annulé.", "ko");
        return;
      }
      delete loc2[ref];
      if (!ecrire(CLE_COMMANDES, loc2)) {
        dire("Archivage impossible : le stockage local a refusé l'écriture.", "ko");
        return;
      }
      ETAT.commandes = ETAT.commandes.filter(function (c) { return c.ref !== ref; });
      ETAT.recap = recapDemo();
      rendre();
      dire(ref + " archivée (démo)", "ok");
      return;
    }
    API.gestionSupprimerCommande(mdp(), ref).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Refusé.");
      ETAT.commandes = ETAT.commandes.filter(function (c) { return c.ref !== ref; });
      rendre();
      dire(ref + " archivée", "ok");
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  /* =======================================================
     VUE : ENVOIS POSTAUX
     Les envois réutilisent les étapes de commande existantes :
     0 reçue, 1 préparation, 2 prête à expédier, 3 expédiée,
     4 livrée. Aucun champ de suivi transporteur n'est inventé.
     ======================================================= */
  function rendreEnvois() {
    var tous = ETAT.commandes.filter(function (c) {
      return c.mode === "envoi" && c.statut !== "archivee" && c.statut !== "annulee";
    });
    var compte = {
      tous: tous.length,
      a_preparer: tous.filter(function (c) { return Number(c.etape || 0) <= 1; }).length,
      prets: tous.filter(function (c) { return Number(c.etape || 0) === 2; }).length,
      expedies: tous.filter(function (c) { return Number(c.etape || 0) === 3; }).length,
      livres: tous.filter(function (c) { return Number(c.etape || 0) >= 4; }).length
    };
    var filtres = [
      ["tous", "Tous les envois", compte.tous],
      ["a_preparer", "À préparer", compte.a_preparer],
      ["prets", "Prêts à expédier", compte.prets],
      ["expedies", "Expédiés", compte.expedies],
      ["livres", "Livrés", compte.livres]
    ];
    var l = tous.filter(function (c) {
      var e = Number(c.etape || 0);
      if (ETAT.filtreEnvoi === "a_preparer") return e <= 1;
      if (ETAT.filtreEnvoi === "prets") return e === 2;
      if (ETAT.filtreEnvoi === "expedies") return e === 3;
      if (ETAT.filtreEnvoi === "livres") return e >= 4;
      return true;
    }).sort(function (a, b) {
      return String(b.cree_le || "").localeCompare(String(a.cree_le || ""));
    });
    var nomsEtapes = ["Commande reçue", "En préparation", "Prêt à expédier", "Expédié", "Livré"];

    var html = '<div class="g-commandes-sousnav" role="group" aria-label="Commandes et envois">' +
      '<button type="button" data-command-view="commandes" aria-pressed="false">Commandes</button>' +
      '<button type="button" data-command-view="envois" aria-pressed="true">📦 Envois <span>' + compte.tous + '</span></button>' +
      '</div>' +
      '<section class="g-envois-intro">' +
      '<div><span class="g-envois-kicker">LOGISTIQUE · COLIS</span>' +
      '<h2>Gestion des envois</h2>' +
      '<p>Suivez la préparation et l’expédition des commandes envoyées par colis.</p></div>' +
      '<div class="g-envois-total"><b>' + compte.tous + '</b><span>envoi' + (compte.tous > 1 ? 's' : '') + '</span></div>' +
      '</section>' +
      '<div class="g-envois-stats">' +
        '<div><b>' + compte.a_preparer + '</b><span>À préparer</span></div>' +
        '<div><b>' + compte.prets + '</b><span>Prêts</span></div>' +
        '<div><b>' + compte.expedies + '</b><span>Expédiés</span></div>' +
        '<div><b>' + compte.livres + '</b><span>Livrés</span></div>' +
      '</div>' +
      '<div class="g-envois-filtres" role="group" aria-label="Filtrer les envois">' +
        filtres.map(function (f) {
          return '<button type="button" class="g-envoi-filtre' + (ETAT.filtreEnvoi === f[0] ? ' actif' : '') +
            '" data-envoifiltre="' + f[0] + '" aria-pressed="' + (ETAT.filtreEnvoi === f[0] ? 'true' : 'false') + '">' +
            f[1] + '<span>' + f[2] + '</span></button>';
        }).join('') +
      '</div>';

    if (!l.length) {
      html += '<div class="g-envois-vide"><span>📦</span><b>Aucun envoi dans cette catégorie</b>' +
        '<p>Les commandes en mode envoi apparaîtront ici dès leur création.</p></div>';
    } else {
      html += '<div class="g-envois-liste">' + l.map(function (c) {
        var e = Math.max(0, Math.min(4, Number(c.etape || 0)));
        var paye = c.paye_etat === 'recu';
        var paiement = libellePaie(c);
        var articles = (c.articles || []).map(function (a) {
          return '<li><b>' + esc(a.qte || 1) + ' ×</b> ' + esc(a.nom || 'Article') +
            (a.option ? ' <span>(' + esc(a.option) + ')</span>' : '') + '</li>';
        }).join('');
        html += '<article class="g-envoi-card">' +
          '<header class="g-envoi-card__head"><div><span class="g-envoi-ref">' + esc(c.ref) + '</span>' +
          '<span class="g-envoi-date">Reçu le ' + esc(heure(c.cree_le)) + '</span></div>' +
          '<strong>' + euros(c.total) + '</strong></header>' +
          '<div class="g-envoi-badges"><span class="g-envoi-status g-envoi-status--' + e + '">' + esc(nomsEtapes[e]) + '</span>' +
          '<span class="g-envoi-payment ' + (paye ? 'is-paid' : 'is-pending') + '">' + esc(paiement) + '</span></div>' +
          '<div class="g-envoi-progress" aria-label="Étape ' + (e + 1) + ' sur 5">' +
            [0,1,2,3,4].map(function (n) { return '<i class="' + (n <= e ? 'fait' : '') + '"></i>'; }).join('') +
          '</div>' +
          '<div class="g-envoi-details"><div><span>DESTINATAIRE</span><b>' + esc(c.client_nom || 'Client') + '</b>' +
          '<a href="tel:' + esc(c.client_tel || '') + '">' + esc(c.client_tel || 'Téléphone non renseigné') + '</a></div>' +
          '<div><span>ADRESSE D’ENVOI</span><b>' + esc(c.adresse || 'Adresse non renseignée') + '</b>' +
          '<small>' + esc([c.code_postal, c.ville].filter(Boolean).join(' ')) + '</small></div></div>' +
          '<details class="g-envoi-articles"><summary>Voir le contenu du colis</summary><ul>' + (articles || '<li>Articles non détaillés</li>') + '</ul>' +
          (c.note ? '<p>Note client : ' + esc(c.note) + '</p>' : '') + '</details>' +
          '<footer class="g-envoi-actions">' +
            '<button class="btn btn--fantome btn--mini" type="button" data-rec="' + esc(c.ref) + '" data-sens="-1"' + (e === 0 ? ' disabled' : '') + '>← Retour</button>' +
            (c.paye_etat === 'declare' ? '<button class="btn btn--fantome btn--mini" type="button" data-precu="' + esc(c.ref) + '">Confirmer le paiement</button>' : '') +
            '<button class="btn btn--accent btn--mini" type="button" data-rec="' + esc(c.ref) + '" data-sens="1"' +
              (e === 4 || (e >= 1 && !paye) ? ' disabled' : '') + '>' +
              (e === 0 ? 'Commencer la préparation →' : e === 1 ? 'Colis prêt →' : e === 2 ? 'Marquer expédié →' : e === 3 ? 'Confirmer livré →' : 'Terminé') + '</button>' +
          '</footer>' +
          (!paye && e >= 1 ? '<p class="g-envoi-warning">Le paiement doit être confirmé avant le passage à l’expédition.</p>' : '') +
          '</article>';
      }).join('') + '</div>';
    }
    $("#gCorpsGestion").innerHTML = html;
  }

  /* =======================================================
     VUE : CHIFFRES
     ======================================================= */
  function rendreRecap() {
    var r = ETAT.recap;
    if (!r) {
      $("#gCorpsGestion").innerHTML = '<div class="vide"><p class="vide__ico">📊</p><p>Chiffres indisponibles.</p></div>';
      return;
    }
    var c = r.chiffres || {};
    var jours = r.jours || [];
    var maxCa = jours.reduce(function (m, j) { return Math.max(m, Number(j.ca) || 0); }, 1);

    $("#gCorpsGestion").innerHTML =
      '<div class="g-chiffres" aria-label="Indicateurs du tableau de bord">' +
        '<button class="g-chiffre" type="button" data-gcarte="ca" aria-label="Voir les commandes prises en compte dans le chiffre d&#39;affaires">' +
          '<b>' + euros(c.chiffre) + '</b><span>Chiffre d\'affaires</span><small>Voir le détail <i aria-hidden="true">↗</i></small></button>' +
        '<button class="g-chiffre" type="button" data-gcarte="toutes" aria-label="Voir toutes les commandes">' +
          '<b>' + (c.commandes || 0) + '</b><span>Commandes</span><small>Voir les commandes <i aria-hidden="true">↗</i></small></button>' +
        '<button class="g-chiffre" type="button" data-gcarte="attente" aria-label="Voir les commandes à préparer">' +
          '<b>' + (c.attente || 0) + '</b><span>À préparer</span><small>Voir les commandes <i aria-hidden="true">↗</i></small></button>' +
        '<button class="g-chiffre" type="button" data-gcarte="livree" aria-label="Voir les commandes livrées">' +
          '<b>' + (c.livrees || 0) + '</b><span>Livrées</span><small>Voir les commandes <i aria-hidden="true">↗</i></small></button>' +
      '</div>' +
      (r.avis_en_attente
        ? '<div class="bandeau bandeau--accent">' + r.avis_en_attente + ' avis en attente de validation. ' +
          'Onglet Avis.</div>'
        : "") +
      '<h2 class="titre--sec" style="margin:20px 0 10px">14 derniers jours</h2>' +
      (jours.length
        ? '<div class="g-hist">' + jours.map(function (j) {
            var pct = Math.round(((Number(j.ca) || 0) / maxCa) * 100);
            var d = String(j.jour).split("-");
            return '<div class="g-jour">' +
              '<span class="g-jour__d">' + (d[2] || "") + "/" + (d[1] || "") + '</span>' +
              '<span class="g-jour__barre"><i style="width:' + Math.max(3, pct) + '%"></i></span>' +
              '<span class="g-jour__v">' + euros(j.ca) + ' · ' + j.nb + '</span></div>';
          }).join("") + '</div>'
        : '<div class="bandeau">Aucune commande sur la période.</div>');
  }

  /* =======================================================
     VUE : AVIS
     ======================================================= */
  function rendreAvis() {
    $("#gCorpsGestion").innerHTML = ETAT.avis.length
      ? ETAT.avis.map(function (a) {
          var n = Number(a.note) || 0;
          return '<article class="g-avis">' +
            '<div class="g-avis__tete">' +
              '<span><b>' + esc(a.auteur || "Anonyme") + '</b> ' +
              '<span class="g-avis__etoiles">' + "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n) + '</span></span>' +
              '<span class="g-avis__date">' + heure(a.cree_le) + '</span>' +
            '</div>' +
            '<p class="g-avis__texte">' + esc(a.texte || "") + '</p>' +
          '</article>';
        }).join("")
      : '<div class="vide"><p class="vide__ico">💬</p><p>Aucun avis publié.</p>' +
        '<p style="font-size:12.5px">Les avis arrivent non publiés : validez-les depuis l\'onglet Avis du SQL Editor, ' +
        'ou publiez-les avec <code>gestion_avis</code>.</p></div>';
  }

  /* =======================================================
     VUE : PARRAINAGE
     Le commerçant règle tout ici : activation, type de
     remise, montants, et coupe un code isolé si besoin.
     ======================================================= */
  function rendreParrainage() {
    var d = ETAT.parrainage;
    if (!d) {
      $("#gCorpsGestion").innerHTML = '<div class="vide"><p class="vide__ico">🎁</p>' +
        '<p>Le parrainage n\'est pas installé. Vérifiez que <code>schema.sql</code> a bien été exécuté.</p></div>';
      return;
    }
    var r = d.reglages || {};
    var c = d.chiffres || {};
    var codes = d.codes || [];
    var liens = d.liens || [];

    $("#gCorpsGestion").innerHTML =
      '<div class="r-bloc' + (r.actif ? ' r-bloc--accent' : '') + '">' +
        '<h2 class="r-titre">Parrainage ' + (r.actif ? '— ouvert' : '— fermé') + '</h2>' +
        '<p class="r-aide">Le client saisit le code d\'un ami : la remise s\'applique tout de suite ' +
          'sur sa commande. Les codes se génèrent seuls, à la première commande de chaque client.</p>' +
        '<label class="pr-inter"><span>Activer le parrainage</span>' +
          '<input type="checkbox" id="prActif" ' + (r.actif ? 'checked' : '') + '></label>' +
        '<span class="etiquette" style="margin-top:12px">Type de remise</span>' +
        '<div class="choix__ligne" id="prType">' +
          '<button class="option" type="button" data-prtype="pct" aria-pressed="' +
            (r.type !== 'fixe' ? 'true' : 'false') + '">Pourcentage</button>' +
          '<button class="option" type="button" data-prtype="fixe" aria-pressed="' +
            (r.type === 'fixe' ? 'true' : 'false') + '">Euros fixes</button>' +
        '</div>' +
        '<div class="bloc-champ"><label class="etiquette" for="prParrain">Le parrain touche</label>' +
          '<input class="champ" id="prParrain" type="number" step="0.5" value="' + esc(r.parrain) + '"></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="prFilleul">Le parrainé gagne</label>' +
          '<input class="champ" id="prFilleul" type="number" step="0.5" value="' + esc(r.filleul) + '"></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="prMinimum">À partir de (€ d\'achat)</label>' +
          '<input class="champ" id="prMinimum" type="number" step="1" value="' + esc(r.minimum) + '"></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="prMax">Remise maximale (€)</label>' +
          '<input class="champ" id="prMax" type="number" step="1" value="' + esc(r.max_remise) + '"></div>' +
        '<button class="btn btn--accent" type="button" id="prEnregistrer">Enregistrer les réglages</button>' +
        '<p class="r-aide">La remise du parrain n\'est acquise qu\'à la <b>première commande livrée</b> ' +
          'de son filleul : c\'est ce qui évite les faux comptes.</p>' +
      '</div>' +

      '<div class="pr-tuiles">' +
        '<div class="g-chiffre"><b>' + (c.codes || 0) + '</b><span>Codes créés</span></div>' +
        '<div class="g-chiffre"><b>' + (c.acquis || 0) + '</b><span>Parrainages aboutis</span></div>' +
        '<div class="g-chiffre"><b>' + euros(c.remises_filleuls) + '</b><span>Remises filleuls</span></div>' +
        '<div class="g-chiffre"><b>' + euros(c.remises_parrains) + '</b><span>Gains parrains</span></div>' +
      '</div>' +

      '<h2 class="titre--sec" style="margin:20px 0 10px">Codes des clients</h2>' +
      (codes.length ? codes.map(function (x) {
        return '<div class="pr-ligne' + (x.actif ? '' : ' pr-ligne--off') + '">' +
          '<span><span class="pr-ligne__code">' + esc(x.code) + '</span>' +
            '<span class="pr-ligne__meta">' + esc(x.nom || x.telephone || x.telegram_id || 'Client') +
            ' · ' + x.filleuls + ' filleul' + (Number(x.filleuls) > 1 ? 's' : '') +
            ' · gains ' + euros(x.gains) + '</span></span>' +
          '<button class="btn btn--fantome btn--mini" type="button" data-prcode="' + esc(x.code) + '" ' +
            'data-practif="' + (x.actif ? '0' : '1') + '">' + (x.actif ? 'Couper' : 'Relancer') + '</button>' +
        '</div>';
      }).join('') : '<div class="bandeau">Aucun code pour l\'instant : ils se créent à la première commande d\'un client.</div>') +

      '<h2 class="titre--sec" style="margin:20px 0 10px">Parrainages en cours</h2>' +
      (liens.length ? liens.map(function (y) {
        var acquis = y.etat === 'acquis';
        return '<div class="pr-ligne">' +
          '<span><span class="pr-ligne__code">' + esc(y.parrain) + '</span>' +
            '<span class="pr-ligne__meta"> → commande ' + esc(y.ref_filleul) +
            ' · filleul −' + euros(y.remise_filleul) + ' · parrain +' + euros(y.remise_parrain) + '</span></span>' +
          '<span class="g-cmd__fin" style="' + (acquis ? '' : 'opacity:.6') + '">' +
            (acquis ? 'Acquis' : 'En attente') + '</span>' +
        '</div>';
      }).join('') : '<div class="bandeau">Aucun parrainage utilisé pour l\'instant.</div>');
  }

  function enregistrerParrainage() {
    var type = "pct";
    $$("#prType [data-prtype]").forEach(function (b) {
      if (b.getAttribute("aria-pressed") === "true") type = b.getAttribute("data-prtype");
    });
    var r = {
      actif: $("#prActif") ? $("#prActif").checked : false,
      type: type,
      parrain: parseFloat(($("#prParrain") || {}).value || 0),
      filleul: parseFloat(($("#prFilleul") || {}).value || 0),
      minimum: parseFloat(($("#prMinimum") || {}).value || 0),
      max_remise: parseFloat(($("#prMax") || {}).value || 0)
    };
    if (!API.enLigne) {
      /* Hors ligne : le parrainage se règle dans le navigateur, comme
         le reste. La boutique le relit au démarrage. */
      var reg = {};
      try { reg = JSON.parse(localStorage.getItem("corner69.reglages.demo")) || {}; } catch (e) {}
      reg.parrainage = r;
      try { localStorage.setItem("corner69.reglages.demo", JSON.stringify(reg)); } catch (e) {}
      ETAT.parrainage = parrainageDemo();
      dire("Parrainage " + (r.actif ? "ouvert" : "fermé") + " — " +
        (r.type === "pct" ? r.filleul + " %" : r.filleul + " €") + " pour le filleul", "ok");
      rendre();
      return;
    }
    API.gestionParrainageEcrire(mdp(), r).then(function (x) {
      if (!x || !x.ok) throw new Error((x && x.erreur) || "Refusé.");
      dire("Réglages de parrainage enregistrés", "ok");
      return API.gestionParrainage(mdp()).then(function (d) {
        if (d && d.ok) { ETAT.parrainage = d; rendre(); }
      });
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  /* =======================================================
     VUE : CATALOGUE
     ======================================================= */
  /* =======================================================
     RÈGLEMENT CRYPTO
     Le commerçant saisit son adresse de wallet et le réseau.
     Le client la voit après sa commande, puis déclare son
     paiement. La boutique valide à la confirmation des fonds.
     ======================================================= */
  var CLE_CRYPTO = "corner69.crypto";

  function cryptoReglages() {
    try { return JSON.parse(localStorage.getItem(CLE_CRYPTO)) || {}; }
    catch (e) { return {}; }
  }
  function ecrireCrypto(o) {
    try { localStorage.setItem(CLE_CRYPTO, JSON.stringify(o)); } catch (e) {}
  }

  function blocCrypto() {
    var c = cryptoReglages();
    return '<div class="r-bloc">' +
      '<h2 class="r-titre">Règlement crypto</h2>' +
      '<p class="r-aide">Ces coordonnées s\'affichent au client après sa commande, ' +
        'quand il choisit de payer en crypto. Il déclare ensuite son paiement, ' +
        'et vous validez à la réception des fonds.</p>' +
      '<div class="bloc-champ"><label class="etiquette" for="cyAdr">Adresse du wallet</label>' +
        '<input class="champ" id="cyAdr" value="' + esc(c.adresse || "") + '" ' +
          'placeholder="bc1q… ou 0x…"></div>' +
      '<div style="display:flex;gap:9px">' +
        '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="cyRes">Réseau</label>' +
          '<input class="champ" id="cyRes" list="lRes" value="' + esc(c.reseau || "") + '" ' +
            'placeholder="Bitcoin"></div>' +
        '<datalist id="lRes"><option value="Bitcoin"><option value="Ethereum">' +
          '<option value="USDT (TRC20)"><option value="USDT (ERC20)"><option value="Litecoin"></datalist>' +
        '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="cyNom">Titulaire</label>' +
          '<input class="champ" id="cyNom" value="' + esc(c.titulaire || "") + '" placeholder="Nom affiché"></div>' +
      '</div>' +
      '<button class="btn btn--accent" type="button" id="cyEnregistrer">Enregistrer le wallet</button>' +
      (c.adresse
        ? '<p class="r-aide" style="margin-top:10px">Wallet actif : <b>' + esc(c.adresse) +
          '</b>' + (c.reseau ? ' (' + esc(c.reseau) + ')' : '') + '</p>'
        : '<p class="r-aide" style="margin-top:10px">Aucun wallet enregistré : le client ne ' +
          'recevra pas d\'adresse de paiement.</p>') +
    '</div>';
  }

  /* =======================================================
     LIVREURS ET TOURNÉES
     Le commerçant crée ses livreurs, leur donne un code, et
     assigne chaque commande à l'un d'eux. L'ordre de la tournée
     est celui qu'il décide : le livreur suit la liste.
     ======================================================= */
  var CLE_LIVREURS = "corner69.livreurs.perso";
  var CLE_ASSIGN = "corner69.assignations";

  function livreursPerso() {
    try {
      var l = JSON.parse(localStorage.getItem(CLE_LIVREURS));
      if (l && l.length) return l;
    } catch (e) {}
    return [{ code: "1234", nom: "Livreur", actif: true, vehicule: "Scooter" }];
  }
  function ecrireLivreurs(l) {
    try { localStorage.setItem(CLE_LIVREURS, JSON.stringify(l)); } catch (e) {}
  }
  function assignations() {
    try { return JSON.parse(localStorage.getItem(CLE_ASSIGN)) || {}; } catch (e) { return {}; }
  }
  function ecrireAssignations(a) {
    try { localStorage.setItem(CLE_ASSIGN, JSON.stringify(a)); } catch (e) {}
  }
  function libererCommandesLivreur(code) {
    var a = assignations();
    Object.keys(a).forEach(function (ref) {
      if (String(a[ref]) === String(code)) delete a[ref];
    });
    ecrireAssignations(a);
  }

  function rendreLivreurs() {
    var liste = livreursPerso();
    var a = assignations();
    var enCours = ETAT.commandes.filter(function (c) { return Number(c.etape) < 4 && c.mode === "livraison"; });
    /* L'ordre enregistré fait foi (il survit au rechargement de la page). */
    var ordreSauve = {};
    try { ordreSauve = JSON.parse(localStorage.getItem("corner69.ordre.tournee")) || {}; } catch (e) {}
    enCours = enCours.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) {
      var oa = ordreSauve[a.c.ref], ob = ordreSauve[b.c.ref];
      if (oa === undefined && ob === undefined) return a.i - b.i;
      if (oa === undefined) return 1;
      if (ob === undefined) return -1;
      return oa - ob;
    }).map(function (x) { return x.c; });

    $("#gCorpsGestion").innerHTML =
      '<div class="r-bloc r-bloc--accent">' +
        '<h2 class="r-titre">Ajouter un livreur</h2>' +
        '<p class="r-aide">Chacun a son code et son espace : il ne voit que sa tournée.</p>' +
        '<div style="display:flex;gap:9px">' +
          '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="lvNom">Nom</label>' +
            '<input class="champ" id="lvNom" placeholder="Karim"></div>' +
          '<div class="bloc-champ" style="flex:0 0 110px"><label class="etiquette" for="lvCode">Code</label>' +
            '<input class="champ" id="lvCode" inputmode="numeric" placeholder="4821"></div>' +
        '</div>' +
        '<label class="r-toggle-line" style="margin:8px 0"><span><b>Voir les montants</b><small>Sinon, le livreur ne voit aucun prix.</small></span><input type="checkbox" id="lvVoirMontants"></label>' +
        '<label class="r-toggle-line" style="margin:8px 0"><span><b>Voir les articles</b><small>Sinon, le livreur ne voit pas le contenu.</small></span><input type="checkbox" id="lvVoirArticles"></label>' +
        '<button class="btn btn--accent" type="button" id="lvAjouter">Créer le livreur</button>' +
      '</div>' +

      '<h2 class="titre--sec" style="margin:20px 0 10px">' + liste.length + ' livreur(s)</h2>' +
      liste.map(function (l) {
        var nb = enCours.filter(function (c) { return a[c.ref] === l.code; }).length;
        return '<div class="g-prod' + (l.actif === false ? ' g-prod--off' : '') + '">' +
          '<span class="g-prod__ico">🛵</span>' +
          '<span class="g-prod__nom"><b>' + esc(l.nom) + '</b>' +
            '<span class="g-prod__meta">code ' + esc(l.code) + ' · ' +
            nb + ' course' + (nb > 1 ? "s" : "") + ' en cours</span></span>' +
          '<span style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button class="btn btn--fantome btn--mini" type="button" data-lvvis="voir_montants" data-lvcode="' + esc(l.code) + '">' + (l.voir_montants ? '💶 Montants : oui' : '💶 Montants : non') + '</button>' +
            '<button class="btn btn--fantome btn--mini" type="button" data-lvvis="voir_articles" data-lvcode="' + esc(l.code) + '">' + (l.voir_articles ? '🧺 Articles : oui' : '🧺 Articles : non') + '</button>' +
            '<button class="btn btn--fantome btn--mini" type="button" data-lvactif="' + esc(l.code) + '" ' +
              'data-vers="' + (l.actif === false ? "1" : "0") + '">' +
              (l.actif === false ? "Relancer" : "Couper") + '</button>' +
            (liste.length > 1
              ? '<button class="btn btn--fantome btn--mini" type="button" data-lvsuppr="' + esc(l.code) + '">Suppr.</button>'
              : "") +
          '</span>' +
        '</div>';
      }).join("") +

      '<h2 class="titre--sec" style="margin:22px 0 10px">Tournées en cours</h2>' +
      '<p class="r-aide" style="margin-bottom:10px">Assignez chaque commande, et rangez-les dans ' +
        'l\'ordre où le livreur doit les faire. Le premier de la liste est sa première course.</p>' +
      (enCours.length
        ? enCours.map(function (c, i) {
            var ass = a[c.ref] || "";
            return '<div class="g-prod">' +
              '<span class="g-prod__ico">' + (i + 1) + '</span>' +
              '<span class="g-prod__nom"><b>' + esc(c.ref) + '</b>' +
                '<span class="g-prod__meta">' + esc(c.client_nom || "") + ' · ' +
                esc([c.adresse, c.ville].filter(Boolean).join(", ")) + '</span></span>' +
              '<span style="display:flex;gap:6px;align-items:center">' +
                '<select class="champ" style="width:auto;padding:7px 9px;font-size:12.5px" ' +
                  'data-assigne="' + esc(c.ref) + '">' +
                  '<option value="">— personne —</option>' +
                  liste.filter(function (l) { return l.actif !== false; }).map(function (l) {
                    return '<option value="' + esc(l.code) + '"' +
                      (ass === l.code ? " selected" : "") + '>' + esc(l.nom) + '</option>';
                  }).join("") +
                '</select>' +
                '<button class="btn btn--fantome btn--mini" type="button" data-monte="' + esc(c.ref) + '"' +
                  (i === 0 ? " disabled" : "") + '>↑</button>' +
                '<button class="btn btn--fantome btn--mini" type="button" data-descend="' + esc(c.ref) + '"' +
                  (i === enCours.length - 1 ? " disabled" : "") + '>↓</button>' +
              '</span>' +
            '</div>';
          }).join("")
        : '<div class="bandeau">Aucune commande en cours à assigner.</div>');
  }

  function ajouterLivreur() {
    var nom = ((document.getElementById("lvNom") || {}).value || "").trim();
    var code = ((document.getElementById("lvCode") || {}).value || "").replace(/\D/g, "");
    if (nom.length < 2) { dire("Indiquez un nom.", "ko"); return; }
    if (code.length < 3) { dire("Le code doit faire 3 chiffres minimum.", "ko"); return; }
    var liste = livreursPerso();
    if (liste.some(function (l) { return l.code === code; })) {
      dire("Ce code est déjà pris.", "ko");
      return;
    }
    liste.push({ code: code, nom: nom, actif: true, vehicule: "",
      voir_montants: !!(document.getElementById("lvVoirMontants") || {}).checked,
      voir_articles: !!(document.getElementById("lvVoirArticles") || {}).checked });
    ecrireLivreurs(liste);
    dire(nom + " créé, code " + code, "ok");
    rendreLivreurs();
  }

  /* =======================================================
     ÉDITEUR DE CATALOGUE
     Le commerçant gère ses produits et ses rayons ici, sans
     passer par le SQL. En démonstration, tout s'écrit dans le
     navigateur ; en ligne, les RPC de gestion prennent le relais.
     ======================================================= */
  var CLE_PRODUITS = "corner69.produits.perso";
  var CLE_BANDEAU = "corner69.bandeau";

  /* ---------- Réduire une photo avant de la ranger ----------
     Une photo d'iPhone pèse 3 à 5 Mo ; le stockage du navigateur
     plafonne à 5 Mo au total. On ramène son plus grand côté à 900 px en
     JPEG, ce qui donne généralement 60 à 120 Ko : utilisable, et plusieurs
     photos tiennent dans le catalogue. */
  function reduireImage(fichier, maxi, qualite) {
    maxi = maxi || 900;
    qualite = qualite || 0.8;
    return new Promise(function (resoudre, refuser) {
      var lecteur = new FileReader();
      lecteur.onload = function () {
        var img = new Image();
        img.onload = function () {
          var l = img.width, h = img.height;
          /* Limiter le PLUS GRAND côté : une photo portrait iPhone ne doit
             pas conserver 3000–4000 px de haut simplement parce qu'elle est étroite. */
          var ratio = Math.min(1, maxi / Math.max(l, h));
          l = Math.max(1, Math.round(l * ratio));
          h = Math.max(1, Math.round(h * ratio));
          var c = document.createElement("canvas");
          c.width = l; c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, l, h);
          resoudre(c.toDataURL("image/jpeg", qualite));
        };
        img.onerror = function () { refuser(new Error("Image illisible.")); };
        img.src = lecteur.result;
      };
      lecteur.onerror = function () { refuser(new Error("Lecture impossible.")); };
      lecteur.readAsDataURL(fichier);
    });
  }

  /* ---------- Le bandeau d'accroche ----------
     Une photo en avant, comme les grandes enseignes. Activé par un
     interrupteur dans la page de gestion. */
  function bandeauReglages() {
    try { return JSON.parse(localStorage.getItem(CLE_BANDEAU)) || {}; }
    catch (e) { return {}; }
  }
  function ecrireBandeau(o) {
    localStorage.setItem(CLE_BANDEAU, JSON.stringify(o));
  }

  function produitsLocaux() {
    try {
      var l = JSON.parse(localStorage.getItem(CLE_PRODUITS));
      if (Array.isArray(l)) return l;
    } catch (e) {}
    return null;
  }
  function ecrireProduits(liste) {
    try {
      var contenu = JSON.stringify(liste);
      localStorage.setItem(CLE_PRODUITS, contenu);
      return localStorage.getItem(CLE_PRODUITS) === contenu;
    } catch (e) {
      return false;
    }
  }
  function catalogueEditable() {
    var local = produitsLocaux();
    if (local) return local;
    return (window.CORNER69_PRODUITS || []).map(function (p, i) {
      return {
        id: p.id, nom: p.nom, rayon: p.rayon, emoji: p.emoji || "🛒",
        format: p.format || "", prix: Number(p.prix) || 0,
        stock: p.stock || "disponible", badge: p.badge || "",
        description: p.description || "", position: i,
        options: Array.isArray(p.options) ? p.options.map(function (o) {
          return { id: o.id || "std", nom: o.nom || "", prix: Number(o.prix) || 0 };
        }) : [],
        medias: Array.isArray(p.medias) ? p.medias.filter(function (m) { return typeof m === "string"; }) : [],
        video: p.video || (Array.isArray(p.medias) ? (p.medias.filter(function (m) { return m && typeof m === "object" && m.video; })[0] || {}).video : "") || "",
        en_avant: !!p.en_avant
      };
    });
  }

  function rendreEditeur() {
    var liste = catalogueEditable();
    var rayons = {};
    liste.forEach(function (p) { rayons[p.rayon] = (rayons[p.rayon] || 0) + 1; });

    /* Le formulaire sert à deux choses : ajouter, ou corriger un
       produit existant. Les champs se pré-remplissent dans le
       second cas, et le titre change. */
    var ed = produitEnEdition;
    var v = ed || { nom: "", rayon: "", emoji: "☕", prix: "", format: "", description: "", options: [] };
    var optionsTexte = (v.options && v.options.length ? v.options : [{ nom: v.format || "", prix: v.prix || "" }])
      .map(function (o) { return (o.nom || "") + " | " + (o.prix === undefined ? "" : o.prix); }).join("\n");

    $("#gCorpsGestion").innerHTML =
      '<div class="r-bloc r-bloc--accent">' +
        '<h2 class="r-titre">' + (ed ? "Modifier le produit" : "Ajouter un produit") + '</h2>' +
        '<p class="r-aide">' + (ed
          ? "Corrigez ce qui doit l\'être, puis enregistrez. La boutique suit aussitôt."
          : "Il apparaît aussitôt dans la boutique. En mode démonstration, " +
            "il reste dans ce navigateur ; en ligne, il part dans la base.") + '</p>' +
        '<div class="bloc-champ"><label class="etiquette" for="pNom">Nom</label>' +
          '<input class="champ" id="pNom" value="' + esc(v.nom) + '" placeholder="Kenya Nyeri"></div>' +
        '<div style="display:flex;gap:9px">' +
          '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="pRayon">Rayon</label>' +
            '<input class="champ" id="pRayon" list="lRayons" value="' + esc(v.rayon) +
              '" placeholder="cafes-grains"></div>' +
          '<div class="bloc-champ" style="flex:0 0 110px"><label class="etiquette" for="pEmoji">Emoji</label>' +
            '<input class="champ" id="pEmoji" value="' + esc(v.emoji || "☕") + '"></div>' +
        '</div>' +
        '<datalist id="lRayons">' + Object.keys(rayons).map(function (r) {
          return '<option value="' + esc(r) + '">';
        }).join("") + '</datalist>' +
        '<div style="display:flex;gap:9px">' +
          '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="pPrix">Prix (€)</label>' +
            '<input class="champ" id="pPrix" type="number" step="0.10" value="' +
              esc(v.prix === "" ? "" : v.prix) + '" placeholder="12.90"></div>' +
          '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="pFormat">Format</label>' +
            '<input class="champ" id="pFormat" value="' + esc(v.format || "") + '" placeholder="250 g"></div>' +
        '</div>' +
        '<div class="bloc-champ"><label class="etiquette" for="pDesc">Description</label>' +
          '<textarea class="champ" id="pDesc" rows="2" placeholder="Notes, origine, conseils…">' +
            esc(v.description || "") + '</textarea></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="pOptions">Variantes / formats et prix</label>' +
          '<textarea class="champ" id="pOptions" rows="3" placeholder="250 g | 12.90\n1 kg | 39.90">' +
            esc(optionsTexte) + '</textarea>' +
          '<p class="r-aide">Une variante par ligne, au format : nom | prix. Laissez une seule ligne pour un produit sans variante.</p></div>' +

        '<div class="bloc-champ">' +
          '<label class="etiquette" for="pPhoto">Photos du produit</label>' +
          '<input class="champ" id="pPhoto" type="file" accept="image/*" multiple>' +
          '<p class="r-aide">Elles sont réduites automatiquement. ' +
            'Le stockage du navigateur plafonne à 5 Mo : trois ou quatre photos suffisent.</p>' +
          '<div class="apercu-medias" id="pApercu"></div>' +
        '</div>' +

        '<div class="bloc-champ">' +
          '<label class="etiquette" for="pVideo">Vidéo (lien ou fichier)</label>' +
          '<input class="champ" id="pVideo" value="' + esc(v.video || "") + '" placeholder="https://youtube.com/watch?v=…">' +
          '<input class="champ" id="pVideoFichier" type="file" accept="video/*" style="margin-top:7px">' +
          '<p class="r-aide">Un lien YouTube ou Vimeo passe par le lecteur, sans stockage. ' +
            'Un fichier vidéo doit rester très court : le navigateur en garde une copie.</p>' +
        '</div>' +

        '<label class="pr-inter"><span>Mettre ce produit en avant dans le bandeau' +
          '<br><small class="r-aide" style="margin:0">Il s\'affichera en grand en haut du catalogue.</small></span>' +
          '<input type="checkbox" id="pEnAvant" ' + (v.en_avant ? 'checked' : '') + '></label>' +

        '<button class="btn btn--accent" type="button" id="pAjouter">' +
          (ed ? "Enregistrer les modifications" : "Ajouter au catalogue") + '</button>' +
        (ed ? '<button class="btn btn--fantome" style="margin-top:9px" type="button" id="pAnnuler">' +
              'Annuler la modification</button>' : "") +
      '</div>' +

      blocBandeau(liste) +
      '<h2 class="titre--sec" style="margin:20px 0 10px">' + liste.length + ' produits</h2>' +
      liste.map(function (p) {
        var rupture = p.stock === "rupture";
        return '<div class="g-prod' + (rupture ? ' g-prod--off' : '') + '">' +
          '<span class="g-prod__ico">' + esc(p.emoji || "🛒") + '</span>' +
          '<span class="g-prod__nom"><b>' + esc(p.nom) + '</b>' +
            '<span class="g-prod__meta">' + esc(p.rayon) + ' · ' + esc(p.format || "") +
            ' · ' + euros(p.prix) + (rupture ? ' · épuisé' : '') + '</span></span>' +
          '<span style="display:flex;gap:6px">' +
            '<button class="btn btn--accent btn--mini" type="button" data-pmodif="' + esc(p.id) + '">Modifier</button>' +
            '<button class="btn btn--fantome btn--mini" type="button" data-pstock="' + esc(p.id) + '" ' +
              'data-vers="' + (rupture ? "disponible" : "rupture") + '">' +
              (rupture ? "Remettre" : "Épuiser") + '</button>' +
            '<button class="btn btn--fantome btn--mini" type="button" data-psuppr="' + esc(p.id) + '">Suppr.</button>' +
          '</span>' +
        '</div>';
      }).join("") +
      '<p class="r-aide" style="margin-top:14px">Les rayons se déduisent des produits : ' +
        'nommez un rayon en ajoutant un produit, il apparaît dans les filtres de la boutique.</p>';
  }

  var mediasEnAttente = [];
  /* Le produit en cours de modification. Vide = on ajoute. */
  var produitEnEdition = null;

  function produitParId(id) {
    var l = catalogueEditable();
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }

  /* Ouvre le formulaire pré-rempli avec le produit choisi. */
  function ouvrirEdition(id) {
    var p = produitParId(id);
    if (!p) { dire("Produit introuvable.", "ko"); return; }
    produitEnEdition = p;
    mediasEnAttente = (p.medias && p.medias.filter(function (m) { return typeof m === "string"; }).slice()) || [];
    rendreEditeur();
    apercuMedias();
    var t = document.getElementById("pNom");
    if (t) { t.focus(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    dire("Modification de « " + p.nom + " » — corrigez puis enregistrez", "");
  }

  function annulerEdition() {
    produitEnEdition = null;
    mediasEnAttente = [];
    rendreEditeur();
    dire("Modification annulée", "");
  }

  /* =======================================================
     PHOTOS DU PRODUIT
     Le formulaire laisse choisir des photos, mais rien ne les
     traitait : ni lecture, ni réduction, ni rangement. On
     compresse ici, dans le navigateur, avant de garder quoi que
     ce soit — le stockage local plafonne à 5 Mo pour tout le
     site, une photo d'iPhone brute le remplirait à elle seule.
     ======================================================= */
  var PHOTO_MAX = 1100;      /* côté le plus long, en pixels */
  var PHOTO_QUALITE = 0.78;  /* JPEG : bon compromis netteté/poids */

  function compresserImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) {
        reject(new Error("Ce fichier n'est pas une image."));
        return;
      }
      var lecteur = new FileReader();
      lecteur.onerror = function () { reject(new Error("Lecture impossible.")); };
      lecteur.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("Image illisible.")); };
        img.onload = function () {
          var l = img.width, h = img.height;
          var ratio = Math.min(1, PHOTO_MAX / Math.max(l, h));
          var cw = Math.max(1, Math.round(l * ratio));
          var ch = Math.max(1, Math.round(h * ratio));
          var cv = document.createElement("canvas");
          cv.width = cw; cv.height = ch;
          var ctx = cv.getContext("2d");
          ctx.drawImage(img, 0, 0, cw, ch);
          try {
            resolve(cv.toDataURL("image/jpeg", PHOTO_QUALITE));
          } catch (e) {
            /* toDataURL échoue sur une image venue d'ailleurs (CORS). */
            reject(new Error("Image protégée : impossible à copier."));
          }
        };
        img.src = lecteur.result;
      };
      lecteur.readAsDataURL(file);
    });
  }

  function apercuMedias() {
    var zone = document.getElementById("pApercu");
    if (!zone) return;
    if (!mediasEnAttente.length) {
      zone.innerHTML = '<span class="r-aide">Aucune photo pour l\'instant.</span>';
      return;
    }
    zone.innerHTML = mediasEnAttente.map(function (m, i) {
      return '<span class="media-vue">' +
        '<img src="' + m + '" alt="">' +
        '<button type="button" data-media-retire="' + i + '" aria-label="Retirer">✕</button>' +
        (i === 0 ? '<span class="media-vue__tete">en avant</span>' : "") +
      '</span>';
    }).join("");
  }

  function ajouterMedias(fichiers) {
    var restants = Math.max(0, 4 - mediasEnAttente.length);
    if (!restants) { dire("Quatre photos au maximum.", "ko"); return; }
    var lot = Array.prototype.slice.call(fichiers).slice(0, restants);
    if (fichiers.length > restants) {
      dire("Seules " + restants + " photo(s) ajoutée(s) : le maximum est de 4.", "");
    }
    var faites = 0;
    lot.forEach(function (f) {
      compresserImage(f).then(function (data) {
        mediasEnAttente.push(data);
        apercuMedias();
        faites++;
        if (faites === lot.length) dire(faites + " photo(s) ajoutée(s)", "ok");
      }).catch(function (e) {
        dire("Photo ignorée : " + e.message, "ko");
      });
    });
  }

  function retirerMedia(i) {
    mediasEnAttente.splice(i, 1);
    apercuMedias();
  }

  /* L'interrupteur du bandeau, et le choix du produit mis en avant. */
  var mediasBandeauEnAttente = [];
  function blocBandeau(liste) {
    var b = bandeauReglages();
    var mediasBandeau = Array.isArray(b.medias) ? b.medias.filter(function (m) { return typeof m === "string"; }) : (b.photo ? [b.photo] : []);
    mediasBandeauEnAttente = mediasBandeau.slice();
    var actif = !!b.actif;
    return '<div class="r-bloc' + (actif ? ' r-bloc--accent' : '') + '">' +
      '<h2 class="r-titre">Bandeau d\'accueil</h2>' +
      '<p class="r-aide">Une seule grande image, affichée en haut du catalogue. Elle reste entière et ne déforme pas la mise en page.</p>' +
      '<label class="pr-inter"><span>Activer le bandeau</span>' +
        '<input type="checkbox" id="bActif" ' + (actif ? 'checked' : '') + '></label>' +
      '<div class="bloc-champ" style="margin-top:11px">' +
        '<label class="etiquette" for="bProduit">Produit associé (facultatif)</label>' +
        '<select class="champ" id="bProduit"><option value="">— aucun produit associé —</option>' +
          liste.map(function (p) { return '<option value="' + esc(p.id) + '"' + (b.produit === p.id ? ' selected' : '') + '>' + esc(p.nom) + '</option>'; }).join("") +
        '</select></div>' +
      '<div class="bloc-champ"><label class="etiquette" for="bTitre">Titre (optionnel)</label>' +
        '<input class="champ" id="bTitre" value="' + esc(b.titre || "") + '" placeholder="Notre sélection"></div>' +
      '<div class="bloc-champ"><label class="etiquette" for="bTexte">Accroche (optionnel)</label>' +
        '<input class="champ" id="bTexte" value="' + esc(b.texte || "") + '" placeholder="Découvrez notre sélection"></div>' +
      '<div class="bloc-champ"><label class="etiquette" for="bPhoto">Photos du catalogue / bannières</label>' +
        '<input class="champ" id="bPhoto" type="file" accept="image/*" multiple>' +
        '<p class="r-aide">Ajoutez jusqu’à 4 photos. Elles sont optimisées avant enregistrement ; la première sert de visuel principal.</p>' +
        '<div class="apercu-medias" id="bApercu">' + (mediasBandeau.length ? mediasBandeau.map(function (src, i) { return '<span class="media-vue"><img src="' + esc(src) + '" alt="Visuel catalogue ' + (i + 1) + '"><button type="button" data-bmedia-retire="' + i + '" aria-label="Retirer">✕</button>' + (i === 0 ? '<span class="media-vue__tete">principal</span>' : '') + '</span>'; }).join('') : '<span class="r-aide">Aucune image choisie.</span>') +
        '</div></div>' +
      '<div class="bloc-champ"><label class="etiquette" for="bVideo">Vidéo du catalogue (lien ou fichier)</label>' +
        '<input class="champ" id="bVideo" value="' + esc(b.video || '') + '" placeholder="Lien YouTube ou Vimeo">' +
        '<input class="champ" id="bVideoFichier" type="file" accept="video/mp4,video/webm,video/quicktime" style="margin-top:7px">' +
        '<p class="r-aide">Fichier vidéo limité à 1,5 Mo en mode démo local. Pour une vidéo plus lourde, utilisez un lien YouTube ou Vimeo.</p></div>' +
      '<button class="btn btn--accent" type="button" id="bEnregistrer">Enregistrer le bandeau</button>' +
    '</div>';
  }

  function enregistrerBandeau() {
    var ancien = bandeauReglages();
    var b = {
      actif: !!(document.getElementById("bActif") || {}).checked,
      produit: ((document.getElementById("bProduit") || {}).value || ""),
      titre: ((document.getElementById("bTitre") || {}).value || "").trim(),
      texte: ((document.getElementById("bTexte") || {}).value || "").trim(),
      medias: mediasBandeauEnAttente.slice(0, 4),
      photo: mediasBandeauEnAttente[0] || ancien.photo || "",
      video: ((document.getElementById("bVideo") || {}).value || ancien.video || "").trim()
    };
    if (b.actif && !b.photo && !b.produit) { dire("Ajoutez une image ou associez un produit avec une photo.", "ko"); return; }
    try { ecrireBandeau(b); } catch (e) { dire("Enregistrement impossible : stockage du navigateur plein.", "ko"); return; }
    dire("Bandeau enregistré. Rechargez la boutique pour voir le résultat.", "ok");
    rendreEditeur();
  }

  function ajouterProduit() {
    var nom = (document.getElementById("pNom") || {}).value || "";
    var rayon = (document.getElementById("pRayon") || {}).value || "divers";
    var prix = parseFloat((document.getElementById("pPrix") || {}).value || "0");
    if (nom.trim().length < 2) { dire("Indiquez un nom de produit.", "ko"); return; }
    if (!isFinite(prix) || prix <= 0) { dire("Indiquez un prix valide.", "ko"); return; }
    var lignesOptions = ((document.getElementById("pOptions") || {}).value || "").split(/\r?\n/);
    var options = [];
    for (var oi = 0; oi < lignesOptions.length; oi++) {
      var ligne = lignesOptions[oi].trim();
      if (!ligne) continue;
      var morceaux = ligne.split("|");
      var nomOption = (morceaux[0] || "").trim();
      var prixOption = Number((morceaux[1] || "").trim().replace(",", "."));
      if (!nomOption || !isFinite(prixOption) || prixOption <= 0) {
        dire("Variante invalide à la ligne " + (oi + 1) + ". Utilisez : nom | prix.", "ko"); return;
      }
      var baseIdOption = nomOption.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || ("option-" + oi);
      var idOption = baseIdOption;
      var suffixeOption = 2;
      while (options.some(function (existante) { return existante.id === idOption; })) {
        idOption = baseIdOption + "-" + suffixeOption;
        suffixeOption++;
      }
      options.push({ id: idOption, nom: nomOption, prix: prixOption });
    }
    if (!options.length) options.push({ id: "std", nom: ((document.getElementById("pFormat") || {}).value || "Standard").trim(), prix: prix });

    var liste = catalogueEditable();

    /* Modification d'un produit existant : on remplace ses valeurs
       sans toucher à son identifiant, sinon le panier et les
       commandes en cours perdraient la référence. */
    if (produitEnEdition) {
      for (var k = 0; k < liste.length; k++) {
        if (liste[k].id !== produitEnEdition.id) continue;
        liste[k].nom = nom.trim();
        liste[k].rayon = rayon.trim() || "divers";
        liste[k].emoji = ((document.getElementById("pEmoji") || {}).value || "🛒").trim();
        liste[k].format = ((document.getElementById("pFormat") || {}).value || "").trim();
        liste[k].prix = prix;
        liste[k].description = ((document.getElementById("pDesc") || {}).value || "").trim();
        liste[k].medias = mediasEnAttente.filter(function (m) { return typeof m === "string"; });
        liste[k].video = ((document.getElementById("pVideo") || {}).value || "").trim();
        liste[k].en_avant = !!(document.getElementById("pEnAvant") || {}).checked;
        liste[k].options = options;
        break;
      }
      if (!ecrireProduits(liste)) {
        dire("Enregistrement impossible : le stockage local est plein ou indisponible. Aucune modification confirmée.", "ko"); return;
      }
      dire("« " + nom.trim() + " » mis à jour", "ok");
      produitEnEdition = null;
      mediasEnAttente = [];
      rendreEditeur();
      return;
    }

    var id = nom.trim().toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id) id = "produit-" + Date.now();
    while (liste.some(function (x) { return x.id === id; })) id = id + "-2";

    var medias = mediasEnAttente.slice();
    if (medias.length > 4) medias = medias.slice(0, 4);
    var video = ((document.getElementById("pVideo") || {}).value || "").trim();
    var enAvant = !!(document.getElementById("pEnAvant") || {}).checked;
    var nouveau = {
      id: id, nom: nom.trim(), rayon: rayon.trim() || "divers",
      emoji: ((document.getElementById("pEmoji") || {}).value || "🛒").trim(),
      format: ((document.getElementById("pFormat") || {}).value || "").trim(),
      prix: prix, stock: "disponible", badge: "",
      description: ((document.getElementById("pDesc") || {}).value || "").trim(),
      medias: medias.filter(function (m) { return typeof m === "string"; }), video: video, en_avant: enAvant,
      options: options, position: liste.length
    };
    liste.push(nouveau);
    if (!ecrireProduits(liste)) {
      dire("Stockage plein ou indisponible : retirez une photo ou une vidéo et réessayez. Produit non confirmé.", "ko");
      return;
    }
    if (enAvant) {
      var b = bandeauReglages();
      b.produit = id;
      try { ecrireBandeau(b); } catch (e) { dire("Produit ajouté, mais le bandeau n'a pas pu être actualisé : stockage plein.", "ko"); }
    }
    mediasEnAttente = [];
    dire(nom.trim() + " ajouté au catalogue", "ok");
    rendreEditeur();
  }

  function rendreCatalogue() {
    $("#gCorpsGestion").innerHTML =
      '<div class="bandeau">' + ETAT.produits.length + ' produits en ligne.</div>' +
      ETAT.produits.map(function (p) {
        var rupture = p.stock === "rupture";
        return '<div class="g-prod">' +
          '<span class="g-prod__ico">' + esc(p.emoji || "🛒") + '</span>' +
          '<span class="g-prod__nom"><b>' + esc(p.nom) + '</b>' +
          '<span class="g-prod__meta">' + esc(p.format || "") + ' · ' + euros(p.prix) +
          (rupture ? ' · <span style="color:var(--c-alerte)">Épuisé</span>' : "") + '</span></span>' +
          '<button class="btn btn--fantome btn--mini" type="button" data-bascule="' + esc(p.id) + '" ' +
            'data-stock="' + (rupture ? "disponible" : "rupture") + '">' +
            (rupture ? "Remettre" : "Épuiser") + '</button>' +
        '</div>';
      }).join("") +
      '<p class="plomb" style="margin-top:16px;font-size:12px">' +
        'Ajouter ou modifier un produit se fait par SQL : voir le README, section « Gérer la boutique ».</p>';
  }

  /* Valider un paiement, en démonstration. */
  function validerPaieDemo(ref, recu) {
    var loc = lire(CLE_COMMANDES, {}) || {};
    var etat = recu ? "recu" : "attendu";
    if (!loc[ref]) {
      dire("Commande introuvable dans le stockage local. Paiement inchangé.", "ko");
      return;
    }
    loc[ref].paye_etat = etat;
    if (!ecrire(CLE_COMMANDES, loc)) {
      dire("Impossible d'enregistrer le changement de paiement. Aucun changement appliqué.", "ko");
      return;
    }
    for (var i = 0; i < ETAT.commandes.length; i++) {
      if (ETAT.commandes[i].ref === ref) ETAT.commandes[i].paye_etat = etat;
    }
    dire(ref + (recu ? " : paiement reçu" : " : remis en attente"), "ok");
    ETAT.recap = recapDemo();
    rendre();
  }

  function basculerStock(id, stock) {
    API.gestionProduitStock(mdp(), id, stock).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Refusé.");
      for (var i = 0; i < ETAT.produits.length; i++) if (ETAT.produits[i].id === id) ETAT.produits[i].stock = stock;
      rendre();
      dire("Stock mis à jour", "ok");
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  /* =======================================================
     ÉVÉNEMENTS
     ======================================================= */
  /* Le véhicule et le mot pour le livreur se sauvent dès la saisie :
     le commerçant n'a pas à cliquer sur un bouton d'enregistrement. */
  document.addEventListener("change", function (e) {
    if (!e.target) return;

    var a0 = e.target.getAttribute && e.target.getAttribute("data-assigne");
    if (a0) {
      var m0 = assignations();
      m0[a0] = e.target.value;
      ecrireAssignations(m0);
      dire("Tournée assignée pour " + a0, "ok");
      return;
    }
    var v = e.target.getAttribute && e.target.getAttribute("data-vehicule");
    if (v) {
      try {
        var m = JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {};
        m[v] = e.target.value;
        localStorage.setItem("corner69.vehicule.cmd", JSON.stringify(m));
      } catch (err) {}
      dire("Véhicule enregistré pour " + v, "ok");
      return;
    }
    var mm = e.target.getAttribute && e.target.getAttribute("data-message");
    if (mm) {
      try {
        var l = JSON.parse(localStorage.getItem("corner69.messages.livreur")) || {};
        l[mm] = e.target.value.slice(0, 400);
        localStorage.setItem("corner69.messages.livreur", JSON.stringify(l));
      } catch (err) {}
      dire("Mot pour le livreur enregistré", "ok");
    }
  });

  /* Le champ photo : dès qu'un fichier est choisi, on le réduit
     et on l'affiche. Sans cet écouteur, la photo n'était jamais lue. */
  document.addEventListener("change", function (e) {
    if (!e.target) return;
    if (e.target.id === "bPhoto" && e.target.files && e.target.files.length) {
      var libresB = Math.max(0, 4 - mediasBandeauEnAttente.length);
      Array.prototype.slice.call(e.target.files).slice(0, libresB).forEach(function (f) {
        reduireImage(f, 1400, 0.82).then(function (data) {
          mediasBandeauEnAttente.push(data);
          var zone = document.getElementById("bApercu");
          if (zone) zone.innerHTML = mediasBandeauEnAttente.map(function (src, i) { return '<span class="media-vue"><img src="' + esc(src) + '" alt="Visuel catalogue ' + (i + 1) + '"><button type="button" data-bmedia-retire="' + i + '" aria-label="Retirer">✕</button>' + (i === 0 ? '<span class="media-vue__tete">principal</span>' : '') + '</span>'; }).join('');
          dire("Photo de catalogue ajoutée", "ok");
        }).catch(function (err) { dire("Photo ignorée : " + err.message, "ko"); });
      });
      if (e.target.files.length > libresB) dire("Quatre photos maximum pour le bandeau.", "ko");
      e.target.value = "";
      return;
    }
    if (e.target.id === "bVideoFichier" && e.target.files && e.target.files.length) {
      var bv = e.target.files[0];
      if (!/^video\/(mp4|webm|quicktime)$/.test(bv.type) || bv.size > 1500000) {
        dire("Vidéo refusée : formats MP4, WebM ou MOV, 1,5 Mo maximum en démo locale.", "ko"); e.target.value = ""; return;
      }
      var br = new FileReader();
      br.onload = function () { var field = document.getElementById("bVideo"); if (field) field.value = br.result; dire("Vidéo du catalogue ajoutée", "ok"); };
      br.onerror = function () { dire("Lecture de la vidéo impossible.", "ko"); };
      br.readAsDataURL(bv); e.target.value = ""; return;
    }
    if (e.target.id === "pPhoto" && e.target.files && e.target.files.length) {
      ajouterMedias(e.target.files);
      e.target.value = "";
      return;
    }
    if (e.target.id === "pVideoFichier" && e.target.files && e.target.files.length) {
      var f = e.target.files[0];
      if (!/^video\//.test(f.type)) { dire("Ce fichier n'est pas une vidéo.", "ko"); return; }
      if (f.size > 1500000) {
        dire("Vidéo trop lourde (max 1,5 Mo). Préférez un lien YouTube ou Vimeo.", "ko");
        e.target.value = "";
        return;
      }
      var l = new FileReader();
      l.onload = function () {
        var champVideo = document.getElementById("pVideo");
        if (champVideo) champVideo.value = l.result;
        dire("Vidéo ajoutée au formulaire", "ok");
      };
      l.readAsDataURL(f);
      e.target.value = "";
    }
  });

  document.addEventListener("click", function (e) {
    var t = e.target;

    var carte = t.closest("[data-gcarte]");
    if (carte) {
      ETAT.filtre = carte.getAttribute("data-gcarte");
      ETAT.onglet = "commandes";
      rendre();
      var cible = $("#gCorpsGestion");
      if (cible && cible.scrollIntoView) cible.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    var ong = t.closest("[data-onglet]");
    if (ong) { ETAT.onglet = ong.getAttribute("data-onglet"); rendre(); return; }

    var sousVueCommande = t.closest("[data-command-view]");
    if (sousVueCommande) { ETAT.onglet = "commandes"; ETAT.commandesVue = sousVueCommande.getAttribute("data-command-view"); rendre(); return; }

    var ef = t.closest("[data-envoifiltre]");
    if (ef) { ETAT.filtreEnvoi = ef.getAttribute("data-envoifiltre"); rendreEnvois(); return; }

    var f = t.closest("[data-gfiltre]");
    if (f) { ETAT.filtre = f.getAttribute("data-gfiltre"); rendreCommandes(); return; }

    var rec = t.closest("[data-rec]");
    if (rec) { avancer(rec.getAttribute("data-rec"), Number(rec.getAttribute("data-sens"))); return; }

    var pr = t.closest("[data-precu]");
    if (pr) {
      var ref = pr.getAttribute("data-precu");
      if (!API.enLigne) { validerPaieDemo(ref, true); return; }
      API.validerPaiement(mdp(), ref, true).then(function (x) {
        if (!x || !x.ok) throw new Error((x && x.erreur) || "Refusé.");
        dire(ref + " : paiement reçu", "ok");
        for (var i = 0; i < ETAT.commandes.length; i++) {
          if (ETAT.commandes[i].ref === ref) ETAT.commandes[i].paye_etat = "recu";
        }
        rendre();
      }).catch(function (e) { dire(e.message, "ko"); });
      return;
    }

    var sup = t.closest("[data-suppr]");
    if (sup) { archiver(sup.getAttribute("data-suppr")); return; }

    var pt = t.closest("[data-prtype]");
    if (pt) {
      $$("#prType [data-prtype]").forEach(function (b) {
        b.setAttribute("aria-pressed", b === pt ? "true" : "false");
      });
      return;
    }
    if (t.closest("#prEnregistrer")) { enregistrerParrainage(); return; }

    var pc = t.closest("[data-prcode]");
    if (pc) {
      var actif = pc.getAttribute("data-practif") === "1";
      API.gestionParrainActif(mdp(), pc.getAttribute("data-prcode"), actif).then(function (x) {
        if (!x || !x.ok) throw new Error((x && x.erreur) || "Refusé.");
        dire("Code " + x.code + (actif ? " relancé" : " coupé"), "ok");
        return API.gestionParrainage(mdp()).then(function (d) {
          if (d && d.ok) { ETAT.parrainage = d; rendre(); }
        });
      }).catch(function (e) { dire(e.message, "ko"); });
      return;
    }

    if (t.closest("#cyEnregistrer")) {
      ecrireCrypto({
        adresse: ((document.getElementById("cyAdr") || {}).value || "").trim(),
        reseau: ((document.getElementById("cyRes") || {}).value || "").trim(),
        titulaire: ((document.getElementById("cyNom") || {}).value || "").trim()
      });
      dire("Wallet enregistré — il s\'affichera au client", "ok");
      $("#gCorpsGestion").innerHTML = blocCrypto();
      return;
    }
    if (t.closest("#lvAjouter")) { ajouterLivreur(); return; }

    var lvv = t.closest("[data-lvvis]");
    if (lvv) {
      var l9 = livreursPerso();
      var champ9 = lvv.getAttribute("data-lvvis");
      l9.forEach(function (x) { if (x.code === lvv.getAttribute("data-lvcode")) x[champ9] = !x[champ9]; });
      ecrireLivreurs(l9);
      dire("Visibilité mise à jour pour ce livreur", "ok");
      rendreLivreurs();
      return;
    }
    var lva = t.closest("[data-lvactif]");
    if (lva) {
      var l0 = livreursPerso();
      var actif = lva.getAttribute("data-vers") === "1";
      l0.forEach(function (x) { if (x.code === lva.getAttribute("data-lvactif")) x.actif = actif; });
      if (!actif) libererCommandesLivreur(lva.getAttribute("data-lvactif"));
      ecrireLivreurs(l0);
      dire(actif ? "Livreur relancé" : "Livreur désactivé : ses commandes sont libérées", "ok");
      rendreLivreurs();
      return;
    }
    var lvs = t.closest("[data-lvsuppr]");
    if (lvs) {
      var codeRetire = lvs.getAttribute("data-lvsuppr");
      var l1 = livreursPerso().filter(function (x) { return x.code !== codeRetire; });
      libererCommandesLivreur(codeRetire);
      ecrireLivreurs(l1);
      dire("Livreur retiré et commandes libérées", "ok");
      rendreLivreurs();
      return;
    }
    var mon = t.closest("[data-monte], [data-descend]");
    if (mon) {
      var ref = mon.getAttribute("data-monte") || mon.getAttribute("data-descend");
      var sens = mon.hasAttribute("data-monte") ? -1 : 1;
      /* On range la liste AFFICHÉE (livraisons en cours), pas toutes les commandes :
         sinon un voisin non livrable absorbe le déplacement et rien ne bouge. */
      var visibles = ETAT.commandes.filter(function (c) { return Number(c.etape) < 4 && c.mode === "livraison"; });
      var i0 = -1;
      visibles.forEach(function (c, i) { if (c.ref === ref) i0 = i; });
      var j0 = i0 + sens;
      if (i0 >= 0 && j0 >= 0 && j0 < visibles.length) {
        var tmp = visibles[i0];
        visibles[i0] = visibles[j0];
        visibles[j0] = tmp;
        var ordre = {};
        visibles.forEach(function (c, i) { ordre[c.ref] = i + 1; });
        ETAT.commandes.sort(function (a, b) { return (ordre[a.ref] || 9999) - (ordre[b.ref] || 9999); });
        try { localStorage.setItem("corner69.ordre.tournee", JSON.stringify(ordre)); } catch (e) {}
        dire("Ordre de la tournée mis à jour", "ok");
        rendreLivreurs();
      }
      return;
    }

    if (t.closest("#bEnregistrer")) { enregistrerBandeau(); return; }
    var bmr = t.closest("[data-bmedia-retire]");
    if (bmr) {
      mediasBandeauEnAttente.splice(Number(bmr.getAttribute("data-bmedia-retire")), 1);
      var apercuB = document.getElementById("bApercu");
      if (apercuB) apercuB.innerHTML = mediasBandeauEnAttente.length ? mediasBandeauEnAttente.map(function (src, i) { return '<span class="media-vue"><img src="' + esc(src) + '" alt="Visuel catalogue ' + (i + 1) + '"><button type="button" data-bmedia-retire="' + i + '" aria-label="Retirer">✕</button>' + (i === 0 ? '<span class="media-vue__tete">principal</span>' : '') + '</span>'; }).join('') : '<span class="r-aide">Aucune image choisie.</span>';
      return;
    }
    var mr = t.closest("[data-media-retire]");
    if (mr) { retirerMedia(Number(mr.getAttribute("data-media-retire"))); return; }

    if (t.closest("#pAnnuler")) { annulerEdition(); return; }

    var pm = t.closest("[data-pmodif]");
    if (pm) { ouvrirEdition(pm.getAttribute("data-pmodif")); return; }

    if (t.closest("#pAjouter")) { ajouterProduit(); return; }

    var ps = t.closest("[data-pstock]");
    if (ps) {
      var l = catalogueEditable();
      l.forEach(function (x) { if (x.id === ps.getAttribute("data-pstock")) x.stock = ps.getAttribute("data-vers"); });
      if (!ecrireProduits(l)) { dire("Impossible d'enregistrer le stock : stockage local indisponible.", "ko"); return; }
      dire("Stock mis à jour", "ok");
      rendreEditeur();
      return;
    }
    var px = t.closest("[data-psuppr]");
    if (px) {
      var idSuppr = px.getAttribute("data-psuppr");
      if (!window.confirm("Retirer ce produit du catalogue de démonstration ?")) return;
      var avant = catalogueEditable();
      if (!avant.some(function (x) { return x.id === idSuppr; })) { dire("Produit introuvable.", "ko"); return; }
      var l2 = avant.filter(function (x) { return x.id !== idSuppr; });
      if (!ecrireProduits(l2)) { dire("Suppression non enregistrée : stockage local indisponible.", "ko"); return; }
      dire("Produit retiré du catalogue local", "ok");
      rendreEditeur();
      return;
    }

    var ntf = t.closest("[data-notifier]");
    if (ntf) { notifierClient(ntf.getAttribute("data-notifier")); return; }

    var bas = t.closest("[data-bascule]");
    if (bas) { basculerStock(bas.getAttribute("data-bascule"), bas.getAttribute("data-stock")); return; }
  });

  /* =======================================================
     DÉMARRAGE
     ======================================================= */
  function demarrer() {
    var theme = (function () { try { return JSON.parse(localStorage.getItem("corner69.theme")) || null; } catch (e) { return null; } })() || (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.theme) || "nuit-cafe";
    var disposition = (function () { try { return JSON.parse(localStorage.getItem("corner69.dashboard.layout")) || "classic"; } catch (e) { return "classic"; } })();
    document.documentElement.setAttribute("data-dashboard-layout", disposition);
    if (window.Corner69StoreConfig) window.Corner69StoreConfig.apply();
    else if (window.Corner69Theme) window.Corner69Theme.appliquer(theme);
    var maj = $("#gTheme");
    if (maj) maj.hidden = true;
    if (mdp()) charger(); else rendreConnexion();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
