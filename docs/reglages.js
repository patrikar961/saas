/* =========================================================
   SHOPTAVITRINE — RÉGLAGES DU COMMERÇANT
   Tout ce qui se change sans repasser par le SQL : nom, slogan,
   adresse, frais de port, thème, et surtout les coordonnées de
   notification (WhatsApp, Telegram) pour recevoir les commandes.

   Le mot de passe de gestion ouvre cet espace : c'est le même
   que celui de la page gestion, vérifié en base.
   ========================================================= */
(function () {
  "use strict";

  var API = window.Corner69API || { enLigne: false };
  var CLE_MDP = "corner69.gestion.mdp";
  var DEMO_MDP = "corner69";
  var ETAT = { r: null, contact: {}, notif: {} };

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function mdp() {
    try { return sessionStorage.getItem(CLE_MDP) || ""; } catch (e) { return ""; }
  }
  function garderMdp(v) {
    try { v ? sessionStorage.setItem(CLE_MDP, v) : sessionStorage.removeItem(CLE_MDP); } catch (e) {}
  }
  function tel(v) { return String(v || "").replace(/[^\d+]/g, ""); }
  function pseudoTelegram(v) {
    var u = String(v || "").trim().replace(/^https?:\/\/t\.me\//i, "").replace(/^@/, "");
    return u;
  }

  function dire(txt, genre) {
    var zone = $("#messagesReglages");
    var m = document.createElement("div");
    m.className = "msg" + (genre ? " msg--" + genre : "");
    m.textContent = txt;
    zone.appendChild(m);
    setTimeout(function () {
      m.style.transition = "opacity .25s ease";
      m.style.opacity = "0";
      setTimeout(function () { m.remove(); }, 3000);
    }, 2900);
  }

  /* =======================================================
     CONNEXION (même mot de passe que la gestion)
     ======================================================= */
  function rendreConnexion() {
    $("#pileReglages").innerHTML =
      '<div class="g-connexion">' +
        '<p class="g-logo">Shop<b>Tavitrine</b></p>' +
        '<h1 class="titre" style="font-size:20px">Réglages de la boutique</h1>' +
        '<p class="plomb">Coordonnées, notifications, livraison et apparence.</p>' +
        (!API.enLigne
          ? '<p class="r-aide">Mode démo : les réglages sont conservés sur cet appareil.</p>'
          : '') +
        '<div class="bloc-champ"><label class="etiquette" for="rMdp">Mot de passe de gestion</label>' +
          '<input class="champ" id="rMdp" type="password" autocomplete="current-password" ' +
            'placeholder="••••••••"></div>' +
        '<button class="btn btn--accent btn--large" id="rEntrer" type="button">Entrer</button>' +
        (API.enLigne ? '' :
          '<p class="plomb" style="margin-top:12px;font-size:12px;text-align:center">' +
          'Démonstration : <code>shoptavitrine</code>.</p>') +
      '</div>';

    var b = $("#rEntrer"), c = $("#rMdp");
    if (c) c.addEventListener("keydown", function (e) { if (e.key === "Enter") entrer(); });
    if (b) b.addEventListener("click", entrer);
  }

  function entrer() {
    var v = ($("#rMdp") && $("#rMdp").value) || "";
    if (!v) { dire("Entrez le mot de passe.", "ko"); return; }
    var b = $("#rEntrer");
    if (b) { b.disabled = true; b.textContent = "Vérification…"; }
    if (!API.enLigne) {
      if (v !== DEMO_MDP && v.toLowerCase() !== "shoptavitrine") {
        if (b) { b.disabled = false; b.textContent = "Entrer"; }
        dire("Mot de passe refusé.", "ko");
        return;
      }
      garderMdp(v);
      reglagesDemo();
      dire("Réglages en démonstration", "ok");
      return;
    }
    API.gestionVerifier(v).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Mot de passe refusé.");
      garderMdp(v);
      charger();
    }).catch(function (e) {
      if (b) { b.disabled = false; b.textContent = "Entrer"; }
      dire(e.message, "ko");
    });
  }

  /* =======================================================
     CHARGEMENT
     ======================================================= */
  /* Hors ligne, les réglages partent de la configuration du
     catalogue et se retiennent dans le navigateur. Le commerçant
     peut tout essayer : nom, thème, canaux, livraison. */
  function reglagesDemo() {
    var enregistre = lire("corner69.reglages.demo", null);
    var base = (window.CORNER69 && window.CORNER69.identite) || {};
    ETAT.r = enregistre || {
      nom: base.nom || "ShopTavitrine", slogan: base.slogan || "", baseline: base.baseline || "",
      accroche: base.accroche || "", theme: base.theme || "nuit-cafe",
      livraison: base.livraison || {}, infos: base.infos || {},
      contact: [], parrainage: { actif: true, type: "pct", parrain: 10, filleul: 10, minimum: 20, max_remise: 30 }
    };
    ETAT.r.infos = ETAT.r.infos || {};
    ETAT.r.infos.secteur = ETAT.r.infos.secteur || "cafe";
    var profilInitial = (window.Corner69Theme && window.Corner69Theme.secteurs[ETAT.r.infos.secteur]) || { palette: "cacao", layout: "signature" };
    if (!enregistre) ETAT.r.theme = profilInitial.palette;
    ETAT.r.infos.catalogue_layout = ETAT.r.infos.catalogue_layout || lire("corner69.catalogue.layout", profilInitial.layout);
    ETAT.contact = contactsVersObjet(ETAT.r.contact);
    ETAT.notif = (ETAT.r.notif && !Array.isArray(ETAT.r.notif)) ? ETAT.r.notif : {};
    if (window.Corner69Theme) {
      var secteurDemo = ETAT.r.infos.secteur;
      document.documentElement.setAttribute("data-sector", secteurDemo);
      window.Corner69Theme.appliquer(ETAT.r.theme || (window.Corner69Theme.secteurs[secteurDemo] || window.Corner69Theme.secteurs.cafe).palette);
      document.documentElement.setAttribute("data-catalog-layout", ETAT.r.infos.catalogue_layout || (window.Corner69Theme.secteurs[secteurDemo] || window.Corner69Theme.secteurs.cafe).layout);
    }
    coque();
    rendre();
  }

  /* Squelette de la page (en-tête + zone du formulaire), commun aux deux modes. */
  function coque() {
    $("#pileReglages").innerHTML =
      '<div class="g-tete">' +
        '<div><p class="g-logo">Shop<b>Tavitrine</b></p>' +
        '<span class="g-sous">Réglages</span></div>' +
        '<button class="btn btn--fantome btn--mini" id="rQuitter" type="button">Quitter</button>' +
      '</div>' +
      '<div id="gCorpsReglages"><div class="squelette" style="height:200px"></div></div>';
    $("#rQuitter").addEventListener("click", function () { garderMdp(""); rendreConnexion(); });
  }

  /* La base et le mode démo stockent les canaux publics sous forme
     de liste. On les remappe en objet pour alimenter les champs. */
  function contactsVersObjet(source) {
    if (!Array.isArray(source)) return source && typeof source === "object" ? source : {};
    return source.reduce(function (acc, c) {
      if (!c || !c.cle) return acc;
      var cle = c.cle === "mail" ? "email" : c.cle === "phone" ? "phone" : c.cle;
      acc[cle] = c.valeur || "";
      return acc;
    }, {});
  }

  /* V115 : canaux que le client peut choisir à la commande (infos.canaux_client).
     Absent = les quatre, pour qu'une boutique existante propose le choix sans réglage préalable. */
  var CANAUX_CLIENT = [
    { cle: "telegram", nom: "Telegram", note: "Message automatique du bot (identifiant numérique du client)." },
    { cle: "whatsapp", nom: "WhatsApp", note: "Vous écrivez au numéro donné par le client." },
    { cle: "sms", nom: "SMS", note: "Compte opérateur requis de votre côté." },
    { cle: "phone", nom: "Appel téléphonique", note: "Vous appelez le numéro donné par le client." }
  ];
  function canauxClientActifs(infos) {
    var l = infos && infos.canaux_client;
    return Array.isArray(l) ? l : CANAUX_CLIENT.map(function (c) { return c.cle; });
  }
  function canauxClientHtml(infos) {
    var actifs = canauxClientActifs(infos);
    return CANAUX_CLIENT.map(function (c) {
      return '<label class="r-toggle-line"><span><b>' + esc(c.nom) + '</b><small>' + esc(c.note) + '</small></span>' +
        '<input id="rCanalClient_' + c.cle + '" type="checkbox" data-canal-client="' + c.cle + '"' + (actifs.indexOf(c.cle) >= 0 ? " checked" : "") + '></label>';
    }).join("");
  }
  function canauxClientCoches() {
    return CANAUX_CLIENT.filter(function (c) { var e = $("#rCanalClient_" + c.cle); return e && e.checked; }).map(function (c) { return c.cle; });
  }

  function construireCanaux() {
    function canal(cle, nom, famille, valeur, type) {
      var v = String(valeur || "").trim();
      return { cle: cle, nom: nom, famille: famille, valeur: v, actif: v.length > 0, type: type || cle };
    }
    return [
      canal("telegram", "Telegram", "vitrine", pseudoTelegram(val("#rTelegram")), "telegram"),
      canal("whatsapp", "WhatsApp", "notif", tel(val("#rWhatsApp")), "whatsapp"),
      canal("mail", "E-mail", "notif", val("#rEmail"), "mail"),
      canal("sms", "SMS", "notif", tel(val("#rSms")), "sms"),
      canal("phone", "Téléphone", "vitrine", tel(val("#rTelephone")), "phone"),
      canal("site", "Site web", "vitrine", val("#rSite"), "site"),
      canal("instagram", "Instagram", "vitrine", val("#rInstagram"), "instagram"),
      canal("facebook", "Facebook", "vitrine", val("#rFacebook"), "facebook"),
      canal("tiktok", "TikTok", "vitrine", val("#rTiktok"), "tiktok"),
      canal("snapchat", "Snapchat", "vitrine", val("#rSnapchat"), "snapchat"),
      canal("x", "X", "vitrine", val("#rX"), "x"),
      canal("linkedin", "LinkedIn", "vitrine", val("#rLinkedin"), "linkedin"),
      canal("youtube", "YouTube", "vitrine", val("#rYoutube"), "youtube")
    ].filter(function (c) { return c.valeur.length > 0; });
  }

  function lire(cle, defaut) {
    try {
      var v = localStorage.getItem(cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (e) { return defaut; }
  }
  function ecrire(cle, valeur) {
    try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) {}
  }

  /* Synchronisation des préférences d'affichage.
     Les personnalisations visuelles restent disponibles hors ligne,
     mais leur copie de référence est également conservée dans reglages.infos
     afin de suivre le compte sur un autre appareil. */
  var PREFIX_DESIGN = "corner69.template.design.v1.";
  function collecterDesignsLocaux() {
    var designs = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var cle = localStorage.key(i);
        if (!cle || cle.indexOf(PREFIX_DESIGN) !== 0) continue;
        var id = cle.slice(PREFIX_DESIGN.length);
        try { designs[id] = JSON.parse(localStorage.getItem(cle) || "null"); } catch (e) {}
      }
    } catch (e) {}
    return designs;
  }
  function restaurerDesignsServeur(infos) {
    var designs = infos && infos.template_designs;
    if (!designs || typeof designs !== "object" || Array.isArray(designs)) return;
    /* Ne jamais supprimer ici les créations locales absentes du serveur :
       elles peuvent être des brouillons non synchronisés. Le chargeur tenant
       isole déjà localStorage par boutique ; la restauration ne remplace que
       les identifiants explicitement présents dans la bibliothèque distante. */
    Object.keys(designs).forEach(function (id) {
      if (!id || !designs[id] || typeof designs[id] !== "object") return;
      ecrire(PREFIX_DESIGN + id, designs[id]);
    });
  }
  function synchroniserInfosLocales(infos) {
    infos = infos || {};
    restaurerDesignsServeur(infos);
    if (infos.dashboard_layout) ecrire("corner69.dashboard.layout", infos.dashboard_layout);
    if (infos.catalogue_layout) ecrire("corner69.catalogue.layout", infos.catalogue_layout);
  }
  function enregistrerInfosAffichage() {
    ETAT.r = ETAT.r || {};
    ETAT.r.infos = ETAT.r.infos || {};
    ETAT.r.infos.dashboard_layout = lire("corner69.dashboard.layout", ETAT.r.infos.dashboard_layout || "classic");
    ETAT.r.infos.catalogue_layout = lire("corner69.catalogue.layout", ETAT.r.infos.catalogue_layout || "grid");
    ETAT.r.infos.template_designs = collecterDesignsLocaux();
    return ETAT.r.infos;
  }
  function persisterInfosAffichage(messageOk) {
    var infos = enregistrerInfosAffichage();
    if (!API.enLigne) {
      var demo = ETAT.r || {};
      ecrire("corner69.reglages.demo", demo);
      if (messageOk) dire(messageOk + " (sur cet appareil en démonstration).", "ok");
      return Promise.resolve({ ok: true, demo: true });
    }
    return API.reglagesEcrire({
      p_mot_de_passe: mdp(),
      p_reglages: {},
      p_contact: null,
      p_notif: null,
      p_livraison: {},
      p_infos: infos
    }).then(function (resultat) {
      if (!resultat || !resultat.ok) throw new Error((resultat && resultat.erreur) || "Le serveur a refusé la synchronisation.");
      if (messageOk) dire(messageOk + " Synchronisation serveur confirmée.", "ok");
      return resultat;
    }).catch(function (erreur) {
      dire("Personnalisation conservée sur cet appareil, mais synchronisation impossible : " + erreur.message, "ko");
      throw erreur;
    });
  }

  function charger() {
    if (!mdp()) { rendreConnexion(); return; }
    if (!API.enLigne) { reglagesDemo(); return; }
    coque();

    API.reglagesGestion(mdp()).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Accès refusé.");
      ETAT.r = r.reglages || {};
      synchroniserInfosLocales(ETAT.r.infos || {});
      if (window.Corner69Theme) {
        var secteurInitial = (ETAT.r.infos && ETAT.r.infos.secteur) || "cafe";
        document.documentElement.setAttribute("data-sector", secteurInitial);
        window.Corner69Theme.appliquer(ETAT.r.theme || (window.Corner69Theme.secteurs[secteurInitial] || window.Corner69Theme.secteurs.cafe).palette);
        document.documentElement.setAttribute("data-catalog-layout", (ETAT.r.infos && ETAT.r.infos.catalogue_layout) || (window.Corner69Theme.secteurs[secteurInitial] || window.Corner69Theme.secteurs.cafe).layout);
      }
      ETAT.contact = contactsVersObjet(ETAT.r.contact);
      ETAT.notif = (ETAT.r.notif && !Array.isArray(ETAT.r.notif)) ? ETAT.r.notif : {};
      if (ETAT.r.infos && ETAT.r.infos.catalogue_layout) {
        ecrire("corner69.catalogue.layout", ETAT.r.infos.catalogue_layout);
        document.documentElement.setAttribute("data-catalog-layout", ETAT.r.infos.catalogue_layout);
      }
      rendre();
    }).catch(function (e) {
      if (/mot de passe/i.test(e.message)) { garderMdp(""); rendreConnexion(); }
      dire(e.message, "ko");
      $("#gCorpsReglages").innerHTML = '<div class="vide"><p class="vide__ico">⚠️</p><p>' + esc(e.message) + '</p></div>';
    });
  }

  /* =======================================================
     FORMULAIRE
     ======================================================= */
  function rendre() {
    var r = ETAT.r, c = ETAT.contact, n = ETAT.notif;
    var l = r.livraison || {};
    var i = r.infos || {};
    var mo = r.modes || { meetup: true, livraison: true, envoi: false, lieu_meetup: "" };
    var ac = r.accueil || { actif: true, telegram: true, potato: false, snapchat: false, whatsapp: false, tiktok: false, delai: 3 };

    $("#gCorpsReglages").innerHTML =
      /* --- Identité ------------------------------------------- */
      '<section class="r-bloc"><h2 class="r-titre">La boutique</h2>' +
        champ("rNom", "Nom affiché", r.nom, "ShopTavitrine") +
        champ("rSlogan", "Slogan", r.slogan, "Café de spécialité — Lorient") +
        champ("rBaseline", "Ligne d'horaires", r.baseline, "Lun–Sam 8h–19h") +
        champ("rAccroche", "Accroche d'accueil", r.accroche, "Torréfié le jour même.") +
      '</section>' +

      /* --- Notifications --------------------------------------- */
      '<section class="r-bloc r-bloc--accent r-telegram-config">' +
        '<h2 class="r-titre">Telegram — notifications instantanées</h2>' +
        '<p class="r-aide">Le commerçant renseigne ici la destination. Le token du bot est conservé chiffré et n\'est jamais réaffiché.</p>' +
        champ("rTelegramChatId", "Identifiant de conversation Telegram (chat ID)", n.telegram_chat_id || "", "Ex. 123456789 ou -1001234567890", "text") +
        '<p class="r-aide">Pour une conversation privée, le commerçant doit d’abord ouvrir le bot et appuyer sur Démarrer. Pour un groupe, ajoute le bot au groupe puis utilise le chat ID du groupe.</p>' +
        '<div class="r-telegram-actions"><a class="btn btn--fantome" id="rTrouverTelegram" href="' + esc((window.CORNER69 && window.CORNER69.telegramIdHelpUrl) || "https://t.me/userinfobot") + '" target="_blank" rel="noopener">Trouver mon identifiant</a>' +
        '<span class="r-telegram-note">Le pseudo ou le lien public ne remplace pas le chat ID.</span></div>' +
      '</section>' +

      '<section class="r-bloc r-bloc--accent">' +
        '<h2 class="r-titre">Recevoir les commandes</h2>' +
        '<p class="r-aide">Où la boutique est prévenue à chaque nouvelle commande. ' +
        'Ces coordonnées ne sont <b>jamais</b> montrées aux clients : elles servent à vous notifier.</p>' +
        '<details class="r-contacts-details">' +
          '<summary><span><b>Coordonnées et réseaux sociaux</b><small>WhatsApp, Telegram, téléphone, site web, Instagram…</small></span><span class="r-details-chevron" aria-hidden="true">⌄</span></summary>' +
          '<div class="r-contacts-details__contenu">' +
            '<p class="r-aide">Les coordonnées de notification servent à prévenir la boutique. Les coordonnées publiques s\'affichent dans la page Infos. Un champ vide ne sera pas affiché.</p>' +
            champ("rWhatsApp", "Numéro WhatsApp (notifications)", c.whatsapp, "+33 6 12 34 56 78", "tel") +
            champ("rTelegram", "Lien public Telegram (facultatif)", c.telegram, "https://t.me/maboutique", "text") +
            champ("rEmail", "E-mail de secours (optionnel)", c.email, "boutique@exemple.fr", "email") +
            champ("rSms", "SMS (compte opérateur requis)", c.sms, "+33 6 12 34 56 78", "tel") +
            champ("rTelephone", "Téléphone public", c.phone, "+33 6 12 34 56 78", "tel") +
            champ("rSite", "Site web", c.site, "https://maboutique.fr") +
            champ("rInstagram", "Instagram", c.instagram, "@maboutique") +
            champ("rFacebook", "Facebook", c.facebook, "maboutique") +
            champ("rTiktok", "TikTok", c.tiktok, "@maboutique") +
            champ("rSnapchat", "Snapchat", c.snapchat, "maboutique") +
            champ("rX", "X (Twitter)", c.x, "@maboutique") +
            champ("rLinkedin", "LinkedIn", c.linkedin, "maboutique") +
            champ("rYoutube", "YouTube", c.youtube, "@maboutique") +
            '<div id="rTestZone"><button class="btn btn--fantome" type="button" id="rTest">Tester mes notifications</button></div>' +
            '<p class="r-aide" id="rTestRes"></p>' +
          '</div>' +
        '</details>' +
      '</section>' +

      /* --- Canaux proposés au client (V115) ---------------------- */
      '<section class="r-bloc r-bloc--accent">' +
        '<h2 class="r-titre">Canaux de suivi proposés au client</h2>' +
        '<p class="r-aide">À la commande, le client choisit comment être prévenu et recontacté. Cochez ce que vous savez assurer : il n’a pas besoin que vos propres coordonnées soient renseignées.</p>' +
        canauxClientHtml(i) +
      '</section>' +

      /* --- Modes de service ------------------------------------ */
      '<section class="r-bloc r-bloc--accent">' +
        '<h2 class="r-titre">Modes de service</h2>' +
        '<p class="r-aide">Ce que vos clients peuvent choisir au moment de commander. ' +
          'Un mode éteint ne leur est pas proposé.</p>' +
        '<label class="pr-inter"><span><b>📍 Meet-up</b><br>' +
          '<small class="r-aide" style="margin:0">Le client vient chercher. Paiement en espèces.</small></span>' +
          '<input type="checkbox" id="mMeetup" ' + (mo.meetup ? 'checked' : '') + '></label>' +
        '<label class="pr-inter"><span><b>🛵 Livraison</b><br>' +
          '<small class="r-aide" style="margin:0">On apporte au client. Paiement en espèces.</small></span>' +
          '<input type="checkbox" id="mLivraison" ' + (mo.livraison ? 'checked' : '') + '></label>' +
        '<label class="pr-inter"><span><b>📮 Envoi de colis</b><br>' +
          '<small class="r-aide" style="margin:0">Expédition. Paiement crypto, PCS ou virement.</small></span>' +
          '<input type="checkbox" id="mEnvoi" ' + (mo.envoi ? 'checked' : '') + '></label>' +
        '<div class="bloc-champ" style="margin-top:12px">' +
          '<label class="etiquette" for="mLieu">Point de rendez-vous habituel (meet-up)</label>' +
          '<input class="champ" id="mLieu" value="' + esc(mo.lieu_meetup || "") + '" ' +
            'placeholder="12 rue du Port, Lorient — devant la boutique">' +
          '<p class="r-aide">Envoyé au client par WhatsApp ou Telegram après sa commande. ' +
            'Laissez vide si vous le transmettez au cas par cas.</p></div>' +
      '</section>' +

      /* --- Livraison ------------------------------------------- */
      '<section class="r-bloc"><h2 class="r-titre">Livraison</h2>' +
        champ("rZone", "Zone desservie", l.zone, "Lorient, Lanester, Ploemeur") +
        champ("rFrais", "Frais de port (€)", l.frais, "3.50", "number") +
        champ("rSeuil", "Livraison offerte dès (€)", l.gratuiteAPartirDe, "45", "number") +
        champ("rMinimum", "Minimum de commande (€)", l.minimum, "15", "number") +
        champ("rCreneaux", "Créneaux (séparés par une virgule)", (l.creneaux || []).join(", "), "12h–14h, 18h–20h30") +
        champ("rRetrait", "Adresse de retrait", i.retrait, "12 rue du Port, Lorient") +
      '</section>' +

      /* --- Éditeur du message d'installation ------------------- */
      '<section class="r-bloc r-bloc--accent r-install-editor">' +
        '<h2 class="r-titre">Fenêtre « Ajouter à l’écran d’accueil »</h2>' +
        '<p class="r-aide">Le vendeur personnalise ici le contenu, le style, les dimensions et le comportement de la fenêtre. Les réglages sont conservés sur cet appareil en mode local.</p>' +
        '<label class="pr-inter"><span>Activer la fenêtre</span><input type="checkbox" id="aActif" ' + (ac.actif !== false ? 'checked' : '') + '></label>' +
        '<details class="r-accord" open><summary>Contenu du message</summary><div class="r-accord__corps">' +
          champ("aTitre", "Titre", ac.titre || "Ajouter à l’écran d’accueil", "Ajouter à l’écran d’accueil") +
          '<div class="bloc-champ"><label class="etiquette" for="aCommentaire">Commentaire explicatif modifiable</label><textarea class="champ" id="aCommentaire" rows="3" placeholder="Installez la boutique sur votre écran d’accueil pour y accéder en un clic.">' + esc(ac.commentaire || "Installez la boutique sur votre écran d’accueil pour y accéder en un clic, afin d’y accéder rapidement et de l’ouvrir directement depuis votre écran d’accueil.") + '</textarea></div>' +
          '<span class="etiquette">Canaux cités</span>' +
          '<label class="pr-inter"><span>Snapchat</span><input type="checkbox" id="aSnapchat" ' + (ac.snapchat ? 'checked' : '') + '></label>' +
          '<label class="pr-inter"><span>WhatsApp</span><input type="checkbox" id="aWhatsapp" ' + (ac.whatsapp ? 'checked' : '') + '></label>' +
          '<label class="pr-inter"><span>Potato</span><input type="checkbox" id="aPotato" ' + ((ac.potato !== undefined ? ac.potato : ac.pota) ? 'checked' : '') + '></label>' +
          '<label class="pr-inter"><span>TikTok</span><input type="checkbox" id="aTiktok" ' + (ac.tiktok ? 'checked' : '') + '></label>' +
          '<label class="pr-inter"><span>Telegram</span><input type="checkbox" id="aTelegram" ' + (ac.telegram !== false ? 'checked' : '') + '></label>' +
        '</div></details>' +
        '<details class="r-accord" open><summary>Design et dimensions</summary><div class="r-accord__corps">' +
          '<label class="etiquette" for="aStyle">Variante graphique</label><select class="champ" id="aStyle">' +
            [["theme","Thème de la boutique (automatique)"],["gold","Classique premium — bleu nuit et or"],["neon","Néon premium"],["minimal","Minimaliste"],["glass","Verre dépoli"],["midnight","Midnight élégant"],["compact","Compact"],["editorial","Éditorial"],["contrast","Contraste renforcé"]].map(function(v){return '<option value="'+v[0]+'" '+((ac.style||"theme")===v[0]?'selected':'')+'>'+v[1]+'</option>';}).join("") +
          '</select>' +
          '<label class="etiquette" for="aTaille">Taille de la fenêtre</label><select class="champ" id="aTaille">' +
            [["compact","Compacte"],["standard","Standard"],["large","Grande"],["fullscreen","Plein écran"]].map(function(v){return '<option value="'+v[0]+'" '+((ac.taille||"standard")===v[0]?'selected':'')+'>'+v[1]+'</option>';}).join("") +
          '</select>' +
          '<label class="etiquette" for="aCadre">Forme du cadre</label><select class="champ" id="aCadre">' +
            [["round","Très arrondi"],["soft","Arrondi modéré"],["square","Carré"]].map(function(v){return '<option value="'+v[0]+'" '+((ac.cadre||"round")===v[0]?'selected':'')+'>'+v[1]+'</option>';}).join("") +
          '</select>' +
          '<label class="etiquette" for="aIcone">Icône du message</label><select class="champ" id="aIcone">' +
            [["＋","Installation +"],["▣","Téléphone"],["🏠","Accueil"],["🛍️","Boutique"],["✦","Étoile"],["↗","Partager"]].map(function(v){return '<option value="'+esc(v[0])+'" '+((ac.icone||"＋")===v[0]?'selected':'')+'>'+v[1]+'</option>';}).join("") +
          '</select>' +
          '<div class="r-install-colors"><label>Fond <input type="color" id="aFond" value="'+esc(ac.fond||"")+'"></label><label>Bordure <input type="color" id="aBordure" value="'+esc(ac.bordure||"")+'"></label><label>Accent <input type="color" id="aAccent" value="'+esc(ac.accent||"")+'"></label></div>' +
        '</div></details>' +
        '<details class="r-accord" open><summary>Affichage et fréquence</summary><div class="r-accord__corps">' +
          '<label class="etiquette" for="aDelai">Délai avant apparition</label><select class="champ" id="aDelai">' + [0,3,5,10,15,30].map(function(v){return '<option value="'+v+'" '+(Number(ac.delai===undefined?3:ac.delai)===v?'selected':'')+'>'+v+' seconde'+(v>1?'s':'')+'</option>';}).join("") + '</select>' +
          '<label class="etiquette" for="aDuree">Durée d’affichage</label><select class="champ" id="aDuree">' +
            [["0","Jusqu’à fermeture manuelle"],["3","3 secondes"],["5","5 secondes"],["8","8 secondes"],["15","15 secondes"],["30","30 secondes"]].map(function(v){return '<option value="'+v[0]+'" '+(String(ac.duree||"0")===v[0]?'selected':'')+'>'+v[1]+'</option>';}).join("") + '</select>' +
          '<label class="etiquette" for="aFrequence">Fréquence d’apparition</label><select class="champ" id="aFrequence">' +
            [["always","À chaque visite"],["session","Une fois par session navigateur"],["day","Une fois par jour"],["once","Une seule fois sur ce navigateur"]].map(function(v){return '<option value="'+v[0]+'" '+((ac.frequence||"once")===v[0]?'selected':'')+'>'+v[1]+'</option>';}).join("") + '</select>' +
        '</div></details>' +
        '<details class="r-accord"><summary>Libellé du bouton</summary><div class="r-accord__corps">' + champ("aBouton", "Texte du bouton", ac.bouton || "J’ai compris", "J’ai compris") + '</div></details>' +
        '<div class="r-install-preview"><div class="r-install-preview__head"><b>Aperçu en direct</b><span>Simulation</span></div><div id="aApercu" class="a-apercu"><div class="a-apercu__icone">' + esc(ac.icone || "＋") + '</div><h3 id="aApercuTitre">'+esc(ac.titre||"Ajouter à l’écran d’accueil")+'</h3><p id="aApercuTexte">'+esc(ac.commentaire||"Installez la boutique sur votre écran d’accueil pour y accéder en un clic.")+'</p><button type="button" id="aApercuBouton">'+esc(ac.bouton||"J’ai compris")+'</button></div></div>' +
        '<div class="r-install-actions"><button class="btn btn--fantome" type="button" id="aDefaut">Restaurer le modèle d’origine</button><button class="btn btn--accent" type="button" id="aEnregistrer">Enregistrer la fenêtre</button></div>' +
      '</section>' +

      /* --- Personnalisation de l'espace commerçant -------------- */
      '<div class="r-theme-layouts">' +
      '<section class="r-bloc r-bloc--accent"><h2 class="r-titre">Personnalisation de l&#39;espace commerçant</h2>' +
        '<p class="r-aide">Choisissez la présentation de votre tableau de bord. Ce réglage ne modifie ni les commandes, ni les produits, ni les données. Le choix est mémorisé sur cet appareil.</p>' +
        '<div class="r-dispositions r-dispositions--slider" role="group" aria-label="Choisir la présentation du tableau de bord">' +
          [
            ["neon","Néon premium","Noir profond, halos orange et violet","✦"],
            ["compact","Compact","Plus d’informations, moins de défilement","▤"],
            ["classic","Classique premium","Cartes élégantes et navigation familière","▦"],
            ["minimal","Minimaliste","Interface épurée et discrète","◌"],
            ["orders","Commandes prioritaires","Commandes et envois mis en avant","▣"],
            ["business","Business","Chiffres et activité au premier plan","▥"]
          ].map(function (v) {
            var active = lire("corner69.dashboard.layout", "classic") === v[0];
            return '<button class="r-disposition" type="button" data-dashboard-layout="' + v[0] + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
              '<span class="r-disposition__visuel r-disposition__visuel--' + v[0] + '"><i></i><i></i><i></i><i></i></span>' +
              '<b>' + v[1] + '</b><small>' + v[2] + '</small>' +
              '<span class="r-disposition__choix">' + (active ? '✓ Sélectionné' : 'Choisir ce style') + '</span>' +
            '</button>';
          }).join("") +
        '</div>' +
        '<p class="r-aide" id="rDispositionEtat" aria-live="polite">Le style sélectionné sera appliqué à la prochaine ouverture de l’espace Gestion.</p>' +
      '</section>' +

      /* --- Profil sectoriel multiboutique ---------------------- */
      '<section class="r-bloc r-bloc--accent r-sector-section"><h2 class="r-titre">Profil de boutique — démo multiboutique</h2>' +
        '<p class="r-aide">Choisissez le secteur de votre commerce. La boutique adapte ses couleurs, son style de cartes, son catalogue et sa présentation. Vous pouvez ensuite affiner les couleurs et la disposition ci-dessous.</p>' +
        '<div class="r-sector-grid" id="rSectorGrid" role="group" aria-label="Secteur d’activité">' +
          (window.Corner69Theme ? Object.keys(window.Corner69Theme.secteurs).map(function (k) {
            var v = window.Corner69Theme.secteurs[k], active = (i.secteur || "cafe") === k;
            return '<button class="r-sector-choice" type="button" data-store-sector="' + k + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
              '<span class="r-sector-emoji">' + v.emoji + '</span><b>' + v.nom + '</b><small>' + v.description + '</small>' +
              '<span class="r-sector-selected">' + (active ? '✓ Sélectionné' : 'Choisir ce secteur') + '</span></button>';
          }).join("") : "") +
        '</div>' +
        '<p class="r-aide" id="rSectorEtat" aria-live="polite">Le profil choisi est appliqué immédiatement à la boutique.</p>' +
        '<a class="btn btn--fantome btn--mini r-sector-preview-link" href="index.html">Voir l’aperçu de ma boutique ↗</a>' +
      '</section>' +

      /* --- Apparence + compte ---------------------------------- */
      '<section class="r-bloc"><h2 class="r-titre">Apparence de la boutique</h2>' +
        '<p class="r-aide">Choisissez les couleurs de la boutique. Faites défiler les palettes horizontalement.</p>' +
        '<div class="r-theme-strip" id="rThemeStrip" role="group" aria-label="Palettes de la boutique">' +
          (window.Corner69Theme ? window.Corner69Theme.ordre.map(function (k) {
            return window.Corner69Theme.vignette(k, k === (r.theme || "nuit-cafe"));
          }).join("") : "") +
        '</div>' +
        '<p class="r-aide" id="rThemeEtat" aria-live="polite">Le thème choisi s’applique à la boutique et sera conservé après enregistrement.</p>' +
      '</section>' +
      '<section class="r-bloc r-bloc--accent r-catalog-layout"><h2 class="r-titre">Style du catalogue</h2>' +
        '<p class="r-aide">Chaque boutique peut choisir sa propre présentation. Faites défiler les modèles et touchez un aperçu pour l’essayer. Enregistrez ensuite pour synchroniser ce choix ; produits, photos, prix et variantes restent inchangés.</p>' +
        '<div class="r-catalog-layouts" id="rCatalogLayouts" role="group" aria-label="Présentations du catalogue">' +
          [
            ["grid","Grille moderne","Deux colonnes, compacte et claire"],
            ["editorial","Cartes éditoriales","Mise en page asymétrique"],
            ["elegant","Cartes élégantes","Grandes cartes aérées"],
            ["visual","Grandes fiches visuelles","Photos mises en avant"],
            ["framed","Cartes encadrées","Contours et détails raffinés"],
            ["premium","Catalogue premium","Photo et texte côte à côte"],
            ["dynamic","Style dynamique","Alternance décalée"],
            ["signature","Boutique signature","Cartes centrées et arrondies"]
          ].map(function (v) {
            var active = lire("corner69.catalogue.layout", (r.infos && r.infos.catalogue_layout) || ((window.Corner69Theme && window.Corner69Theme.secteurs[i.secteur || "cafe"]) || {}).layout || "grid") === v[0];
            return '<button class="r-catalog-choice" type="button" data-catalog-layout="' + v[0] + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
              '<span class="r-catalog-preview r-catalog-preview--' + v[0] + '"><i></i><i></i><i></i><i></i></span>' +
              '<b>' + v[1] + '</b><small>' + v[2] + '</small><span class="r-catalog-selected">' + (active ? '✓ Sélectionné' : 'Choisir ce style') + '</span>' +
            '</button>';
          }).join("") +
        '</div>' +
        '<p class="r-aide" id="rCatalogEtat" aria-live="polite">La disposition du catalogue reste indépendante de l’architecture métier.</p>' +
      '</section>' +
      '<section class="r-bloc r-bloc--accent"><h2 class="r-titre">Bibliothèque de templates</h2>' +
        '<p class="r-aide">Choisissez une composition adaptée à votre métier. Le modèle change la structure visuelle, jamais vos produits, prix, variantes ou commandes.</p>' +
        '<div class="r-template-toolbar"><div><label class="etiquette" for="rTemplateMetier">Architecture métier</label><select class="champ" id="rTemplateMetier"><option value="">Tous les métiers</option>' +
          (window.Corner69Templates ? Object.keys(window.Corner69Templates.architectures).map(function(k){return '<option value="'+esc(k)+'" '+(window.Corner69Templates.getSector(i.secteur||"cafe")===k?'selected':'')+'>'+esc(window.Corner69Templates.architectures[k].name)+'</option>';}).join("") : "") +
        '</select></div><div><label class="etiquette" for="rTemplateFiltre">Famille visuelle</label><select class="champ" id="rTemplateFiltre"><option value="">Tous les styles</option>' +
          (window.Corner69Templates ? window.Corner69Templates.families.map(function(f){return '<option value="'+esc(f[0])+'">'+esc(f[1])+'</option>';}).join("") : "") +
        '</select></div></div>' +
        '<div class="r-template-grid" id="rTemplateGrid" aria-live="polite">' +
          (window.Corner69Templates ? window.Corner69Templates.list.filter(function(t){return !t.custom || t.status === "published";}).map(function(t){var active=(i.template_id||"")===t.id;return '<button type="button" class="r-template-choice" data-template-preview="'+esc(t.id)+'" data-template-choice="'+esc(t.id)+'" aria-pressed="'+(active?'true':'false')+'"><span class="r-template-swatch r-template-swatch--'+esc(t.family)+'"><i></i><i></i><i></i></span><b>'+esc(t.name)+'</b><small>'+esc(t.description)+'</small><span class="r-template-selected">'+(active?'✓ Modèle actif':'Ouvrir l’aperçu ↗')+'</span></button>';}).join("") : "") +
        '</div><div class="r-template-selection-actions"><p class="r-aide" id="rTemplateEtat">50 modèles de départ. Ouvrez un aperçu avant de choisir ; vos produits et commandes restent inchangés.</p><button class="btn btn--fantome" type="button" id="rTemplateRollback">Revenir au modèle précédent</button></div>' +
        '<p class="r-aide" id="rTemplateHistoryNote">Historique local limité aux 20 derniers changements sur cet appareil. Il n’est pas synchronisé avec un serveur.</p>' +
        '<section class="r-template-admin" aria-labelledby="rTemplateAdminTitle">' +
          '<div class="r-template-admin__head"><div><span class="r-template-kicker">OUTILS DE GESTION</span><h3 id="rTemplateAdminTitle">Gestionnaire de modèles personnalisés</h3></div><span class="r-template-local-badge">Stockage sur cet appareil</span></div>' +
          '<p class="r-aide">Créez un modèle à partir d’une base existante, modifiez son nom, son métier et son style, puis publiez-le dans la galerie de cette boutique. Ces brouillons sont enregistrés dans le navigateur : ils ne sont pas synchronisés entre appareils et ne constituent pas encore une bibliothèque administrateur multiboutique sécurisée.</p>' +
          '<input type="hidden" id="rTemplateAdminId" value="">' +
          '<div class="r-template-admin__form">' +
            '<div class="bloc-champ"><label class="etiquette" for="rTemplateAdminName">Nom du modèle</label><input class="champ" id="rTemplateAdminName" maxlength="80" placeholder="Ex. Atelier — collection signature"></div>' +
            '<div class="bloc-champ"><label class="etiquette" for="rTemplateAdminDescription">Description</label><input class="champ" id="rTemplateAdminDescription" maxlength="180" placeholder="Décrivez son style et son usage"></div>' +
            '<div class="bloc-champ"><label class="etiquette" for="rTemplateAdminArchitecture">Architecture métier</label><select class="champ" id="rTemplateAdminArchitecture">' + Object.keys(window.Corner69Templates ? window.Corner69Templates.architectures : {}).map(function(k){return '<option value="'+esc(k)+'">'+esc(window.Corner69Templates.architectures[k].name)+'</option>';}).join("") + '</select></div>' +
            '<div class="bloc-champ"><label class="etiquette" for="rTemplateAdminFamily">Style visuel</label><select class="champ" id="rTemplateAdminFamily">' + (window.Corner69Templates ? window.Corner69Templates.families : []).map(function(f){return '<option value="'+esc(f[0])+'">'+esc(f[1])+'</option>';}).join("") + '</select></div>' +
          '</div>' +
          '<div class="r-template-admin__actions"><button class="btn btn--primaire" type="button" id="rTemplateAdminSave">Créer le modèle</button><button class="btn btn--fantome" type="button" id="rTemplateAdminCancel" hidden>Annuler la modification</button></div>' +
          '<div id="rTemplateAdminList" class="r-template-admin__list" aria-live="polite"></div>' +
        '</section>' +
        '<div class="r-template-modal" id="rTemplateModal" hidden aria-hidden="true"><div class="r-template-modal__backdrop" data-template-close></div><section class="r-template-modal__panel" role="dialog" aria-modal="true" aria-labelledby="rTemplatePreviewTitle"><header><div><span class="r-template-kicker">APERÇU DU MODÈLE</span><h3 id="rTemplatePreviewTitle">Votre future boutique</h3></div><button type="button" class="r-template-close" data-template-close aria-label="Fermer">×</button></header><div id="rTemplatePreviewBody"></div><section class="r-template-studio" aria-labelledby="rTemplateStudioTitle"><header><div><span class="r-template-kicker">STUDIO VISUEL · V29</span><h4 id="rTemplateStudioTitle">Personnaliser ce modèle</h4></div><span class="r-template-local-badge">Enregistrement local séparé</span></header><div class="r-template-device-switch" role="group" aria-label="Format de prévisualisation"><button type="button" data-template-device="desktop" aria-pressed="true">Ordinateur</button><button type="button" data-template-device="tablet" aria-pressed="false">Tablette</button><button type="button" data-template-device="mobile" aria-pressed="false">Mobile</button></div><p class="r-aide" id="rTemplateDeviceStatus">Aperçu ordinateur · largeur disponible</p><div class="r-template-studio-grid"><div class="bloc-champ"><label class="etiquette" for="rDesignPrimary">Couleur principale</label><input type="color" id="rDesignPrimary" data-template-design="primary"></div><div class="bloc-champ"><label class="etiquette" for="rDesignSecondary">Couleur secondaire</label><input type="color" id="rDesignSecondary" data-template-design="secondary"></div><div class="bloc-champ"><label class="etiquette" for="rDesignAccent">Couleur d’accentuation</label><input type="color" id="rDesignAccent" data-template-design="accent"></div><div class="bloc-champ"><label class="etiquette" for="rDesignBackground">Fond général</label><input type="color" id="rDesignBackground" data-template-design="background"></div><div class="bloc-champ"><label class="etiquette" for="rDesignText">Couleur des textes</label><input type="color" id="rDesignText" data-template-design="text"></div><div class="bloc-champ"><label class="etiquette" for="rDesignBlock">Fond des blocs</label><input type="color" id="rDesignBlock" data-template-design="blockBackground"></div><div class="bloc-champ"><label class="etiquette" for="rDesignBorder">Bordure des blocs</label><input type="color" id="rDesignBorder" data-template-design="blockBorder"></div><div class="bloc-champ"><label class="etiquette" for="rDesignFont">Typographie</label><select class="champ" id="rDesignFont" data-template-design="font"><option value="system">Système</option><option value="serif">Sérif éditoriale</option><option value="sans">Sans-serif</option><option value="mono">Monospace</option></select></div><div class="bloc-champ"><label class="etiquette" for="rDesignTitle">Taille des titres</label><input class="champ" type="number" min="18" max="42" id="rDesignTitle" data-template-design="titleSize"></div><div class="bloc-champ"><label class="etiquette" for="rDesignBody">Taille des textes</label><input class="champ" type="number" min="10" max="18" id="rDesignBody" data-template-design="bodySize"></div><div class="bloc-champ"><label class="etiquette" for="rDesignButton">Style des boutons</label><select class="champ" id="rDesignButton" data-template-design="buttonStyle"><option value="rounded">Arrondi</option><option value="pill">Pilule</option><option value="square">Carré</option></select></div><div class="bloc-champ"><label class="etiquette" for="rDesignButtonRadius">Arrondi personnalisé</label><input class="champ" type="number" min="0" max="28" id="rDesignButtonRadius" data-template-design="buttonRadius"></div><div class="bloc-champ"><label class="etiquette" for="rDesignSpacing">Espacement des blocs</label><input class="champ" type="number" min="8" max="32" id="rDesignSpacing" data-template-design="blockSpacing"></div><div class="bloc-champ"><label class="etiquette" for="rDesignRadius">Arrondi des blocs</label><input class="champ" type="number" min="0" max="24" id="rDesignRadius" data-template-design="blockRadius"></div><div class="bloc-champ"><label class="etiquette" for="rDesignMargin">Marge des blocs</label><input class="champ" type="number" min="0" max="24" id="rDesignMargin" data-template-design="blockMargin"></div><div class="bloc-champ"><label class="etiquette" for="rDesignColumns">Colonnes du catalogue</label><select class="champ" id="rDesignColumns" data-template-design="productColumns"><option value="2">Deux colonnes</option><option value="3">Trois colonnes</option></select></div><div class="bloc-champ"><label class="etiquette" for="rDesignWorkflowPosition">Position du parcours métier (aperçu uniquement)</label><select class="champ" id="rDesignWorkflowPosition" data-template-design="workflowPosition"><option value="before">Avant les produits</option><option value="after">Après les produits</option></select></div><label class="r-toggle-line"><span><b>Afficher le parcours métier (aperçu)</b><small>Aperçu uniquement : la boutique réelle n’affiche pas de parcours métier.</small></span><input type="checkbox" data-template-design="showWorkflow"></label></div><div class="r-template-studio-actions"><button type="button" class="btn btn--primaire" id="rTemplateDesignSave">Enregistrer les réglages visuels</button><button type="button" class="btn btn--fantome" id="rTemplateDesignReset">Réinitialiser les réglages visuels</button></div><p class="r-aide">Ces réglages sont stockés sur cet appareil, séparément des données commerciales et indépendamment pour chaque template. Aucune synchronisation serveur.</p></section><footer><p>Simulation visuelle : vos vrais produits, médias, prix et options seront conservés.</p><button type="button" class="btn btn--primaire" id="rTemplateApply">Choisir ce modèle</button></footer></section></div>' +
      '</section>' +
      '<section class="r-bloc r-bloc--accent"><h2 class="r-titre">Suivi GPS du livreur</h2>' +
        '<p class="r-aide">Vous gardez le contrôle : le suivi GPS destiné aux clients est désactivé par défaut. Activez-le uniquement si vous souhaitez que vos clients puissent voir la position du livreur pendant leur livraison.</p>' +
        '<label class="r-toggle-line"><span><b>Autoriser le suivi GPS pour mes clients</b><small>Ce choix concerne uniquement votre boutique. Lorsqu’il est désactivé, aucune position du livreur ne doit être partagée avec les clients.</small></span><input id="rSuiviGpsClient" type="checkbox" '+(i.suivi_gps_client === true ? 'checked' : '')+'></label>' +
        '<p class="r-aide">Le livreur doit être informé lorsque le suivi est actif et autoriser la géolocalisation sur son appareil. L’activation de ce réglage ne signifie pas que le suivi en direct est déjà raccordé : la transmission sécurisée et l’affichage côté client restent à finaliser.</p>' +
      '</section>' +
      '<section class="r-bloc"><h2 class="r-titre">Vérification des nouveaux clients</h2>' +
        '<p class="r-aide">Option de contrôle à la première commande. Le parcours de vérification ne doit être activé en production qu’après raccordement du bot, du stockage sécurisé et de la validation humaine.</p>' +
        '<label class="r-toggle-line"><span><b>Demander l’activation de la vérification</b><small>Préconfiguration uniquement : le blocage des commandes n’est pas encore actif.</small></span><input id="rVerifActif" type="checkbox" '+((i.verification_client&&(i.verification_client.activation_demandee||i.verification_client.actif))?'checked':'')+'></label>' +
        '<div class="bloc-champ"><label class="etiquette" for="rVerifTelegram">Lien du bot Telegram</label><input class="champ" id="rVerifTelegram" type="url" value="'+esc((i.verification_client&&i.verification_client.telegram_url)||'')+'" placeholder="https://t.me/MonBot"><p class="r-aide">Utilisé comme point d’entrée. Le lien final devra être signé et associé à une demande temporaire.</p></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="rVerifPhrase">Phrase de défi vidéo</label><input class="champ" id="rVerifPhrase" type="text" maxlength="180" value="'+esc((i.verification_client&&i.verification_client.phrase)||'')+'" placeholder="Ex. : Je confirme ma commande chez [nom de la boutique]."><p class="r-aide">Éviter une phrase statique réutilisable : le système final devra générer un texte aléatoire et temporaire.</p></div>' +
        '<label class="r-toggle-line"><span><b>Autoriser la validation par un agent SHOPTAVITRINE</b><small>Solution de secours si le bot est indisponible.</small></span><input id="rVerifAgent" type="checkbox" '+((!i.verification_client||i.verification_client.agent_secours!==false)?'checked':'')+'></label>' +
        '<p class="r-aide"><b>État : préparation uniquement.</b> L’interrupteur enregistre la demande d’activation, mais la commande ne sera pas bloquée tant que le bot, les contrôles serveur et l’espace agents ne seront pas déployés et testés. Les pièces d’identité et vidéos ne sont pas collectées par ce formulaire. Elles nécessitent un dépôt sécurisé distinct, un accès limité aux agents habilités et une durée de conservation définie. Ne pas demander l’envoi de documents dans un chat Telegram ordinaire.</p>' +
      '</section>' +
      '</div>' +

      /* --- Mot de passe + livreurs ----------------------------- */
      '<section class="r-bloc"><h2 class="r-titre">Accès</h2>' +
        '<span class="etiquette">Changer le mot de passe de gestion</span>' +
        '<input class="champ" id="rNouveau" type="password" placeholder="Nouveau mot de passe" style="margin-bottom:9px">' +
        '<button class="btn btn--fantome" type="button" id="rChangeMdp">Changer le mot de passe</button>' +
        '<p class="r-aide">Les codes livreurs se gèrent dans ' +
          '<code>livreurs</code> : <code>insert</code> pour en ajouter, ' +
          '<code>actif = false</code> pour en retirer un.</p>' +
      '</section>' +

      '<button class="btn btn--accent btn--large" type="button" id="rEnregistrer">' +
        'Enregistrer les réglages</button>' +
      '<p class="plomb" style="margin-top:12px;text-align:center;font-size:12px">' +
        'Les changements sont visibles immédiatement sur la boutique.</p>';

    $$("#gCorpsReglages .r-bloc").forEach(function (section, index) {
      var titre = section.querySelector(":scope > .r-titre");
      if (!titre) return;
      var details = document.createElement("details");
      details.className = section.className + " r-accordion";
      if (index === 0) details.open = true;
      var summary = document.createElement("summary");
      summary.innerHTML = '<span class="r-titre">' + esc(titre.textContent) + '</span><span class="r-accordion__chevron" aria-hidden="true">⌄</span>';
      var body = document.createElement("div");
      body.className = "r-accordion__body";
      Array.prototype.slice.call(section.childNodes).forEach(function (node) {
        if (node !== titre) body.appendChild(node);
      });
      details.appendChild(summary);
      details.appendChild(body);
      section.replaceWith(details);
    });
    installerNavigationReglages();
    filtrerTemplates();
    rendreGestionnaireTemplates();
    apercuAccueil();
  }

  /* Navigation de la page Réglages : accès rapide par domaine,
     recherche locale et état explicite des modifications. */
  function installerNavigationReglages() {
    var corps = $("#gCorpsReglages");
    if (!corps || $("#rNavigation")) return;
    var sections = $$(".r-accordion", corps);
    var groupes = [
      { id: "boutique", nom: "Boutique", ico: "✦" },
      { id: "commandes", nom: "Commandes", ico: "▣" },
      { id: "notifications", nom: "Notifications", ico: "◉" },
      { id: "livraison", nom: "Livraison", ico: "↗" },
      { id: "catalogue", nom: "Catalogue", ico: "▦" },
      { id: "apparence", nom: "Apparence", ico: "◈" },
      { id: "securite", nom: "Sécurité", ico: "⌑" }
    ];
    function groupePour(titre) {
      var t = String(titre || "").toLowerCase();
      if (t.indexOf("telegram") >= 0 || t.indexOf("recevoir les commandes") >= 0) return "notifications";
      if (t.indexOf("livraison") >= 0) return "livraison";
      if (t.indexOf("canaux") >= 0 && t.indexOf("client") >= 0) return "commandes";
      if (t.indexOf("mode") >= 0 && t.indexOf("service") >= 0) return "commandes"; /* V114 : « Modes de service » (pluriel) */
      if (t.indexOf("gps") >= 0 || t.indexOf("livreur") >= 0) return "livraison";
      if (t.indexOf("catalogue") >= 0 || t.indexOf("template") >= 0 || t.indexOf("modèles") >= 0) return "catalogue";
      if (t.indexOf("personnalisation") >= 0 || t.indexOf("profil de boutique") >= 0 || t.indexOf("apparence") >= 0) return "apparence";
      if (t.indexOf("vérification") >= 0 || t.indexOf("accès") >= 0) return "securite";
      return "boutique";
    }
    sections.forEach(function (section, index) {
      var titre = section.querySelector("summary .r-titre");
      var nom = titre ? titre.textContent.trim() : "Réglage " + (index + 1);
      var groupe = groupePour(nom);
      section.id = "rSection" + index;
      section.setAttribute("data-r-group", groupe);
      section.setAttribute("data-r-title", nom.toLowerCase());
    });
    var barre = document.createElement("section");
    barre.className = "r-dashboard";
    barre.id = "rNavigation";
    barre.innerHTML =
      '<div class="r-dashboard__intro"><div><span class="r-dashboard__eyebrow">CENTRE DE CONTRÔLE</span><h1>Configurez votre boutique</h1><p>Retrouvez chaque réglage par thème. Vos produits et vos commandes restent inchangés.</p></div><span class="r-save-state" id="rSaveState" data-state="clean" aria-live="polite">✓ Tout est enregistré</span></div>' +
      '<label class="r-search"><span aria-hidden="true">⌕</span><input id="rSearchSettings" type="search" placeholder="Rechercher un réglage…" autocomplete="off"><kbd>⌘ K</kbd></label>' +
      '<nav class="r-settings-nav" aria-label="Familles de réglages"><button type="button" class="is-active" data-r-filter="all">Tout</button>' +
      groupes.map(function (g) { return '<button type="button" data-r-filter="' + g.id + '">' + g.ico + ' ' + g.nom + '</button>'; }).join("") +
      '</nav><p class="r-filter-count" id="rFilterCount" aria-live="polite">' + sections.length + ' rubriques</p>';
    corps.insertBefore(barre, corps.firstChild);
  }

  function marquerModifie() {
    var state = $("#rSaveState");
    if (state) { state.textContent = "● Modifications non enregistrées"; state.setAttribute("data-state", "dirty"); }
    var b = $("#rEnregistrer");
    if (b && !b.disabled) b.textContent = "Enregistrer les modifications";
  }
  function marquerEnregistre() {
    var state = $("#rSaveState");
    if (state) { state.textContent = "✓ Tout est enregistré"; state.setAttribute("data-state", "clean"); }
    var b = $("#rEnregistrer");
    if (b && !b.disabled) b.textContent = "Enregistrer les réglages";
  }

  function champ(id, label, valeur, placeholder, type, aide) {
    return '<div class="bloc-champ"><label class="etiquette" for="' + id + '">' + esc(label) + '</label>' +
      '<input class="champ" id="' + id + '" type="' + (type || "text") + '" value="' +
        esc(valeur === null || valeur === undefined ? "" : valeur) + '" placeholder="' + esc(placeholder || "") + '">' +
      (aide ? '<p class="r-aide">' + esc(aide) + '</p>' : "") +
    '</div>';
  }

  function val(id) { var e = $(id); return e ? e.value.trim() : ""; }
  function nombre(id) { var v = parseFloat(val(id).replace(",", ".")); return isFinite(v) ? v : 0; }

  /* =======================================================
     ACTIONS
     ======================================================= */
  /* V114 : un identifiant Telegram invalide était « corrigé » en silence (lettres supprimées),
     donc enregistré différent de la saisie. On refuse et on explique. */
  function chatTelegramValide() {
    var brut = val("#rTelegramChatId");
    return brut === "" || /^-?\d{5,20}$/.test(brut);
  }
  var MSG_CHAT_ID = "Identifiant Telegram invalide : chiffres uniquement, par exemple 123456789 ou -1001234567890.";

  function enregistrer() {
    var b = $("#rEnregistrer");
    if (!chatTelegramValide()) { dire(MSG_CHAT_ID, "ko"); return; }
    if (b) { b.disabled = true; b.textContent = "Enregistrement…"; }

    var accueil = {
      actif: !!(document.getElementById("aActif") || {}).checked,
      telegram: !!(document.getElementById("aTelegram") || {}).checked,
      potato: !!(document.getElementById("aPotato") || {}).checked,
      snapchat: !!(document.getElementById("aSnapchat") || {}).checked,
      whatsapp: !!(document.getElementById("aWhatsapp") || {}).checked,
      tiktok: !!(document.getElementById("aTiktok") || {}).checked,
      delai: Math.max(0, Math.min(30, parseFloat((document.getElementById("aDelai") || {}).value || 3))),
      titre: val("#aTitre"), commentaire: val("#aCommentaire"), bouton: val("#aBouton"),
      style: val("#aStyle") || "theme", taille: val("#aTaille") || "standard", cadre: val("#aCadre") || "round",
      fond: val("#aFond"), bordure: val("#aBordure"), accent: val("#aAccent"),
      duree: val("#aDuree") || "0", frequence: val("#aFrequence") || "once", icone: val("#aIcone") || "＋"
    };

    var charge = {
      p_mot_de_passe: mdp(),
      p_reglages: {
        nom: val("#rNom"),
        slogan: val("#rSlogan"),
        baseline: val("#rBaseline"),
        accroche: val("#rAccroche"),
        theme: ETAT.r.theme || "nuit-cafe",
        accueil: accueil
      },
      p_contact: construireCanaux(),
      p_notif: {
        telegram_chat_id: val("#rTelegramChatId").replace(/[^0-9-]/g, ""),
        telegram_link: val("#rTelegram"),
        whatsapp: tel(val("#rWhatsApp")),
        email: val("#rEmail")
      },
      p_livraison: {
        zone: val("#rZone"),
        frais: nombre("#rFrais"),
        gratuiteAPartirDe: nombre("#rSeuil"),
        minimum: nombre("#rMinimum"),
        creneaux: val("#rCreneaux").split(",").map(function (x) { return x.trim(); }).filter(Boolean)
      },
      p_infos: { retrait: val("#rRetrait"), secteur: (ETAT.r.infos && ETAT.r.infos.secteur) || "cafe", catalogue_layout: lire("corner69.catalogue.layout", (ETAT.r.infos && ETAT.r.infos.catalogue_layout) || "grid"), dashboard_layout: lire("corner69.dashboard.layout", (ETAT.r.infos && ETAT.r.infos.dashboard_layout) || "classic"), template_designs: collecterDesignsLocaux(), template_id: (ETAT.r.infos && ETAT.r.infos.template_id) || "", canaux_client: canauxClientCoches(), suivi_gps_client: $("#rSuiviGpsClient") ? $("#rSuiviGpsClient").checked : !!(ETAT.r.infos && ETAT.r.infos.suivi_gps_client === true), verification_client: { actif: false, activation_demandee: !!($("#rVerifActif") && $("#rVerifActif").checked), telegram_url: val("#rVerifTelegram"), phrase: val("#rVerifPhrase"), agent_secours: !!($("#rVerifAgent") && $("#rVerifAgent").checked) } },
      p_modes: {
        meetup: $("#mMeetup") ? $("#mMeetup").checked : false,
        livraison: $("#mLivraison") ? $("#mLivraison").checked : false,
        envoi: $("#mEnvoi") ? $("#mEnvoi").checked : false,
        lieu_meetup: val("#mLieu")
      }
    };

    /* Les modes passent par leur propre fonction : ils décident de
       ce que le client peut choisir, on ne les mêle pas au reste. */
    var modes = {
      meetup: $("#mMeetup") ? $("#mMeetup").checked : false,
      livraison: $("#mLivraison") ? $("#mLivraison").checked : false,
      envoi: $("#mEnvoi") ? $("#mEnvoi").checked : false,
      lieu_meetup: val("#mLieu")
    };
    if (!modes.meetup && !modes.livraison && !modes.envoi) {
      dire("Laissez au moins un mode ouvert.", "ko");
      if (b) { b.disabled = false; b.textContent = "Enregistrer les réglages"; }
      return;
    }

    if (!API.enLigne) {
      var r0 = ETAT.r || {};
      r0.nom = val("#rNom"); r0.slogan = val("#rSlogan");
      r0.baseline = val("#rBaseline"); r0.accroche = val("#rAccroche");
      r0.theme = ETAT.r.theme || r0.theme || "cacao";
      r0.livraison = r0.livraison || {};
      r0.livraison.zone = val("#rZone");
      r0.livraison.frais = nombre("#rFrais");
      r0.livraison.gratuiteAPartirDe = nombre("#rSeuil");
      r0.livraison.minimum = nombre("#rMinimum");
      r0.livraison.creneaux = val("#rCreneaux").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      r0.infos = r0.infos || {};
      r0.infos.retrait = val("#rRetrait");
      r0.infos.catalogue_layout = lire("corner69.catalogue.layout", (r0.infos && r0.infos.catalogue_layout) || "grid");
      r0.infos.secteur = (ETAT.r.infos && ETAT.r.infos.secteur) || r0.infos.secteur || "cafe";
      r0.infos.template_id = (ETAT.r.infos && ETAT.r.infos.template_id) || r0.infos.template_id || "";
      r0.infos.suivi_gps_client = charge.p_infos.suivi_gps_client;
      r0.infos.canaux_client = charge.p_infos.canaux_client;
      r0.infos.verification_client = charge.p_infos.verification_client;
      /* Les canaux se construisent à partir des champs remplis :
         un canal vide et éteint ne doit pas apparaître côté client. */
      r0.contact = construireCanaux();
      r0.notif = charge.p_notif;
      ETAT.notif = r0.notif;
      ETAT.contact = contactsVersObjet(r0.contact);
      r0.modes = modes;
      r0.accueil = accueil;
      ecrire("corner69.reglages.demo", r0);
      ETAT.r = r0;
      if (window.Corner69StoreConfig) window.Corner69StoreConfig.apply(r0);
      else if (window.Corner69Theme) window.Corner69Theme.appliquer(r0.theme);
      ecrire("corner69.theme", r0.theme);
      marquerEnregistre();
      dire("Réglages enregistrés (démonstration)", "ok");
      if (b) { b.disabled = false; b.textContent = "Enregistrer les réglages"; }
      return;
    }
    var modesEnregistres = false;
    API.gestionModesEcrire(mdp(), modes).then(function (mm) {
      if (!mm || !mm.ok) throw new Error((mm && mm.erreur) || "Modes refusés.");
      modesEnregistres = true;
      return API.reglagesEcrire(charge);
    }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Enregistrement refusé.");
      ETAT.r = ETAT.r || {}; ETAT.r.infos = ETAT.r.infos || {};
      ETAT.r.infos.dashboard_layout = charge.p_infos.dashboard_layout;
      ETAT.r.infos.suivi_gps_client = charge.p_infos.suivi_gps_client;
      ETAT.r.infos.canaux_client = charge.p_infos.canaux_client;
      ETAT.r.infos.template_designs = charge.p_infos.template_designs;
      synchroniserInfosLocales(ETAT.r.infos);
      marquerEnregistre();
      dire("Réglages enregistrés", "ok");
      return API.reglagesGestion(mdp()).then(function (x) {
        if (x && x.ok) { ETAT.r = x.reglages || ETAT.r; ETAT.contact = contactsVersObjet(ETAT.r.contact); ETAT.notif = (ETAT.r.notif && !Array.isArray(ETAT.r.notif)) ? ETAT.r.notif : {}; }
      }).catch(function (e) {
        dire("Réglages enregistrés, mais leur relecture a échoué : " + e.message, "ko");
      });
    }).catch(function (e) {
      dire((modesEnregistres ? "Modes de service enregistrés, mais les autres réglages ont échoué : " : "Enregistrement impossible : ") + e.message, "ko");
      marquerModifie();
    }).then(function () { if (b) { b.disabled = false; b.textContent = "Enregistrer les réglages"; } });
  }

  function changerMdp() {
    var v = val("#rNouveau");
    if (v.length < 6) { dire("6 caractères minimum.", "ko"); return; }
    API.changerMotDePasse(mdp(), v).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Refusé.");
      garderMdp(v);
      if ($("#rNouveau")) $("#rNouveau").value = "";
      dire("Mot de passe changé", "ok");
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  /* Le test envoie un message par canal allumé, et rend le
     verdict séparément : le commerçant doit savoir lequel passe
     et lequel ne passe pas, pas juste « ça marche » ou non. */
  function tester() {
    var zone = $("#rTestRes");
    var b = $("#rTest");
    if (!chatTelegramValide()) { if (zone) zone.textContent = MSG_CHAT_ID; return; }
    if (!API.enLigne) {
      if (zone) zone.textContent = "Mode démonstration : les coordonnées sont enregistrées sur cet appareil, mais aucun message Telegram réel ne peut être envoyé tant que la boutique n'est pas en ligne.";
      return;
    }
    if (b) { b.disabled = true; b.textContent = "Envoi du test…"; }
    API.notifierTest(mdp(), tel(val("#rWhatsApp")), val("#rTelegramChatId").replace(/[^0-9-]/g, ""), val("#rEmail"))
      .then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.erreur) || "Test refusé.");
        var verdicts = r.verdicts || [];
        if (!verdicts.length) {
          if (zone) zone.innerHTML = '<b style="color:var(--c-alerte)">Aucun canal allumé.</b> ' +
            'Remplissez un canal et activez son interrupteur : sans cela, aucune commande ne vous sera signalée.';
          return;
        }
        if (zone) zone.innerHTML = verdicts.map(function (v) {
          var ok = v.etat === "parti";
          var couleur = ok ? "var(--c-ok)" : "var(--c-alerte)";
          return '<div class="t-test"><b style="color:' + couleur + '">' +
            (ok ? "✓" : "✕") + " " + esc(v.nom) + '</b> — ' + esc(v.message) + '</div>';
        }).join("");
      })
      .catch(function (e) { if (zone) zone.textContent = "Échec du test : " + e.message; })
      .then(function () { if (b) { b.disabled = false; b.textContent = "Tester mes notifications"; } });
  }

  function apercuAccueil() {
    var box=$("#aApercu"); if(!box)return;
    var titre=val("#aTitre")||"Ajouter à l’écran d’accueil", commentaire=val("#aCommentaire"), bouton=val("#aBouton")||"J’ai compris";
    var style=val("#aStyle")||"theme", taille=val("#aTaille")||"standard", cadre=val("#aCadre")||"round";
    box.className="a-apercu a-apercu--"+style+" a-apercu--"+taille+" a-apercu--"+cadre;
    box.style.setProperty("--a-fond",val("#aFond")||"var(--c-carte)");box.style.setProperty("--a-bordure",val("#aBordure")||"var(--c-bordure)");box.style.setProperty("--a-accent",val("#aAccent")||"var(--c-accent)");
    var t=$("#aApercuTitre"),c=$("#aApercuTexte"),b=$("#aApercuBouton"),ic=box.querySelector(".a-apercu__icone");if(t)t.textContent=titre;if(c)c.textContent=commentaire;if(b)b.textContent=bouton;if(ic)ic.textContent=val("#aIcone")||"＋";
  }

  /* =======================================================
     ÉVÉNEMENTS
     ======================================================= */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && $("#rTemplateModal") && !$("#rTemplateModal").hidden) fermerApercuTemplate();
  });

  document.addEventListener("change", function (e) {
    if (e.target && e.target.id === "rTemplateFiltre") {
      filtrerTemplates();
    }
    if (e.target && e.target.id === "rTemplateMetier") filtrerTemplates();
  });
  document.addEventListener("input", function (e) {
    if (e.target && e.target.hasAttribute("data-template-design")) mettreAJourDesignDepuisCommandes();
  });
  document.addEventListener("change", function (e) {
    if (e.target && e.target.hasAttribute("data-template-design")) mettreAJourDesignDepuisCommandes();
  });

  var templateEnApercu = "";
  var templatePageApercu = "home";
  var templateProduitsApercu = [];
  var PAGES_APERCU_TEMPLATE = [
    ["home", "Accueil"], ["catalog", "Catalogue"], ["product", "Fiche produit"],
    ["cart", "Panier"], ["checkout", "Commande"]
  ];
  function produitsPourApercu() {
    function locaux() {
      var perso = null;
      try { perso = JSON.parse(localStorage.getItem("corner69.produits.perso")); } catch (e) {}
      var source = perso && perso.length ? perso : (window.CORNER69_PRODUITS || []);
      return Array.isArray(source) ? source : [];
    }
    if (API.enLigne && typeof API.catalogue === "function") {
      return API.catalogue().then(function (liste) {
        return Array.isArray(liste) && liste.length ? liste : locaux();
      }).catch(locaux);
    }
    return Promise.resolve(locaux());
  }
  function champProduit(p, cles, defaut) {
    for (var i = 0; i < cles.length; i++) {
      var v = p && p[cles[i]];
      if (v !== undefined && v !== null && String(v).trim() !== "") return v;
    }
    return defaut;
  }
  function imageProduit(p) {
    var media = Array.isArray(p.medias) ? p.medias[0] : "";
    var raw = champProduit(p, ["image", "photo", "image_url", "photo_url", "visuel"], media);
    if (raw && typeof raw === "object") raw = raw.url || raw.src || "";
    raw = String(raw || "").trim();
    if (!raw || /^javascript:/i.test(raw)) return "";
    if (/^data:/i.test(raw) && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw)) return "";
    return raw;
  }
  function prixProduit(p) {
    var n = Number(champProduit(p, ["prix", "price"], 0));
    return isFinite(n) && n > 0 ? n.toLocaleString("fr-FR", {style:"currency",currency:"EUR"}) : "Prix à définir";
  }
  function rendreCartesApercu(t, liste) {
    var produits = (liste || []).filter(function(p){ return p && (p.actif !== false) && String(champProduit(p,["stock"],"disponible")).toLowerCase() !== "epuise"; }).slice(0, 6);
    if (!produits.length) return '<p class="tp-empty">Ajoutez des produits à votre catalogue pour les voir apparaître dans cet aperçu.</p>';
    return produits.map(function(p, i) {
      var nom = champProduit(p, ["nom", "name", "titre", "title"], "Produit");
      var desc = champProduit(p, ["description", "desc"], "");
      var image = imageProduit(p);
      var video = champProduit(p, ["video", "video_url"], "");
      var format = champProduit(p, ["format", "variant", "conditionnement"], "");
      var media = image ? '<img src="'+esc(image)+'" alt="" loading="lazy">' : '<span class="tp-photo__placeholder">'+esc(champProduit(p,["emoji"],"✦"))+'</span>';
      var promo = Number(champProduit(p,["promo"],0));
      var prix = promo > 0 ? '<strong>'+esc(promo.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}))+'</strong><small class="tp-old-price">'+esc(prixProduit(p))+'</small>' : '<strong>' + esc(prixProduit(p)) + '</strong>';
      return '<article class="tp-card tp-card--' + esc(t.family) + '"><div class="tp-photo">' + media + (video ? '<span class="tp-media-tag">Vidéo</span>' : '') + '</div><b>' + esc(nom) + '</b>' + (format ? '<small>' + esc(format) + '</small>' : '') + (desc ? '<small>' + esc(String(desc).slice(0,88)) + '</small>' : '') + prix + '</article>';
    }).join("");
  }
  function rendreProfilMetierApercu(api, architecture) {
    var workflow = api.getWorkflow(architecture);
    if (!workflow) return "";
    function puces(items) {
      return (items || []).map(function(item) {
        return '<span class="tp-workflow-chip">' + esc(String(item).replace(/_/g, " ")) + '</span>';
      }).join("");
    }
    return '<section class="tp-workflow" aria-label="Parcours métier du modèle">' +
      '<div class="tp-workflow__head"><small>PARCOURS MÉTIER</small><b>Une structure adaptée à cette activité</b></div>' +
      '<div class="tp-workflow__group"><span>Options proposées</span><div>' + puces(workflow.productOptions) + '</div></div>' +
      '<div class="tp-workflow__group"><span>Organisation du catalogue</span><div>' + puces(workflow.merchandising) + '</div></div>' +
      '<div class="tp-workflow__group"><span>Modes de service</span><div>' + puces(workflow.fulfillment) + '</div></div>' +
      '<div class="tp-workflow__group"><span>Contenus utiles</span><div>' + puces(workflow.content) + '</div></div>' +
      '<p class="tp-workflow__note">Configuration indicative du métier : les options sont présentées ici en aperçu et ne modifient pas vos fiches produits.</p>' +
    '</section>';
  }
  function echapperUrlApercu(value) {
    var url = String(value || "").trim();
    if (!url || /^javascript:/i.test(url)) return "";
    if (/^data:/i.test(url) && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url)) return "";
    return url;
  }
  function rendreNavigationPagesApercu(page) {
    return '<nav class="tp-preview-tabs" role="tablist" aria-label="Pages de la boutique">' + PAGES_APERCU_TEMPLATE.map(function(item) {
      var actif = item[0] === page;
      return '<button type="button" role="tab" data-template-page="' + item[0] + '" aria-selected="' + (actif ? 'true' : 'false') + '" class="' + (actif ? 'is-active' : '') + '">' + item[1] + '</button>';
    }).join("") + '</nav>';
  }
  function rendrePageApercuTemplate(t, page, liste) {
    var api = window.Corner69Templates, architecture = api.architectures[t.architecture];
    var produits = (liste || []).filter(function(p) { return p && p.actif !== false; });
    var premier = produits[0] || {};
    var nom = champProduit(premier, ["nom", "name", "titre", "title"], "Produit de démonstration");
    var description = champProduit(premier, ["description", "desc"], "Description de votre produit, ses caractéristiques et les informations utiles à vos clients.");
    var photo = echapperUrlApercu(imageProduit(premier));
    var visuel = photo ? '<img src="' + esc(photo) + '" alt="' + esc(nom) + '" loading="lazy">' : '<span class="tp-photo__placeholder">' + esc(champProduit(premier,["emoji"],"✦")) + '</span>';
    var sections = (architecture.sections || []).slice(0, 5);
    var contenu = "";
    if (page === "home") {
      contenu = '<div class="tp-hero"><small>' + esc(architecture.name.toUpperCase()) + '</small><h2>' + esc(t.family === "minimal" ? "L’essentiel, parfaitement choisi." : t.family === "immersive" ? "Découvrez notre univers." : t.family === "masonry" ? "Des pièces qui inspirent." : t.family === "premium" ? "L’excellence dans chaque détail." : "Une sélection qui vous ressemble.") + '</h2><p>Une boutique pensée pour votre activité.</p><span class="tp-fake-button">Découvrir la sélection</span></div><nav class="tp-nav">' + sections.map(function(x){return '<span>' + esc(x.replace(/-/g," ")) + '</span>';}).join("") + '</nav>' + rendreProfilMetierApercu(api,t.architecture) + '<section class="tp-content"><div class="tp-heading"><small>À DÉCOUVRIR</small><h3>Nos sélections</h3></div><div class="tp-products">' + rendreCartesApercu(t, produits.slice(0,3)) + '</div></section>';
    } else if (page === "catalog") {
      contenu = '<nav class="tp-nav">' + sections.map(function(x){return '<span>' + esc(x.replace(/-/g," ")) + '</span>';}).join("") + '</nav><section class="tp-content"><div class="tp-heading"><small>TOUS NOS ARTICLES</small><h3>' + esc(architecture.name) + '</h3></div><div class="tp-fake-filters"><span>Catégories</span><span>Disponibilité</span><span>Prix</span></div><div class="tp-products">' + rendreCartesApercu(t, produits.slice(0,6)) + '</div></section>';
    } else if (page === "product") {
      contenu = '<section class="tp-content tp-product-detail"><div class="tp-product-image">' + visuel + '</div><div class="tp-product-info"><small>FICHE PRODUIT</small><h3>' + esc(nom) + '</h3><strong>' + esc(prixProduit(premier)) + '</strong><p>' + esc(String(description).slice(0,260)) + '</p><label>Option / variante</label><div class="tp-fake-options"><span>Standard</span><span>Choisir une option</span></div><span class="tp-fake-button">Ajouter au panier — aperçu</span><small class="tp-preview-note">Action désactivée dans cet aperçu.</small></div></section>';
    } else if (page === "cart") {
      contenu = '<section class="tp-content"><div class="tp-heading"><small>VOTRE SÉLECTION</small><h3>Panier</h3></div><div class="tp-cart-line"><div class="tp-cart-thumb">' + visuel + '</div><div><b>' + esc(nom) + '</b><small>Variante : à sélectionner</small><small>Quantité : 1 (exemple)</small></div><strong>' + esc(prixProduit(premier)) + '</strong></div><div class="tp-cart-total"><span>Sous-total indicatif</span><b>' + esc(prixProduit(premier)) + '</b></div><span class="tp-fake-button">Continuer vers la commande</span><small class="tp-preview-note">Panier fictif : aucune donnée n’est ajoutée ou modifiée.</small></section>';
    } else {
      contenu = '<section class="tp-content"><div class="tp-heading"><small>DERNIÈRE ÉTAPE</small><h3>Finaliser la commande</h3></div><div class="tp-checkout-steps"><b>1. Coordonnées</b><span>2. Livraison ou retrait</span><span>3. Récapitulatif</span></div><div class="tp-checkout-fields"><label>Nom et prénom<input value="Exemple client" readonly></label><label>Adresse e-mail<input value="client@exemple.fr" readonly></label><label>Mode de réception<input value="À définir selon la boutique" readonly></label></div><div class="tp-cart-total"><span>Total indicatif</span><b>' + esc(prixProduit(premier)) + '</b></div><span class="tp-fake-button">Commande non envoyée</span><small class="tp-preview-note">Simulation uniquement : aucun paiement, envoi ou enregistrement de commande.</small></section>';
    }
    return '<div class="tp-device tp-device--' + esc(t.family) + ' tp-arch--' + esc(t.architecture) + '"><div class="tp-top"><span>☰</span><b>' + esc(ETAT.r.nom || "MA BOUTIQUE") + '</b><span>♡</span></div>' + contenu + '<div class="tp-bottom"><span>⌂ Accueil</span><span>▦ Catalogue</span><span>♡ Favoris</span><span>▣ Panier</span></div></div>';
  }
  var templateDesignDraft = null;
  var templateDeviceMode = "desktop";
  function normaliserDesignTemplate(raw) { return window.Corner69TemplateDesign.normalize(raw); }
  function chargerDesignTemplate(id) {
    templateDesignDraft = window.Corner69TemplateDesign.load(id);
    remplirCommandesDesignTemplate();
  }
  function remplirCommandesDesignTemplate() {
    if (!templateDesignDraft) return;
    Object.keys(templateDesignDraft).forEach(function(k) {
      var el = $("[data-template-design=\"" + k + "\"]");
      if (el) { if (el.type === "checkbox") el.checked = !!templateDesignDraft[k]; else el.value = templateDesignDraft[k]; }
    });
    $$("[data-template-device]").forEach(function(el) { el.setAttribute("aria-pressed", el.getAttribute("data-template-device") === templateDeviceMode ? "true" : "false"); });
  }
  function appliquerDesignApercuTemplate() {
    var device = $("#rTemplatePreviewPage .tp-device"), d = templateDesignDraft;
    if (!device || !d) return;
    var fonts = {system:"system-ui, -apple-system, BlinkMacSystemFont, sans-serif", serif:"Georgia, 'Times New Roman', serif", sans:"Arial, Helvetica, sans-serif", mono:"'Courier New', monospace"};
    device.setAttribute("data-corner69-design", "true");
    device.setAttribute("data-button-style", d.buttonStyle);
    device.setAttribute("data-show-workflow", d.showWorkflow ? "true" : "false");
    device.setAttribute("data-workflow-position", d.workflowPosition);
    device.style.setProperty("--tp-custom-border", d.blockBorder);
    device.style.setProperty("--tp-custom-block-margin", d.blockMargin + "px");
    device.style.setProperty("--tp-custom-product-columns", d.productColumns);
    device.style.setProperty("--tp-custom-primary", d.primary);
    device.style.setProperty("--tp-custom-secondary", d.secondary);
    device.style.setProperty("--tp-custom-accent", d.accent);
    device.style.setProperty("--tp-custom-bg", d.background);
    device.style.setProperty("--tp-custom-ink", d.text);
    device.style.setProperty("--tp-custom-block", d.blockBackground);
    device.style.setProperty("--tp-custom-font", fonts[d.font]);
    device.style.setProperty("--tp-custom-title-size", d.titleSize + "px");
    device.style.setProperty("--tp-custom-body-size", d.bodySize + "px");
    device.style.setProperty("--tp-custom-button-radius", (d.buttonStyle === "pill" ? 999 : d.buttonStyle === "square" ? 0 : d.buttonRadius) + "px");
    device.style.setProperty("--tp-custom-block-spacing", d.blockSpacing + "px");
    device.style.setProperty("--tp-custom-block-radius", d.blockRadius + "px");
    device.style.maxWidth = templateDeviceMode === "mobile" ? "375px" : templateDeviceMode === "tablet" ? "700px" : "100%";
    device.style.width = "100%";
    var label = $("#rTemplateDeviceStatus");
    if (label) label.textContent = templateDeviceMode === "mobile" ? "Aperçu smartphone · 375 px" : templateDeviceMode === "tablet" ? "Aperçu tablette · 700 px" : "Aperçu ordinateur · largeur disponible";
  }
  function mettreAJourDesignDepuisCommandes() {
    if (!templateDesignDraft) return;
    Object.keys(templateDesignDraft).forEach(function(k) {
      var el = $("[data-template-design=\"" + k + "\"]");
      if (el) templateDesignDraft[k] = el.type === "checkbox" ? el.checked : el.value;
    });
    templateDesignDraft = normaliserDesignTemplate(templateDesignDraft);
    appliquerDesignApercuTemplate();
  }
  function sauvegarderDesignTemplate() {
    if (!templateEnApercu || !templateDesignDraft) return;
    mettreAJourDesignDepuisCommandes();
    try {
      templateDesignDraft = window.Corner69TemplateDesign.save(templateEnApercu, templateDesignDraft);
      persisterInfosAffichage("Personnalisation du modèle enregistrée").catch(function () {});
      if (!API.enLigne) dire("Personnalisation enregistrée localement pour ce modèle.", "ok");
    } catch (e) { dire("Échec de sauvegarde de la personnalisation : " + (e.message || "stockage indisponible"), "ko"); }
  }
  function reinitialiserDesignTemplate() {
    if (!templateEnApercu) return;
    if (!window.confirm("Réinitialiser uniquement les réglages visuels de ce modèle ? Les produits, prix, stocks, commandes, clients et médias commerciaux seront conservés.")) return;
    try {
      templateDesignDraft = window.Corner69TemplateDesign.reset(templateEnApercu);
      remplirCommandesDesignTemplate(); appliquerDesignApercuTemplate();
      if (ETAT.r && ETAT.r.infos && ETAT.r.infos.template_designs) delete ETAT.r.infos.template_designs[templateEnApercu];
      persisterInfosAffichage("Réglages visuels réinitialisés").catch(function () {});
      if (!API.enLigne) dire("Réglages visuels réinitialisés. Les données commerciales sont inchangées.", "ok");
    } catch (e) { dire("Réinitialisation impossible : " + (e.message || "erreur de stockage"), "ko"); }
  }
  function afficherPageApercuTemplate() {
    var api = window.Corner69Templates, t = api && api.get(templateEnApercu);
    var body = $("#rTemplatePreviewBody");
    if (!t || !body) return;
    body.innerHTML = rendreNavigationPagesApercu(templatePageApercu) + '<div id="rTemplatePreviewPage">' + rendrePageApercuTemplate(t, templatePageApercu, templateProduitsApercu) + '</div>';
    appliquerDesignApercuTemplate();
  }
  function ouvrirApercuTemplate(id) {
    var api = window.Corner69Templates, t = api && api.get(id);
    if (!t) return;
    templateEnApercu = id;
    templatePageApercu = "home";
    templateProduitsApercu = [];
    chargerDesignTemplate(id);
    var modal = $("#rTemplateModal"), body = $("#rTemplatePreviewBody"), titre = $("#rTemplatePreviewTitle");
    if (!modal || !body) return;
    titre.textContent = t.name;
    afficherPageApercuTemplate();
    modal.hidden = false; modal.setAttribute("aria-hidden", "false"); document.body.classList.add("r-template-open");
    var apply = $("#rTemplateApply"); if (apply) apply.textContent = "Choisir " + t.name;
    produitsPourApercu().then(function(liste) {
      if (templateEnApercu !== id || modal.hidden) return;
      templateProduitsApercu = Array.isArray(liste) ? liste : [];
      afficherPageApercuTemplate();
    });
  }
  function fermerApercuTemplate() {
    var modal = $("#rTemplateModal"); if (!modal) return;
    modal.hidden = true; modal.setAttribute("aria-hidden", "true"); document.body.classList.remove("r-template-open");
  }
  function appliquerTemplateEnCours() {
    var api = window.Corner69Templates, t = api && api.get(templateEnApercu); if (!t) return;
    if (!window.confirm("Appliquer « " + t.name + " » ? Seule la présentation de la boutique changera. Vos produits, variantes, prix, promotions, stocks, médias commerciaux, commandes et clients seront conservés.")) return;
    if (API.enLigne && t.custom) { dire("Ce modèle personnalisé est enregistré uniquement sur cet appareil. La synchronisation serveur de la bibliothèque n’est pas encore disponible ; il ne peut pas être appliqué en mode connecté.", "ko"); return; }
    ETAT.r.infos = ETAT.r.infos || {};
    var ancienTemplateId = ETAT.r.infos.template_id || "";
    try { api.recordSelection(ancienTemplateId, t.id); }
    catch (historiqueErreur) { dire(historiqueErreur.message || "Historique indisponible.", "ko"); return; }
    ETAT.r.infos.template_id = t.id;
    api.apply(ETAT.r.infos.secteur || "cafe", t.id);
    $$("#rTemplateGrid [data-template-preview]").forEach(function(el) {
      var active = el.getAttribute("data-template-preview") === t.id;
      el.setAttribute("aria-pressed", active ? "true" : "false");
      var label = el.querySelector(".r-template-selected"); if (label) label.textContent = active ? "✓ Modèle actif" : "Ouvrir l’aperçu ↗";
    });
    var etat = $("#rTemplateEtat"); if (etat) etat.textContent = t.name + " choisi. Enregistrez les réglages pour conserver ce modèle.";
    fermerApercuTemplate();
  }

  function revenirTemplatePrecedent() {
    if (API.enLigne) { dire("Le retour arrière de la bibliothèque reste local en démo ; il n'est pas activé en mode connecté.", "ko"); return; }
    var api = window.Corner69Templates;
    if (!api) return;
    var courant = (ETAT.r && ETAT.r.infos && ETAT.r.infos.template_id) || "";
    try {
      var precedent = api.rollbackSelection(courant);
      if (precedent === null) { dire("Aucun retour arrière disponible pour ce modèle.", "ko"); return; }
      if (precedent && !api.get(precedent)) { dire("Le modèle précédent n'est plus disponible. Aucun changement appliqué.", "ko"); return; }
      ETAT.r.infos.template_id = precedent;
      api.apply(ETAT.r.infos.secteur || "cafe", precedent);
      rafraichirGalerieTemplates();
      var t = precedent ? api.get(precedent) : null;
      var etat = $("#rTemplateEtat"); if (etat) etat.textContent = t ? t.name + " restauré. Enregistrez les réglages pour conserver ce modèle." : "Style automatique restauré. Enregistrez les réglages pour conserver ce choix.";
      dire("Modèle précédent restauré. Pensez à enregistrer les réglages.", "ok");
    } catch (err) { dire(err.message || "Retour arrière impossible.", "ko"); }
  }

  function rendreGestionnaireTemplates() {
    var zone = $("#rTemplateAdminList"), api = window.Corner69Templates;
    if (!zone || !api) return;
    var items = api.custom();
    zone.innerHTML = items.length ? items.map(function(t) {
      var status = t.status === "published" ? "Publié dans cette galerie" : (t.status === "archived" ? "Archivé" : "Brouillon privé sur cet appareil");
      return '<article class="r-template-admin-card"><div><b>' + esc(t.name) + '</b><small>' + esc(api.architectures[t.architecture].name) + ' · ' + esc(t.familyName) + ' · v' + Number(t.version || 1) + '</small><small>' + esc(status) + '</small></div><div class="r-template-admin-card__actions"><button type="button" data-template-admin-action="edit" data-template-admin-id="' + esc(t.id) + '">Modifier</button><button type="button" data-template-admin-action="duplicate" data-template-admin-id="' + esc(t.id) + '">Dupliquer</button><button type="button" data-template-admin-action="toggle" data-template-admin-id="' + esc(t.id) + '">' + (t.status === "published" ? "Retirer de la galerie" : "Publier") + '</button><button type="button" data-template-admin-action="archive" data-template-admin-id="' + esc(t.id) + '">Archiver</button></div></article>';
    }).join("") : '<p class="r-template-admin__empty">Aucun modèle personnalisé pour le moment. Créez-en un ci-dessus ou dupliquez un modèle de la galerie.</p>';
  }
  function rafraichirGalerieTemplates() {
    var zone = $("#rTemplateGrid"), api = window.Corner69Templates;
    if (!zone || !api) return;
    zone.innerHTML = api.list.filter(function(t){return !t.custom || t.status === "published";}).map(function(t){
      var active = (ETAT.r.infos && ETAT.r.infos.template_id || "") === t.id;
      return '<button type="button" class="r-template-choice" data-template-preview="' + esc(t.id) + '" data-template-choice="' + esc(t.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '"><span class="r-template-swatch r-template-swatch--' + esc(t.family) + '"><i></i><i></i><i></i></span><b>' + esc(t.name) + '</b><small>' + esc(t.description) + '</small><span class="r-template-selected">' + (active ? '✓ Modèle actif' : 'Ouvrir l’aperçu ↗') + '</span></button>';
    }).join("");
    filtrerTemplates();
  }
  function reinitialiserFormulaireTemplateAdmin() {
    ["rTemplateAdminId","rTemplateAdminName","rTemplateAdminDescription"].forEach(function(id){var el=$("#"+id);if(el)el.value="";});
    var b=$("#rTemplateAdminSave"); if(b)b.textContent="Créer le modèle";
    var c=$("#rTemplateAdminCancel"); if(c)c.hidden=true;
  }
  function traiterActionTemplateAdmin(action, id) {
    var api=window.Corner69Templates, t=api && api.get(id); if(!api || !t)return;
    try {
      if(action === "edit") {
        $("#rTemplateAdminId").value=t.id; $("#rTemplateAdminName").value=t.name; $("#rTemplateAdminDescription").value=t.description;
        $("#rTemplateAdminArchitecture").value=t.architecture; $("#rTemplateAdminFamily").value=t.family;
        $("#rTemplateAdminSave").textContent="Enregistrer les modifications"; $("#rTemplateAdminCancel").hidden=false;
        $("#rTemplateAdminName").focus(); return;
      }
      if(action === "duplicate") { var copy=api.duplicate(id); rendreGestionnaireTemplates(); dire("Copie créée en brouillon : "+copy.name,"ok"); return; }
      if(action === "toggle") { api.update(id,{status:t.status === "published" ? "draft" : "published"}); }
      if(action === "archive") { if(!window.confirm("Archiver ce modèle ? Il ne sera plus proposé dans la galerie."))return; api.archive(id); if(ETAT.r.infos && ETAT.r.infos.template_id===id) ETAT.r.infos.template_id=""; }
      rendreGestionnaireTemplates(); rafraichirGalerieTemplates(); dire("État du modèle mis à jour.","ok");
    } catch(err) { dire(err.message || "Action impossible.","ko"); }
  }
  function filtrerTemplates() {
    var famille = val("#rTemplateFiltre"), metier = val("#rTemplateMetier");
    $$("#rTemplateGrid [data-template-choice]").forEach(function(el) {
      var t = window.Corner69Templates && window.Corner69Templates.get(el.getAttribute("data-template-choice"));
      el.hidden = !t || (!!famille && t.family !== famille) || (!!metier && t.architecture !== metier);
    });
  }

  document.addEventListener("click", function (e) {
    var adminAction = e.target.closest("[data-template-admin-action]");
    if (adminAction) { traiterActionTemplateAdmin(adminAction.getAttribute("data-template-admin-action"), adminAction.getAttribute("data-template-admin-id")); return; }
    if (e.target.closest("#rTemplateAdminCancel")) { reinitialiserFormulaireTemplateAdmin(); return; }
    if (e.target.closest("#rTemplateAdminSave")) {
      var apiAdmin=window.Corner69Templates, editId=val("#rTemplateAdminId"), dataAdmin={name:val("#rTemplateAdminName"),description:val("#rTemplateAdminDescription"),architecture:val("#rTemplateAdminArchitecture"),family:val("#rTemplateAdminFamily")};
      if (!dataAdmin.name) { dire("Donnez un nom au modèle.","ko"); return; }
      try { if(editId) apiAdmin.update(editId,dataAdmin); else apiAdmin.create(dataAdmin); reinitialiserFormulaireTemplateAdmin(); rendreGestionnaireTemplates(); rafraichirGalerieTemplates(); dire("Modèle enregistré en local.","ok"); }
      catch(errAdmin) { dire(errAdmin.message || "Enregistrement impossible.","ko"); }
      return;
    }
    if (e.target.closest("#rEnregistrer") || e.target.closest("#aEnregistrer")) { enregistrer(); return; }
    var deviceTemplate = e.target.closest("[data-template-device]");
    if (deviceTemplate) { templateDeviceMode = deviceTemplate.getAttribute("data-template-device") || "desktop"; remplirCommandesDesignTemplate(); appliquerDesignApercuTemplate(); return; }
    if (e.target.closest("#rTemplateDesignSave")) { sauvegarderDesignTemplate(); return; }
    if (e.target.closest("#rTemplateDesignReset")) { reinitialiserDesignTemplate(); return; }
    var pageTemplate = e.target.closest("[data-template-page]");
    if (pageTemplate) {
      templatePageApercu = pageTemplate.getAttribute("data-template-page") || "home";
      afficherPageApercuTemplate();
      return;
    }
    var fermerTemplate = e.target.closest("[data-template-close]");
    if (fermerTemplate) { fermerApercuTemplate(); return; }
    var ouvrirTemplate = e.target.closest("[data-template-preview]");
    if (ouvrirTemplate) { ouvrirApercuTemplate(ouvrirTemplate.getAttribute("data-template-preview")); return; }
    if (e.target.closest("#rTemplateApply")) { appliquerTemplateEnCours(); return; }
    if (e.target.closest("#rTemplateRollback")) { revenirTemplatePrecedent(); return; }
    if (e.target.closest("#rChangeMdp")) { changerMdp(); return; }
    if (e.target.closest("#rTest")) { tester(); return; }
    if (e.target.closest("#aDefaut")) {
      var defaults = {titre:"Ajouter à l’écran d’accueil",commentaire:"Installez la boutique sur votre écran d’accueil pour y accéder en un clic, afin d’y accéder rapidement et de l’ouvrir directement depuis votre écran d’accueil.",bouton:"J’ai compris",style:"gold",taille:"standard",cadre:"round",fond:"#15141b",bordure:"#c69a50",accent:"#e9a83b",duree:"0",frequence:"once",icone:"＋"};
      Object.keys(defaults).forEach(function(k){var el=$("#a"+k.charAt(0).toUpperCase()+k.slice(1));if(el)el.value=defaults[k];});
      apercuAccueil(); dire("Modèle d’origine restauré dans l’aperçu", "ok"); return;
    }
    var secteurBtn = e.target.closest("#rSectorGrid [data-store-sector]");
    if (secteurBtn) {
      var secteurId = secteurBtn.getAttribute("data-store-sector");
      var profilSecteur = window.Corner69Theme && window.Corner69Theme.secteurs[secteurId];
      if (!profilSecteur) return;
      ETAT.r = ETAT.r || {}; ETAT.r.infos = ETAT.r.infos || {};
      ETAT.r.infos.secteur = secteurId;
      if (window.Corner69Templates) {
        var templateActuel = window.Corner69Templates.get(ETAT.r.infos.template_id || "");
        if (templateActuel && templateActuel.architecture !== window.Corner69Templates.getSector(secteurId)) {
          ETAT.r.infos.template_id = "";
          $$("#rTemplateGrid [data-template-choice]").forEach(function(el) {
            el.setAttribute("aria-pressed", "false");
            var label = el.querySelector(".r-template-selected");
            if (label) label.textContent = "Prévisualiser / choisir";
          });
        }
        window.Corner69Templates.apply(secteurId, ETAT.r.infos.template_id);
      }
      ETAT.r.theme = profilSecteur.palette;
      ETAT.r.infos.catalogue_layout = profilSecteur.layout;
      if ($("#rTemplateMetier") && window.Corner69Templates) {
        $("#rTemplateMetier").value = window.Corner69Templates.getSector(secteurId);
        filtrerTemplates();
      }
      if (window.Corner69Theme) window.Corner69Theme.appliquerSecteur(secteurId);
      try {
        localStorage.setItem("corner69.theme", JSON.stringify(profilSecteur.palette));
        localStorage.setItem("corner69.catalogue.layout", JSON.stringify(profilSecteur.layout));
      } catch (err) {}
      $$("#rSectorGrid [data-store-sector]").forEach(function (b) {
        var active = b.getAttribute("data-store-sector") === secteurId;
        b.setAttribute("aria-pressed", active ? "true" : "false");
        var label = b.querySelector(".r-sector-selected"); if (label) label.textContent = active ? "✓ Sélectionné" : "Choisir ce secteur";
      });
      $$("#rThemeStrip [data-theme]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-theme") === profilSecteur.palette ? "true" : "false"); });
      $$("#rCatalogLayouts [data-catalog-layout]").forEach(function (b) {
        var active = b.getAttribute("data-catalog-layout") === profilSecteur.layout;
        b.setAttribute("aria-pressed", active ? "true" : "false");
        var label = b.querySelector(".r-catalog-selected"); if (label) label.textContent = active ? "✓ Sélectionné" : "Choisir ce style";
      });
      var sectorState = $("#rSectorEtat"); if (sectorState) sectorState.textContent = "Profil « " + profilSecteur.nom + " » appliqué : couleurs, catalogue et identité visuelle adaptés. Vous pouvez encore personnaliser les réglages.";
      var themeState = $("#rThemeEtat"); if (themeState) themeState.textContent = "Palette « " + window.Corner69Theme.palettes[profilSecteur.palette].nom + " » appliquée.";
      var catState = $("#rCatalogEtat"); if (catState) catState.textContent = "Présentation « " + profilSecteur.layout + " » appliquée automatiquement pour ce secteur.";
      marquerModifie();
      dire("Profil de boutique appliqué", "ok");
      return;
    }
    var palette = e.target.closest("#rThemeStrip [data-theme]");
    if (palette) {
      var nomPalette = palette.getAttribute("data-theme");
      ETAT.r.theme = nomPalette;
      if (window.Corner69Theme) window.Corner69Theme.appliquer(nomPalette);
      $$("#rThemeStrip [data-theme]").forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-theme") === nomPalette ? "true" : "false");
      });
      try { localStorage.setItem("corner69.theme", JSON.stringify(nomPalette)); } catch (err) {}
      var themeEtat = $("#rThemeEtat");
      if (themeEtat && window.Corner69Theme) themeEtat.textContent = "Palette « " + window.Corner69Theme.palettes[nomPalette].nom + " » appliquée. Pensez à enregistrer.";
      marquerModifie();
      return;
    }
    var catalogue = e.target.closest("[data-catalog-layout]:not(html)");
    if (catalogue) {
      var choixCatalogue = catalogue.getAttribute("data-catalog-layout");
      try { localStorage.setItem("corner69.catalogue.layout", JSON.stringify(choixCatalogue)); } catch (err) {}
      document.documentElement.setAttribute("data-catalog-layout", choixCatalogue);
      $$("[data-catalog-layout]:not(html)").forEach(function (b) {
        var actif = b.getAttribute("data-catalog-layout") === choixCatalogue;
        b.setAttribute("aria-pressed", actif ? "true" : "false");
        var etiquette = b.querySelector(".r-catalog-selected");
        if (etiquette) etiquette.textContent = actif ? "✓ Sélectionné" : "Choisir ce style";
      });
      var etatCatalogue = $("#rCatalogEtat");
      if (etatCatalogue) etatCatalogue.textContent = "Aperçu appliqué immédiatement. Enregistrez les réglages pour synchroniser ce choix. Les données du catalogue n’ont pas été modifiées.";
      marquerModifie();
      dire("Style du catalogue appliqué", "ok");
      return;
    }

    var disposition = e.target.closest("[data-dashboard-layout]:not(html)");
    if (disposition) {
      var choix = disposition.getAttribute("data-dashboard-layout");
      try { localStorage.setItem("corner69.dashboard.layout", JSON.stringify(choix)); } catch (err) {}
      ETAT.r = ETAT.r || {}; ETAT.r.infos = ETAT.r.infos || {}; ETAT.r.infos.dashboard_layout = choix;
      document.documentElement.setAttribute("data-dashboard-layout", choix);
      $$("[data-dashboard-layout]:not(html)").forEach(function (b) {
        var actif = b.getAttribute("data-dashboard-layout") === choix;
        b.setAttribute("aria-pressed", actif ? "true" : "false");
        var etiquette = b.querySelector(".r-disposition__choix");
        if (etiquette) etiquette.textContent = actif ? "✓ Sélectionné" : "Choisir ce style";
      });
      var etat = $("#rDispositionEtat");
      if (etat) etat.textContent = "Style appliqué immédiatement et mémorisé sur cet appareil.";
      marquerModifie();
      dire("Présentation du tableau de bord mise à jour", "ok");
      return;
    }

  });

  /* Navigation, recherche et suivi des modifications du formulaire. */
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "rSearchSettings") {
      var q = e.target.value.trim().toLowerCase(), visibles = 0;
      $$(".r-accordion", $("#gCorpsReglages")).forEach(function (section) {
        var match = !q || section.textContent.toLowerCase().indexOf(q) >= 0;
        section.hidden = !match;
        if (match) { visibles++; if (q) section.open = true; }
      });
      var count = $("#rFilterCount");
      if (count) count.textContent = visibles + " rubrique" + (visibles > 1 ? "s" : "");
      return;
    }
    if (e.target && e.target.closest("#gCorpsReglages") && !e.target.closest(".r-dashboard")) marquerModifie();
    if(e.target && /^a(Titre|Commentaire|Bouton|Style|Taille|Cadre|Fond|Bordure|Accent|Icone)$/.test(e.target.id))apercuAccueil();
  });
  document.addEventListener("change", function (e) {
    if (e.target && e.target.closest("#gCorpsReglages") && !e.target.closest(".r-dashboard")) marquerModifie();
  });
  document.addEventListener("click", function (e) {
    var filtre = e.target.closest("[data-r-filter]");
    if (!filtre) return;
    var id = filtre.getAttribute("data-r-filter"), visibles = 0;
    $$(".r-settings-nav [data-r-filter]").forEach(function (b) { b.classList.toggle("is-active", b === filtre); });
    $$(".r-accordion", $("#gCorpsReglages")).forEach(function (section) {
      var match = id === "all" || section.getAttribute("data-r-group") === id;
      section.hidden = !match;
      if (match) visibles++;
    });
    var recherche = $("#rSearchSettings");
    if (recherche) recherche.value = "";
    var count = $("#rFilterCount");
    if (count) count.textContent = visibles + " rubrique" + (visibles > 1 ? "s" : "");
  });

  /* Le thème se choisit dans une liste déroulante : un clic, un
     aperçu immédiat, et on enregistre pour appliquer à tous. */
  document.addEventListener("input", function(e){if(e.target && /^a(Titre|Commentaire|Bouton|Style|Taille|Cadre|Fond|Bordure|Accent|Icone)$/.test(e.target.id))apercuAccueil();});
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && $("#rTemplateModal") && !$("#rTemplateModal").hidden) fermerApercuTemplate();
  });

  document.addEventListener("change", function (e) {
    if (e.target && /^a(Style|Taille|Cadre|Fond|Bordure|Accent|Icone)$/.test(e.target.id)) apercuAccueil();
  });

  function demarrer() {
    var baseInfos = (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.infos) || {};
    var secteur = baseInfos.secteur || "cafe";
    var theme = (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.theme) || "cacao";
    try { var demoReg = JSON.parse(localStorage.getItem("corner69.reglages.demo")) || {}; if (demoReg.theme) theme = demoReg.theme; if (demoReg.infos && demoReg.infos.secteur) secteur = demoReg.infos.secteur; } catch (e) {}
    if (window.Corner69Theme) window.Corner69Theme.appliquer(theme);
    document.documentElement.setAttribute("data-sector", secteur);
    var disposition = lire("corner69.dashboard.layout", "classic");
    document.documentElement.setAttribute("data-dashboard-layout", disposition);
    var catalogue = lire("corner69.catalogue.layout", (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.infos && window.CORNER69.identite.infos.catalogue_layout) || "grid");
    document.documentElement.setAttribute("data-catalog-layout", catalogue);
    if (mdp()) charger(); else rendreConnexion();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
