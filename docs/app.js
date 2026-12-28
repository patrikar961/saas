/* =========================================================
   SHOPTAVITRINE — MINI APP
   Une seule page, cinq vues : Boutique, Panier, Suivi, Avis,
   Infos. Le même code tourne dans deux contextes :
     - Telegram (window.Telegram.WebApp présent) : on récupère
       le prénom et l'identifiant, on colore l'en-tête, on
       remonte le bouton principal ;
     - navigateur simple : la page est une démo complète, et
       tout ce qui est écrit reste dans localStorage.
   Si URL_BASE et CLE_PUBLIQUE sont remplis, tout ce qui est
   lecture/écriture passe par Supabase.
   ========================================================= */
(function () {
  "use strict";

  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var API = window.Corner69API || { enLigne: false };
  var CFG = window.CORNER69 || {};
  var CLE = (CFG.stockage) || {};
  /* V193 : variante du bouton d'ajout du catalogue — choix du commerçant, sinon celui de l'administrateur. */
  var BOUTONS_AJOUT = ["rond", "carre", "contour", "pilule", "panier", "plein", "texte"];
  function appliquerBoutonAjout(infos) {
    var choix = infos && typeof infos.bouton_ajout === "string" ? infos.bouton_ajout : "";
    if (!choix && API.central && window.CORNER69_TENANT && typeof window.CORNER69_TENANT.bouton_ajout === "string") choix = window.CORNER69_TENANT.bouton_ajout;
    if (BOUTONS_AJOUT.indexOf(choix) >= 0) document.documentElement.setAttribute("data-bouton-ajout", choix);
    else document.documentElement.removeAttribute("data-bouton-ajout");
  }
  /* V189 : modèle attribué à la boutique par ShopTavitrine (vide en démo locale ou si l'identifiant est inconnu). */
  function modeleAttribue() {
    var t = API.central && window.CORNER69_TENANT && window.CORNER69_TENANT.template_id;
    return typeof t === "string" && /^c69-\d{2,3}$/.test(t) ? t : "";
  }

  /* V246 : le modèle Streetwear (c69-51) — détecté aussi avant que le modèle ne soit posé sur la page. */
  function estStreetwear() {
    var r = (typeof ETAT !== "undefined" && ETAT.reglages) || {};
    var t = (r.infos && r.infos.template_id) || document.documentElement.getAttribute("data-template-id") || modeleAttribue();
    return t === "c69-51";
  }
  /* V309 : modèles « Drop » (c69-111 à c69-130) — comme Streetwear, les produits datés dans le futur sont annoncés
     (sorties à venir) et pas encore vendus. Détecté aussi avant que le modèle ne soit posé sur la page. */
  function estDrop() {
    var r = (typeof ETAT !== "undefined" && ETAT.reglages) || {};
    var t = (r.infos && r.infos.template_id) || document.documentElement.getAttribute("data-template-id") || modeleAttribue();
    return /^c69-(11[1-9]|12[0-9]|130)$/.test(String(t || ""));
  }
  /* V249 : palettes « Épuré clair / sombre » — même sobriété (pas d'émoji dans les filtres). */
  function estEpure() {
    var t = (ETAT.reglages && ETAT.reglages.theme) || document.documentElement.getAttribute("data-theme") || "";
    return /^epure-/.test(String(t));
  }
  function sansEmoji(txt) {
    return String(txt || "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
  }
  function marqueHTML(nom) {
    var n = estStreetwear() ? sansEmoji(nom).replace(/\s+(\d+)$/, "$1") : String(nom || "");
    return esc(n).replace(/(\d+)$/, "<b>$1</b>");
  }

  var ETAT = {
    produits: [],
    reglages: null,
    panier: [],
    avis: [],
    mesRefs: [],
    profil: { nom: "", telephone: "", adresse: "", codePostal: "", ville: "" },
    vue: "boutique",
    filtre: "",
    taille: "",
    recherche: "",
    tri: "populaire",
    ficheId: null,
    option: null,
    photoIndex: 0,
    quantite: 1,
    mode: "",
    paiement: "especes",
    codeParrain: "",
    contactClient: "",
    numWhatsApp: "",
    idTelegram: "",
    /* Parcours par métier : réponses aux questions activées par la boutique. */
    metier: { offrir: false, destinataire: "", tel: "", message: "", date: "", allergies: "", perso: "" },
    whatsappOuvert: false,
    monCode: null,
    monCodeEnCours: false,
    remise: 0,
    remiseInfo: null,
    suivi: null,
    avisEnCours: 0
  };

  /* =======================================================
     OUTILS
     ======================================================= */
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function euros(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    return v.toFixed(2).replace(".", ",") + " €";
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
  function sansAccents(s) {
    return String(s).toLowerCase().normalize ? String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : String(s).toLowerCase();
  }
  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function dateCourte(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
    } catch (e) { return ""; }
  }
  function heure(iso) {
    if (!iso) return "";
    try { return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return ""; }
  }
  function uid(prefixe) {
    if (!API || typeof API.jeton !== "function") {
      throw new Error("Le générateur sécurisé des références est indisponible. Rechargez la boutique puis réessayez.");
    }
    var s = API.jeton(8);
    return (prefixe || "STV") + "-" + s.toUpperCase().slice(0, 16);
  }

  /* =======================================================
     MESSAGES
     ======================================================= */
  function dire(txt, genre) {
    var zone = $("#messages");
    var m = document.createElement("div");
    m.className = "msg" + (genre ? " msg--" + genre : "");
    m.textContent = txt;
    zone.appendChild(m);
    /* Assez court pour ne pas gêner des appuis répétés, assez
       long pour être lu : une seconde et demie. */
    setTimeout(function () {
      m.style.transition = "opacity .25s ease";
      m.style.opacity = "0";
      setTimeout(function () { m.remove(); }, 260);
    }, 1500);
  }

  /* =======================================================
     CATALOGUE
     ======================================================= */
  function normaliser(p, i) {
    /* V276 : la variante « std » créée pour un produit sans variantes hérite du stock du produit. Sinon elle était
       « disponible » par défaut, et la règle « une variante disponible suffit » (V27x) rendait commandable
       un produit épuisé. */
    var epuise = p.stock === "rupture" || !!(p.stock && typeof p.stock === "object" && p.stock.etat === "rupture");
    var options = p.options && p.options.length ? p.options : [{ id: "std", nom: p.format || "", prix: Number(p.prix) || 0, stock: epuise ? "rupture" : "disponible" }];
    return {
      id: p.id,
      nom: p.nom || p.title || "Produit",
      rayon: p.rayon || p.category || "divers",
      emoji: p.emoji || "🛒",
      format: p.format || (options[0] && options[0].nom) || "",
      options_label: p.options_label || "Variante",
      prix: Number(p.prix) || 0,
      promo: (p.promo === null || p.promo === undefined) ? null : Number(p.promo),
      stock: p.stock || "disponible",
      badge: p.badge || "",
      /* V247 : marque (filtre et bandeau) et date d'arrivage (produit à venir) du modèle Streetwear. */
      marque: String(p.marque || "").trim().slice(0, 40),
      arrivage: /^\d{4}-\d{2}-\d{2}$/.test(String(p.arrivage || p.arrivage_date || "")) ? String(p.arrivage || p.arrivage_date) : "",
      description: p.description || "",
      note: Number(p.note || p.rating || 0),
      nbAvis: Number(p.nbAvis || p.reviews || 0),
      options: options.map(function (o) {
        return { id: o.id || "std", nom: o.nom || "", prix: Number(o.prix) || 0, stock: o.stock || "disponible" };
      }),
      medias: (p.medias || []).filter(function (m) { return typeof m === "string"; }),
      /* V239 : variante illustrée par chaque photo (même ordre que « medias »). */
      mediasOption: Array.isArray(p.mediasOption) ? p.mediasOption.map(function (o) { return typeof o === "string" ? o : ""; }) : [],
      video: p.video || "",
      /* V171 : prestation sur rendez-vous */
      rdv: p.rdv && p.rdv.actif === true ? { actif: true, duree: Math.min(480, Math.max(5, Number(p.rdv.duree) || 30)) } : null,
      position: (p.position === undefined ? i : p.position)
    };
  }

  function rayonDe(id) {
    var cats = (window.CORNER69_CATEGORIES || []);
    for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i];
    return { id: id, nom: id, emoji: "🛒" };
  }

  function charger() {
    /* Le catalogue peut avoir été modifié depuis la gestion : les
       produits ajoutés, épuisés ou supprimés vivent dans le navigateur.
       On les lit en priorité, sinon on part du catalogue d'origine. */
    var perso = null;
    try { perso = JSON.parse(localStorage.getItem("corner69.produits.perso")); } catch (e) {}
    var source = Array.isArray(perso) ? perso : (window.CORNER69_PRODUITS || []);
    /* V118 — boutique centrale : le catalogue et les réglages viennent uniquement du
       serveur de cette boutique. Jamais de produit, d'identité ni de réglage de démo. */
    if (API.central) { perso = null; source = []; }
    var depart = source.map(normaliser);
    ETAT.produits = depart;
    ETAT.produitsTous = depart.slice();
    ETAT.reglages = API.central ? {} : (CFG.identite || window.CORNER69_REGLAGES || null);

    /* Les réglages enregistrés depuis la page Réglages vivent dans le
       navigateur. Sans cette relecture, la boutique ignorait le
       parrainage, les canaux de contact, les modes de service et le
       wallet crypto : d'où un bloc parrainage masqué et aucun envoi. */
    try {
      var reg = API.central ? null : JSON.parse(localStorage.getItem("corner69.reglages.demo"));
      if (reg) {
        ETAT.reglages = Object.assign({}, ETAT.reglages || {}, reg);
        if (reg.modes) { ETAT.reglages.modes = reg.modes; ETAT.reglages.modes_publics = reg.modes; }
        if (reg.contact) ETAT.reglages.contact = reg.contact;
      }
    } catch (e) {}

    /* Le profil sectoriel définit l'identité visuelle de chaque boutique. */
    var secteurBoutique = (ETAT.reglages && ETAT.reglages.infos && ETAT.reglages.infos.secteur) || "cafe";
    document.documentElement.setAttribute("data-sector", secteurBoutique);
    /* V189 : sans modèle choisi par le commerçant (« Automatique »), le modèle attribué par ShopTavitrine. */
    var templateInitial = (ETAT.reglages && ETAT.reglages.infos && ETAT.reglages.infos.template_id) || modeleAttribue();
    if (window.Corner69Templates) window.Corner69Templates.apply(secteurBoutique, templateInitial);
    appliquerBoutonAjout(ETAT.reglages && ETAT.reglages.infos);
    /* V236 : boutique centrale = jamais de palette provisoire. Les couleurs réelles sont déjà posées
       (mémoire de la visite précédente ou thème publié par le résolveur, voir amorce.js) ; les réglages
       du serveur les confirment plus bas. Palette de secteur seulement hors central (démo locale). */
    var th = (API.central ? null : lire("corner69.theme", null)) || (ETAT.reglages && ETAT.reglages.theme) || (API.central ? null : ((window.Corner69Theme && window.Corner69Theme.secteurs[secteurBoutique]) || {}).palette);
    if (th && window.Corner69Theme) window.Corner69Theme.appliquer(th);
    /* V252 : logo en fond / couleurs tirées du logo (options du commerçant). */
    if (window.STVLogoTheme) { try { window.STVLogoTheme.definir(ETAT.reglages && ETAT.reglages.infos, ETAT.reglages); } catch (e) {} }
    var layoutCatalogue = (API.central ? (ETAT.reglages && ETAT.reglages.infos && ETAT.reglages.infos.catalogue_layout) || null : null) || lire("corner69.catalogue.layout", (ETAT.reglages && ETAT.reglages.infos && ETAT.reglages.infos.catalogue_layout) || ((window.Corner69Theme && window.Corner69Theme.secteurs[secteurBoutique]) || {}).layout || "grid");
    document.documentElement.setAttribute("data-catalog-layout", layoutCatalogue);
    if (window.Corner69StoreConfig && !API.central) window.Corner69StoreConfig.apply(ETAT.reglages || {});
    ETAT.panier = lire(CLE.panier, []) || [];
    ETAT.mesRefs = lire(CLE.mesRefs, []) || [];
    ETAT.profil = lire(CLE.profil, { nom: "", telephone: "", adresse: "", codePostal: "", ville: "" }) || {};
    /* V221 : le client retrouve son dernier mode de réception (retrait, livraison, envoi). */
    if (ETAT.profil.mode) ETAT.mode = ETAT.profil.mode;

    if (!API.enLigne) {
      ETAT.avis = lire("corner69.avis.demo", []) || [];
      return Promise.resolve();
    }
    return Promise.all([
      /* V176 : boutique fermée (essai terminé, abonnement arrêté) → message clair au lieu d'un catalogue vide. */
      API.catalogue().catch(function (e) { if (e && e.raison === "store_closed") ETAT.boutiqueFermee = true; return null; }),
      API.reglages().catch(function () { return null; }),
      API.avis().catch(function () { return null; })
    ]).then(function (r) {
      if (ETAT.boutiqueFermee) afficherBoutiqueFermee();
      /* Central : un catalogue vide est une réponse valide, pas un échec à masquer par la démo. */
      if (r[0] && (r[0].length || API.central)) { ETAT.produits = r[0].map(normaliser); ETAT.produitsTous = ETAT.produits.slice(); }
      /* V283 : panier mémorisé nettoyé dès que le catalogue est connu. */
      if (ETAT.produits && ETAT.produits.length) { var anciens = nettoyerPanier(); if (anciens.length) setTimeout(function () { dire(anciens.length > 1 ? "Des articles de votre panier ne sont plus disponibles : ils ont été retirés." : (anciens[0] === "un article" ? "Un article de votre panier n’est plus disponible : il a été retiré." : "« " + anciens[0] + " » n’est plus disponible : il a été retiré de votre panier."), ""); }, 1200); }
      if (r[1]) ETAT.reglages = Object.assign({}, ETAT.reglages, r[1]);
      /* V287 : aperçu d'un modèle sur une boutique d'exemple (voir tenant-loader.js). */
      if (window.STV_APERCU_MODELE && ETAT.reglages) {
        ETAT.reglages.infos = Object.assign({}, ETAT.reglages.infos || {}, { template_id: window.STV_APERCU_MODELE });
      }
      /* V257 : actualiser les liens du pied de page dès que les options admin arrivent du serveur. */
      majLiensLegaux();
      if (ETAT.vue === "legal") rendreLegal();
      /* V238 : les réglages du bouton sont distants en boutique centrale.
         Les appliquer après le retour API (et non seulement avant le chargement),
         sinon le CSS conserve le modèle par défaut et ignore le choix marchand. */
      appliquerBoutonAjout(ETAT.reglages && ETAT.reglages.infos);
      if (r[2]) ETAT.avis = r[2];
      if (r[1] && r[1].infos) {
        var secteurEnLigne = r[1].infos.secteur || "cafe";
        document.documentElement.setAttribute("data-sector", secteurEnLigne);
        if (window.Corner69Theme && r[1].theme) window.Corner69Theme.appliquer(r[1].theme);
        if (window.STVLogoTheme) { try { window.STVLogoTheme.definir(r[1].infos, r[1]); } catch (e) {} }
        if (r[1].infos.catalogue_layout) document.documentElement.setAttribute("data-catalog-layout", r[1].infos.catalogue_layout);
      }
      if (r[1] && r[1].infos && r[1].infos.catalogue_layout) {
        document.documentElement.setAttribute("data-catalog-layout", r[1].infos.catalogue_layout);
        ecrire("corner69.catalogue.layout", r[1].infos.catalogue_layout);
      }
      /* Les personnalisations des modèles sont centralisées dans infos :
         la vitrine les recharge avant d'appliquer le thème et le template. */
      var designsDistant = r[1] && r[1].infos && r[1].infos.template_designs;
      if (designsDistant && typeof designsDistant === "object" && !Array.isArray(designsDistant)) {
        Object.keys(designsDistant).forEach(function (id) {
          if (!id || !designsDistant[id] || typeof designsDistant[id] !== "object") return;
          try { localStorage.setItem("corner69.template.design.v1." + id, JSON.stringify(designsDistant[id])); } catch (e) {}
        });
      }
      /* V120 : en central le serveur fait foi. Un design supprimé par le commerçant ne doit pas
         survivre dans le cache du visiteur. */
      if (API.central) {
        var tid = r[1] && r[1].infos && r[1].infos.template_id;
        if (tid && !(designsDistant && designsDistant[tid])) { try { localStorage.removeItem("corner69.template.design.v1." + tid); } catch (e) {} }
      }
      if (window.Corner69StoreConfig) window.Corner69StoreConfig.apply(ETAT.reglages || {});
      /* V289 : son de la boutique réglé par le commerçant (arrivée, panier, fiche, commande). */
      if (window.STVSonBoutique) { try { window.STVSonBoutique.appliquer(((ETAT.reglages || {}).infos || {}).son); } catch (eSon) {} }
      /* V285 : palette choisie par le commerçant pour les modèles Streetwear et Néon (avant la mémoire des couleurs). */
      if (window.STVPalettesModeles) {
        try {
          var infosPal = (ETAT.reglages && ETAT.reglages.infos) || {};
          window.STVPalettesModeles.appliquer(infosPal.template_id || document.documentElement.getAttribute("data-template-id") || modeleAttribue(), infosPal.palette_modele);
        } catch (ePal) {}
      }
      /* V236 : les couleurs réellement affichées sont gardées pour la prochaine visite (voir amorce.js). */
      /* V287 : un aperçu de modèle n'est pas retenu pour la visite suivante de la boutique d'exemple. */
      if (API.central && window.STVAmorce && !window.STV_APERCU_MODELE) { try { window.STVAmorce.memoriser(); } catch (e) {} }
    }).catch(function () {
      /* Réglages injoignables : sans thème connu, la palette du secteur reste le repli normal d'une boutique. */
      if (API.central && window.Corner69StoreConfig && !document.documentElement.getAttribute("data-theme")) {
        try { window.Corner69StoreConfig.apply(ETAT.reglages || {}); } catch (e) {}
      }
      if (window.STVAmorce) window.STVAmorce.liberer();
    });
  }



  /* =======================================================
     PRIX ET FRAIS
     ======================================================= */
  function prixDe(p) { return p.promo !== null ? p.promo : p.prix; }
  function enRupture(p, optionId) {
    if (!p) return true;
    if (optionId) {
      var opt = optionDe(p, optionId);
      /* Le statut de variante fait foi lorsqu'il est fourni par l'API :
         il tient déjà compte du stock dédié ou du stock global de repli. */
      if (opt && (opt.stock === "rupture" || opt.stock === "disponible")) return opt.stock === "rupture";
    }
    /* Avec des variantes suivies individuellement, une seule variante
       disponible suffit à garder la fiche dans le catalogue. */
    if (!optionId && p.options && p.options.length && p.options.some(function (o) { return o.stock === "disponible"; })) return false;
    if (!optionId && p.options && p.options.length && p.options.every(function (o) { return o.stock === "rupture"; })) return true;
    return p.stock === "rupture" || (p.stock && typeof p.stock === "object" && p.stock.etat === "rupture");
  }
  function articleDe(id) {
    for (var i = 0; i < ETAT.produits.length; i++) if (ETAT.produits[i].id === id) return ETAT.produits[i];
    return null;
  }
  /* V283 : un article retiré du catalogue (ou une variante supprimée) restait dans le panier mémorisé du client.
     La commande plantait alors sans rien afficher (« le bouton ne répond pas »). Ces lignes sont retirées,
     et le client est prévenu. Rien n'est retiré tant que le catalogue n'est pas chargé. */
  function nettoyerPanier() {
    if (!ETAT.produits || !ETAT.produits.length || !ETAT.panier || !ETAT.panier.length) return [];
    var retires = [];
    ETAT.panier = ETAT.panier.filter(function (l) {
      var p = l && articleDe(l.id);
      if (p && !l.option && p.options && p.options[0]) l.option = p.options[0].id;
      /* La base refuse une variante inconnue : on exige la variante exacte (optionDe retomberait sur la première). */
      var varianteOk = !!p && (!p.options || !p.options.length || p.options.some(function (o) { return o.id === l.option; }));
      var ok = !!p && varianteOk && Number(l.qte) > 0;
      if (!ok) retires.push(p ? p.nom : "un article");
      return ok;
    });
    if (retires.length) { ecrire(CLE.panier, ETAT.panier); majPastille(); }
    return retires;
  }
  function totalPanier() {
    return ETAT.panier.reduce(function (t, l) {
      var p = articleDe(l.id);
      if (!p) return t;
      var o = optionDe(p, l.option);
      return t + (o ? o.prix : prixDe(p)) * l.qte;
    }, 0);
  }
  function optionDe(p, id) {
    if (!p) return null;
    for (var i = 0; i < p.options.length; i++) if (p.options[i].id === id) return p.options[i];
    return p.options[0] || null;
  }
  function nbArticles() {
    return ETAT.panier.reduce(function (t, l) { return t + l.qte; }, 0);
  }
  /* Livraison ou envoi : c'est ce qui decide quels moyens de
     paiement sont proposés. Les espèces ne valent que pour une
     remise en main propre, le reste pour un colis. */
  /* Les modes ouverts par le commerçant. Un mode éteint
     n'apparaît pas : on ne propose pas ce qu'on ne peut pas
     honorer. */
  function modesOuverts() {
    if (!window.Corner69Paiement) return ["livraison"];
    var r = ETAT.reglages || {};
    var m = r.modes_publics || r.modes || {};
    var l = window.Corner69Paiement.modesOuverts({ modes: m });
    return l.length ? l : ["livraison"];
  }

  function modeReception() {
    var l = modesOuverts();
    if (l.indexOf(ETAT.mode) !== -1) return ETAT.mode;
    ETAT.mode = l[0];
    return ETAT.mode;
  }

  function modeInfos() {
    return (window.Corner69Paiement && window.Corner69Paiement.modeDe(modeReception())) ||
      { adresse: true, frais: true, label: "Livraison" };
  }

  function lieuMeetup() {
    var m = (ETAT.reglages && (ETAT.reglages.modes_publics || ETAT.reglages.modes)) || {};
    return m.lieu_meetup || "";
  }

  function moyensPaiement() {
    if (!window.Corner69Paiement) return ["especes"];
    var l = window.Corner69Paiement.pourMode(modeReception());
    return l.length ? l : ["especes"];
  }

  function livraison() {
    var r = (ETAT.reglages && ETAT.reglages.livraison) || {};
    return {
      frais: Number(r.frais === undefined ? 3.5 : r.frais),
      seuil: Number(r.gratuiteAPartirDe === undefined ? 45 : r.gratuiteAPartirDe),
      minimum: Number(r.minimum === undefined ? 15 : r.minimum),
      zone: r.zone || ""
    };
  }
  function frais(sous) {
    var l = livraison();
    return (l.seuil > 0 && sous >= l.seuil) ? 0 : l.frais;
  }

  /* =======================================================
     PANIER
     ======================================================= */
  function enregistrerPanier() {
    /* Toute modification du panier invalide l'aperçu de remise :
       le code sera revérifié avec le nouveau sous-total au checkout. */
    ETAT.remise = 0;
    ETAT.remiseInfo = null;
    ETAT.codeParrain = "";
    ecrire(CLE.panier, ETAT.panier);
    majPastille();
  }
  function ajouter(id, optionId, qte) {
    var p = articleDe(id);
    if (!p || enRupture(p, optionId || (p.options[0] && p.options[0].id))) return;
    var opt = optionId || (p.options[0] && p.options[0].id);
    var l = null;
    /* Même produit ET même variante : sinon deux variantes se fusionnaient. */
    for (var i = 0; i < ETAT.panier.length; i++) {
      if (ETAT.panier[i].id === id && ETAT.panier[i].option === opt) { l = ETAT.panier[i]; break; }
    }
    if (l) l.qte = Math.min(99, l.qte + (qte || 1));
    else ETAT.panier.push({ id: id, option: opt, qte: qte || 1 });
    enregistrerPanier();
    dire(p.nom + " ajouté au panier", "ok");
    if (window.STVSonBoutique) window.STVSonBoutique.declencher("panier");
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
  }
  function majPastille() {
    var n = nbArticles();
    var b = $("#pastillePanier");
    if (b) { b.textContent = n; b.hidden = n === 0; }
    var o = $("#pastilleOnglet");
    if (o) { o.textContent = n; o.hidden = n === 0; }
    majBarrePanier();
  }

  /* =======================================================
     RENDU — BOUTIQUE
     ======================================================= */
  function listeFiltree() {
    var q = sansAccents(ETAT.recherche);
    var l = ETAT.produits.filter(function (p) {
      if (ETAT.filtre && p.rayon !== ETAT.filtre) return false;
      /* V245.2 : filtre Taille du modèle c69-51, fondé sur les options réellement publiées et non épuisées. */
      if (ETAT.marque && p.marque !== ETAT.marque) return false;
      if (ETAT.taille && !(p.options || []).some(function (o) { return o.nom === ETAT.taille && o.stock !== "rupture"; })) return false;
      if (!q) return true;
      return sansAccents(p.nom + " " + p.description + " " + rayonDe(p.rayon).nom).indexOf(q) !== -1;
    });
    if (ETAT.tri === "prix-asc") l.sort(function (a, b) { return prixDe(a) - prixDe(b); });
    else if (ETAT.tri === "prix-desc") l.sort(function (a, b) { return prixDe(b) - prixDe(a); });
    else if (ETAT.tri === "note") l.sort(function (a, b) { return b.note - a.note; });
    return l;
  }

  function carteHTML(p) {
    var cat = rayonDe(p.rayon);
    var rupture = enRupture(p);
    var arch = document.documentElement.getAttribute("data-storefront-card") || "editorial";
    /* V297 : le produit se voit toujours en entier (jamais recadré) ; les bords vides sont remplis par la même photo,
       floutée, au lieu de bandes unies. */
    var urlFond = p.medias && p.medias[0] && /^(https?:|data:image\/|blob:|\/|[a-z0-9._-]+\/)/i.test(String(p.medias[0]))
      ? String(p.medias[0]).replace(/["\\()\s]/g, function (c) { return encodeURIComponent(c); }) : "";
    var visuel = p.medias && p.medias[0]
      ? (urlFond ? '<span class="carte__flou" style="background-image:url(&quot;' + esc(urlFond) + '&quot;)" aria-hidden="true"></span>' : '') +
        '<img class="carte__photo" src="' + esc(p.medias[0]) + '" alt="' + esc(p.nom) + '" loading="lazy">'
      : '<span class="carte__placeholder">' + esc(p.emoji || "✦") + '</span>';
    var etat = rupture
      ? '<span class="carte__etat carte__etat--rupture">Épuisé</span>'
      : (p.badge ? '<span class="carte__etat carte__etat--badge">' + esc(p.badge) + '</span>' : "");
    var infosPrix = (ETAT.reglages && ETAT.reglages.infos) || {};
    var prefixePrix = infosPrix.prix_prefixe_actif === true
      ? (infosPrix.prix_prefixe_libelle === "des" ? "Dès " : "À partir de ")
      : "";
    var prixCarte = prixDe(p);
    /* « À partir de » : le prix affiché est celui de la variante la moins chère. */
    if (prefixePrix && p.options && p.options.length > 1) {
      prixCarte = p.options.reduce(function (m, o) { return o.prix < m ? o.prix : m; }, p.options[0].prix);
    }
    /* V284 : le préfixe a sa propre balise (même texte) pour que les modèles puissent le mettre en petit au-dessus du prix. */
    var prix = '<span class="prix">' + (prefixePrix ? '<span class="prix__prefixe">' + prefixePrix + '</span>' : '') + euros(prixCarte) + '</span>';
    var libVariantes = infosPrix.bouton_variantes === "voir" ? "Voir produit" : (infosPrix.bouton_variantes === "fiche" ? "Fiche produit" : "Choisir");
    var note = p.note ? '<span class="note"><i>★</i> ' + String(p.note).replace(".", ",") + '</span>' : "";
    var format = p.options[0] ? p.options[0].nom : (p.format || "");
    /* Un produit épuisé n'a pas de bouton « + » : il ne ferait rien, en silence. */
    var plus = rupture ? '' : p.rdv
      ? '<span class="mini-plus" data-reserver="' + esc(p.id) + '" role="button" aria-label="Réserver">📅</span>'
      : (p.options.length > 1
        ? '<span class="mini-plus mini-plus--choisir" data-choisir="' + esc(p.id) + '" role="button" aria-label="' + esc(libVariantes) + '">' + esc(libVariantes) + '</span>'
        : '<span class="mini-plus" data-ajout="' + esc(p.id) + '" role="button" aria-label="Ajouter">+</span>');
    var sw = estStreetwear();
    var apercu = (sw && !rupture) ? '<span class="carte__apercu">Aperçu rapide</span>' : "";
    var nbOpt = (p.options || []).length;
    var libTailles = /pointure/i.test(String(p.options_label || "")) ? " pointures" : " tailles";
    var infoCarte = sw ? (rupture ? "Épuisé" : (nbOpt > 1 ? nbOpt + libTailles : "")) : "";
    var common = '<span class="carte__media">' + visuel + etat + apercu + '</span>';
    var ligne = sw ? '<span class="carte__ligne"><span>' + prix + note + '</span>' + (infoCarte ? '<span class="carte__info">' + infoCarte + '</span>' : "") + '</span>' : '<span>' + prix + note + '</span>';
    var body = '<span class="carte__corps"><span class="carte__rayon">' + esc(sw && p.marque ? p.marque : cat.nom) + '</span><span class="carte__nom">' + esc(p.nom) + '</span><span class="carte__bas">' + ligne + plus + '</span></span>';
    var inner;
    if (arch === "menu" || arch === "grocery") {
      inner = '<span class="carte__media">' + visuel + etat + '</span><span class="carte__corps"><span class="carte__nom">' + esc(p.nom) + '</span><span class="carte__format">' + esc(p.description || cat.nom) + '</span><span class="carte__bas"><span>' + prix + note + '</span>' + plus + '</span></span>';
    } else if (arch === "service") {
      inner = '<span class="carte__service-icone">' + (p.medias && p.medias[0] ? visuel : esc(p.emoji || "✦")) + '</span><span class="carte__corps">' + etat + '<span class="carte__rayon">' + esc(cat.nom) + '</span><span class="carte__nom">' + esc(p.nom) + '</span><span class="carte__format">' + esc(p.description || "Prestation sur réservation") + '</span><span class="carte__bas"><span>' + prix + '</span>' + plus + '</span></span>';
    } else if (arch === "floral" || arch === "home" || arch === "artisan") {
      inner = common + '<span class="carte__corps"><span class="carte__rayon">' + esc(cat.nom) + '</span><span class="carte__nom">' + esc(p.nom) + '</span><span class="carte__format">' + esc(p.description || "Sélection de la boutique") + '</span><span class="carte__bas"><span>' + prix + note + '</span>' + plus + '</span></span>';
    } else {
      inner = common + body;
    }
    return '<button class="carte carte--' + esc(arch) + '" data-ouvrir="' + esc(p.id) + '" type="button">' + inner + '</button>';
  }

  /* =======================================================
     BANDEAU D'ACCUEIL
     La photo de tête, en grand, comme les grandes enseignes.
     Le commerçant l'active d'un interrupteur dans sa gestion,
     et choisit le produit mis en avant.
     ======================================================= */
  function bandeauReglages() {
    /* V134 : en boutique en ligne, le bandeau vient des médias de catalogue enregistrés par le commerçant
       (et non d'un réglage local du navigateur, que ses clients ne voient pas). */
    if (API.central) {
      var med = (ETAT.reglages && Array.isArray(ETAT.reglages.catalogue_medias)) ? ETAT.reglages.catalogue_medias : [];
      var imgs = med.filter(function (m) { return m && m.type === "image" && typeof m.url === "string" && m.url; }).map(function (m) { return m.url; });
      var vid = med.filter(function (m) { return m && m.type === "video" && typeof m.url === "string" && m.url; })[0];
      /* V246 : jamais de bannière automatique — seulement si le commerçant l'a demandée dans ses réglages. */
      var voulu = !!(ETAT.reglages && ETAT.reglages.infos && ETAT.reglages.infos.bandeau_actif === true);
      var inf = (ETAT.reglages && ETAT.reglages.infos) || {};
      return { actif: voulu && !!(imgs.length || vid), medias: imgs, video: vid ? vid.url : "",
        mode: /^(diaporama|video)$/.test(inf.bandeau_mode || "") ? inf.bandeau_mode : "photo", vitesse: Number(inf.bandeau_vitesse) || 5 };
    }
    try { return JSON.parse(localStorage.getItem("corner69.bandeau")) || {}; }
    catch (e) { return {}; }
  }

  /* V292 : bannière animée — calques (photos ou vidéo) + voile + textes, et commandes à côté (jamais dans le bouton). */
  function banniereAnimee(p, titre, b, calques, genre, nb) {
    var txt = '<span class="banniere__voile"></span><span class="banniere__txt"><span class="banniere__nom">' + esc(titre) + '</span>' +
      (b.texte ? '<span class="banniere__accroche">' + esc(b.texte) + '</span>' : '') + (p ? '<span class="banniere__prix">' + euros(prixDe(p)) + '</span>' : '') + '</span>';
    var corps = p ? '<button class="banniere banniere--' + genre + '" type="button" data-ouvrir="' + esc(p.id) + '">' + calques + txt + '</button>'
      : '<div class="banniere banniere--statique banniere--' + genre + '">' + calques + txt + '</div>';
    var points = genre === "diaporama" ? '<div class="banniere__points" role="group" aria-label="Choisir une photo">' + Array.apply(null, Array(nb)).map(function (_, i) {
      return '<button type="button" data-diapo="' + i + '" aria-label="Photo ' + (i + 1) + ' sur ' + nb + '"' + (i === 0 ? ' aria-current="true"' : '') + '></button>';
    }).join("") + '</div>' : '';
    return '<div class="banniere-cadre" data-banniere="' + genre + '" data-vitesse="' + Math.min(10, Math.max(3, b.vitesse || 5)) + '">' + corps + points +
      '<button type="button" class="banniere__pause" data-banniere-pause aria-label="Mettre en pause">❚❚</button></div>';
  }
  /* Démarrage : défilement / lecture automatique, sauf si l'appareil demande moins d'animations ou d'économiser les données.
     Arrêt quand la bannière n'est plus visible ou que l'onglet est quitté. Glisser du doigt change de photo. */
  var banniereEtat = { minuterie: null, pause: false, cadre: null, i: 0 };
  function moinsDAnimations() {
    try { if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true; } catch (e) {}
    return !!(navigator.connection && navigator.connection.saveData);
  }
  function diapoAller(i) {
    var c = banniereEtat.cadre; if (!c) return;
    var imgs = c.querySelectorAll(".banniere__diapo"), pts = c.querySelectorAll("[data-diapo]"); if (!imgs.length) return;
    banniereEtat.i = (i + imgs.length) % imgs.length;
    Array.prototype.forEach.call(imgs, function (im, k) { im.classList.toggle("est-active", k === banniereEtat.i); });
    Array.prototype.forEach.call(pts, function (pt, k) { if (k === banniereEtat.i) pt.setAttribute("aria-current", "true"); else pt.removeAttribute("aria-current"); });
  }
  function banniereLancer() {
    var c = banniereEtat.cadre; clearInterval(banniereEtat.minuterie); banniereEtat.minuterie = null;
    if (!c || banniereEtat.pause || document.hidden) return;
    if (c.getAttribute("data-banniere") === "video") { var v = c.querySelector("video"); if (v) { v.muted = true; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } }
    else banniereEtat.minuterie = setInterval(function () { diapoAller(banniereEtat.i + 1); }, Number(c.getAttribute("data-vitesse")) * 1000);
  }
  function banniereArreter() {
    clearInterval(banniereEtat.minuterie); banniereEtat.minuterie = null;
    var c = banniereEtat.cadre, v = c && c.querySelector("video"); if (v) v.pause();
  }
  function banniereMajPause() {
    var bt = banniereEtat.cadre && banniereEtat.cadre.querySelector("[data-banniere-pause]"); if (!bt) return;
    bt.textContent = banniereEtat.pause ? "▶" : "❚❚";
    bt.setAttribute("aria-label", banniereEtat.pause ? "Relancer l’animation" : "Mettre en pause");
  }
  function initBanniere() {
    banniereArreter();
    var c = document.querySelector("#banniere .banniere-cadre"); banniereEtat.cadre = c; banniereEtat.i = 0;
    if (!c) return;
    banniereEtat.pause = moinsDAnimations(); banniereMajPause();
    if (!c.dataset.branche) {
      c.dataset.branche = "1";
      c.addEventListener("click", function (e) {
        var pt = e.target.closest("[data-diapo]"); if (pt) { diapoAller(Number(pt.getAttribute("data-diapo"))); banniereLancer(); return; }
        if (e.target.closest("[data-banniere-pause]")) { banniereEtat.pause = !banniereEtat.pause; banniereMajPause(); if (banniereEtat.pause) banniereArreter(); else banniereLancer(); }
      });
      var x0 = null, glisse = false;
      c.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; glisse = false; }, { passive: true });
      c.addEventListener("touchend", function (e) {
        if (x0 === null || c.getAttribute("data-banniere") !== "diaporama") return;
        var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 40) { glisse = true; setTimeout(function () { glisse = false; }, 350); diapoAller(banniereEtat.i + (dx < 0 ? 1 : -1)); banniereLancer(); }
      });
      /* Un glissement ne doit pas ouvrir le produit mis en avant. */
      c.addEventListener("click", function (e) { if (glisse) { glisse = false; e.stopPropagation(); e.preventDefault(); } }, true);
      if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) banniereLancer(); else banniereArreter(); }); }, { threshold: 0.2 }).observe(c);
    }
    banniereLancer();
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) banniereArreter(); else banniereLancer(); });
  function blocBandeauBoutique() {
    /* V245.3 : le modèle Streetwear affiche déjà ses visuels dans l'accueil (sélection de produits) : pas de seconde bannière. */
    var b = bandeauReglages();
    /* V292 : en Streetwear, la bannière n'apparaît que si le commerçant a choisi le diaporama ou la vidéo. */
    if (estStreetwear() && b.mode !== "diaporama" && b.mode !== "video") return "";
    if (!b.actif) return "";
    var p = b.produit ? articleDe(b.produit) : null;
    var galerie = Array.isArray(b.medias) ? b.medias.filter(function (m) { return typeof m === "string" && m; }) : [];
    var photo = galerie[0] || b.photo || (p && p.medias && p.medias[0]) || "";
    if (!photo && !b.video) return "";
    var titre = b.titre || (p ? p.nom : "Notre sélection");
    var contenu = (photo ? '<img src="' + esc(photo) + '" alt="' + esc(titre) + '" loading="eager">' : '') +
      '<span class="banniere__voile"></span>' +
      '<span class="banniere__txt">' +
        '<span class="banniere__nom">' + esc(titre) + '</span>' +
        (b.texte ? '<span class="banniere__accroche">' + esc(b.texte) + '</span>' : '') +
        (p ? '<span class="banniere__prix">' + euros(prixDe(p)) + '</span>' : '') +
      '</span>';
    var principal = p ? '<button class="banniere" type="button" data-ouvrir="' + esc(p.id) + '">' + contenu + '</button>' : '<div class="banniere banniere--statique">' + contenu + '</div>';
    var secondaires = galerie.length > 1 ? '<div class="banniere__galerie" aria-label="Autres visuels du catalogue">' + galerie.slice(1).map(function (src, i) {
      return '<img src="' + esc(src) + '" alt="Visuel complémentaire ' + (i + 2) + '" loading="lazy">';
    }).join('') + '</div>' : '';
    var video = b.video ? '<div class="banniere__video">' + lecteurVideo(b.video) + '</div>' : '';
    /* V292 : diaporama (au moins 2 photos) ou vidéo en fond (fichier vidéo du catalogue). Sinon : comme avant. */
    var fichierVideo = b.video && !/youtu\.?be|vimeo\.com/i.test(b.video);
    if (b.mode === "video" && fichierVideo) return banniereAnimee(p, titre, b, '<video class="banniere__fond" src="' + esc(b.video) + '"' + (photo ? ' poster="' + esc(photo) + '"' : '') +
      ' muted loop playsinline preload="metadata" aria-hidden="true"></video>', "video", 0);
    if (b.mode === "diaporama" && galerie.length > 1) return banniereAnimee(p, titre, b, galerie.slice(0, 8).map(function (src, i) {
      return '<img class="banniere__diapo' + (i === 0 ? ' est-active' : '') + '" src="' + esc(src) + '" alt="' + (i === 0 ? esc(titre) : '') + '" loading="' + (i === 0 ? 'eager' : 'lazy') + '">';
    }).join(""), "diaporama", Math.min(galerie.length, 8));
    return principal + secondaires + video;
  }

  /* V279 : modèle Néon — grands boutons de contact sous la photo, bloc « Nous contacter » incliné,
     et **mots** de l'accroche surlignés. Rien n'est ajouté avec un autre modèle. */
  function estNeon() { return document.documentElement.getAttribute("data-template-style") === "neon"; }
  function blocsNeon(r) {
    ["neonContacts", "neonCta"].forEach(function (id) { var x = document.getElementById(id); if (x) x.remove(); });
    if (!estNeon()) return;
    var acc = r.accroche || "";
    if (acc && /\*\*[^*]+\*\*/.test(acc)) $("#herosTexte").innerHTML = esc(acc).replace(/\*\*([^*]+)\*\*/g, "<mark>$1</mark>");
    var C = window.Corner69Contacts;
    if (!C || !Array.isArray(r.contact)) return;
    var vus = r.contact.filter(C.visible);
    if (!vus.length) return;
    var nomDe = function (c) { return (C.parCle[c.cle] || {}).nom || c.cle; };
    var cible = function (c) { var d = C.parCle[c.cle] || {}; return d.type === "phone" || d.type === "sms" ? "" : ' target="_blank" rel="noopener"'; };
    var tuiles = vus.slice(0, 2).map(function (c, i) {
      return '<a class="neon-tuile neon-tuile--' + (i + 1) + '" data-cle="' + esc(c.cle) + '" href="' + C.lien(c.cle, c.valeur) + '"' + cible(c) + '>' + C.logo(c.cle, 26) + '<span>' + esc(nomDe(c)) + '</span></a>';
    }).join("");
    var zone = document.createElement("div"); zone.id = "neonContacts"; zone.className = "neon-contacts"; zone.innerHTML = tuiles;
    var accueil = document.getElementById("accueil"); if (accueil && accueil.parentNode) accueil.parentNode.insertBefore(zone, accueil);
    var p1 = vus[0], v = String(p1.valeur || "").replace(/^https?:\/\/(www\.)?/, "").replace(/^(t\.me|instagram\.com|wa\.me)\//, "");
    var poignee = /^(telegram|instagram|tiktok|snapchat|x)$/.test(p1.cle) ? "@" + v.replace(/^@/, "") : v;
    var cta = document.createElement("div"); cta.id = "neonCta"; cta.className = "neon-cta";
    cta.innerHTML = '<a class="neon-cta__bloc" href="' + C.lien(p1.cle, p1.valeur) + '"' + cible(p1) + '><span class="neon-cta__txt"><small>Nous contacter sur ' + esc(nomDe(p1)) + '</small><b>' + esc(poignee) + '</b></span><span class="neon-cta__fleche" aria-hidden="true">↗</span></a>' +
      (vus[1] ? '<a class="neon-cta__lien" data-cle="' + esc(vus[1].cle) + '" href="' + C.lien(vus[1].cle, vus[1].valeur) + '"' + cible(vus[1]) + '>' + C.logo(vus[1].cle, 22) + '<span>Nous contacter sur ' + esc(nomDe(vus[1])) + '</span><span aria-hidden="true">↗</span></a>' : '');
    var note = document.getElementById("herosNote"); if (note && note.parentNode) note.parentNode.insertBefore(cta, note);
  }
  /* V307 : modèles « Enseigne » — bandeau d'infos tout en haut (comme les grandes enseignes), fait des pastilles
     de l'accueil ; elles défilent une par une. Rien n'est ajouté avec un autre modèle. */
  function blocEnseigne(r) {
    var vieux = document.getElementById("enBarre"); if (vieux) vieux.remove();
    var sty = document.documentElement.getAttribute("data-template-style");
    if (sty !== "enseigne" && sty !== "enseigne-noir") return;
    /* Mêmes textes que les pastilles affichées (ceux du commerçant, sinon les textes automatiques). */
    var pas = Array.prototype.map.call(document.querySelectorAll(".heros .preuves li:not([hidden])"), function (li) {
      return { b: (li.querySelector("b") || {}).textContent || "", s: (li.querySelector("span") || {}).textContent || "" };
    }).filter(function (x) { return String(x.b).trim() || String(x.s).trim(); }).slice(0, 3);
    if (!pas.length) return;
    var item = function (x) { return '<span class="en-barre__item"><b>' + esc(String(x.b || "").trim()) + '</b>' + (String(x.s || "").trim() ? ' ' + esc(String(x.s).trim()) : '') + '</span>'; };
    var barre = document.createElement("div"); barre.id = "enBarre"; barre.className = "en-barre"; barre.setAttribute("role", "note"); barre.setAttribute("data-n", String(pas.length));
    barre.setAttribute("aria-label", pas.map(function (x) { return (String(x.b || "") + " " + String(x.s || "")).trim(); }).join(" · "));
    barre.innerHTML = '<div class="en-barre__piste" aria-hidden="true">' + pas.map(item).join("") + (pas.length > 1 ? item(pas[0]) : "") + '</div>';
    var tete = document.querySelector(".tete"); if (tete && tete.parentNode) tete.parentNode.insertBefore(barre, tete);
  }
  /* V308 : structure « Grande enseigne » (modèles Enseigne et Enseigne Noir) — accueil comme les grands sites de mode :
     grande photo avec le titre posé dessus, catégories en pastilles, carrousel de produits, tuiles photo par catégorie,
     puis le catalogue habituel et une ligne de garanties. Tout vient des réglages et du catalogue du commerçant
     (aucun texte inventé). Les clics passent par les attributs habituels (data-ouvrir, data-filtre) : le panier,
     la fiche produit et la commande ne changent pas. Rien n'est ajouté avec un autre modèle. */
  function estStructureEnseigne() {
    var s = document.documentElement.getAttribute("data-template-style");
    return s === "enseigne" || s === "enseigne-noir";
  }
  function urlCss(u) { return String(u || "").replace(/["\\()\s]/g, function (c) { return encodeURIComponent(c); }); }
  function blocsStructure(r, heroT, heroA) {
    ["stAccueil", "stConfiance"].forEach(function (id) { var x = document.getElementById(id); if (x) x.remove(); });
    if (!estStructureEnseigne()) return;
    var tous = (ETAT.produits || []).filter(function (p) { return p && !p.rdv; });
    var photoDe = function (p) { return p && p.medias && typeof p.medias[0] === "string" ? p.medias[0] : ""; };
    var avecPhoto = tous.filter(photoDe);
    /* Photo de tête : les visuels du catalogue choisis par le commerçant, sinon la photo du premier produit. */
    var b = bandeauReglages() || {};
    var galerie = Array.isArray(b.medias) ? b.medias.filter(function (m) { return typeof m === "string" && m; }) : [];
    var fichierVideo = b.video && !/youtu\.?be|vimeo\.com/i.test(b.video) && b.mode === "video";
    var photo = galerie[0] || photoDe(avecPhoto[0]);
    var fond = fichierVideo
      ? '<video class="st-hero__fond" src="' + esc(b.video) + '"' + (photo ? ' poster="' + esc(photo) + '"' : '') + ' muted loop playsinline autoplay preload="metadata" aria-hidden="true"></video>'
      : (photo ? '<img class="st-hero__fond" src="' + esc(photo) + '" alt="" loading="eager">' : '');
    var cats = (window.CORNER69_CATEGORIES || []).filter(function (c) { return c && c.id && tous.some(function (p) { return p.rayon === c.id; }); });
    var oeil = r.slogan || r.nom || nomEnregistre() || "";
    var cta2 = cats[0] ? '<button class="st-btn st-btn--contour" type="button" data-filtre="' + esc(cats[0].id) + '" data-st-voir>' + esc(cats[0].nom) + '</button>' : '';
    var hero = '<section class="st-hero' + (fond ? '' : ' st-hero--sans-photo') + '" aria-label="Accueil">' + fond + '<span class="st-hero__voile" aria-hidden="true"></span>' +
      '<div class="st-hero__txt">' + (oeil ? '<p class="st-hero__oeil">' + esc(oeil) + '</p>' : '') +
      '<h1 class="st-hero__titre">' + esc(heroT) + (heroA ? '<br><span>' + esc(heroA) + '</span>' : '') + '</h1>' +
      (r.accroche ? '<p class="st-hero__accroche">' + esc(r.accroche) + '</p>' : '') +
      '<div class="st-hero__cta"><a class="st-btn st-btn--plein" href="#catalogue">Voir la boutique</a>' + cta2 + '</div></div></section>';
    var puces = cats.length > 1 ? '<nav class="st-puces" aria-label="Catégories"><button class="st-puce" type="button" data-filtre="" data-st-voir aria-pressed="' + (ETAT.filtre ? 'false' : 'true') + '">Tout</button>' +
      cats.map(function (c) { return '<button class="st-puce" type="button" data-filtre="' + esc(c.id) + '" data-st-voir aria-pressed="' + (ETAT.filtre === c.id ? 'true' : 'false') + '">' + esc(c.nom) + '</button>'; }).join("") + '</nav>' : '';
    /* Carrousel : les produits marqués « Nouveau » par le commerçant s'il y en a au moins deux, sinon sa sélection. */
    var dispo = tous.filter(function (p) { return !enRupture(p); });
    var nouveaux = dispo.filter(function (p) { return /nouv|new/i.test(String(p.badge || "")); });
    var rail = (nouveaux.length >= 2 ? nouveaux : dispo).slice(0, 10);
    var mini = function (p) {
      var v = photoDe(p) ? '<img src="' + esc(photoDe(p)) + '" alt="" loading="lazy">' : '<span class="st-mini__vide" aria-hidden="true">' + esc(p.emoji || "✦") + '</span>';
      return '<button class="st-mini" type="button" data-ouvrir="' + esc(p.id) + '"><span class="st-mini__photo">' + v + '</span>' +
        (p.badge ? '<span class="st-mini__tag">' + esc(p.badge) + '</span>' : '') +
        '<span class="st-mini__nom">' + esc(p.nom) + '</span><span class="st-mini__cat">' + esc((p.marque || rayonDe(p.rayon).nom || "")) + '</span>' +
        '<span class="st-mini__prix">' + euros(prixDe(p)) + '</span></button>';
    };
    var blocRail = rail.length >= (nouveaux.length >= 2 ? 2 : 3) ? '<section class="st-bloc" aria-labelledby="stRailTitre"><div class="st-bloc__tete"><h2 id="stRailTitre">' + (nouveaux.length >= 2 ? "Les nouveautés" : "À la une") + '</h2>' +
      '<a class="st-lien" href="#catalogue">Tout voir</a></div><div class="st-rail">' + rail.map(mini).join("") + '</div></section>' : '';
    var tuiles = cats.map(function (c) { return { c: c, p: avecPhoto.filter(function (p) { return p.rayon === c.id; })[0] }; }).filter(function (x) { return x.p; }).slice(0, 6);
    var blocTuiles = tuiles.length >= 2 ? '<section class="st-bloc" aria-labelledby="stCatTitre"><div class="st-bloc__tete"><h2 id="stCatTitre">Acheter par catégorie</h2></div><div class="st-tuiles">' +
      tuiles.map(function (x) { return '<button class="st-tuile" type="button" data-filtre="' + esc(x.c.id) + '" data-st-voir><img src="' + esc(photoDe(x.p)) + '" alt="" loading="lazy"><span>' + esc(x.c.nom) + '</span></button>'; }).join("") + '</div></section>' : '';
    var zone = document.createElement("div"); zone.id = "stAccueil"; zone.className = "st-accueil";
    zone.innerHTML = hero + puces + blocRail + blocTuiles;
    var accueil = document.getElementById("accueil"); if (accueil && accueil.parentNode) accueil.parentNode.insertBefore(zone, accueil);
    if (fichierVideo && moinsDAnimations()) { var vd = zone.querySelector("video"); if (vd) { vd.removeAttribute("autoplay"); vd.pause && vd.pause(); } }
    /* Garanties : les mêmes textes que les pastilles affichées (ceux du commerçant, sinon les textes automatiques). */
    var pas = Array.prototype.map.call(document.querySelectorAll(".heros .preuves li:not([hidden])"), function (li) {
      return { b: String((li.querySelector("b") || {}).textContent || "").trim(), s: String((li.querySelector("span") || {}).textContent || "").trim() };
    }).filter(function (x) { return x.b || x.s; }).slice(0, 3);
    if (pas.length) {
      var ic = ['<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
        '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>', '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'];
      var conf = document.createElement("section"); conf.id = "stConfiance"; conf.className = "st-confiance"; conf.setAttribute("aria-label", "Nos engagements");
      conf.setAttribute("data-n", String(pas.length));
      conf.innerHTML = pas.map(function (x, i) { return '<div class="st-confiance__item"><svg viewBox="0 0 24 24" aria-hidden="true">' + ic[i] + '</svg><b>' + esc(x.b) + '</b>' + (x.s ? '<span>' + esc(x.s) + '</span>' : '') + '</div>'; }).join("");
      var cat = document.getElementById("catalogue"); if (cat && cat.parentNode) cat.parentNode.insertBefore(conf, cat.nextSibling);
    }
  }
  /* V309 : structure « Drop » — bandeau qui défile, grande photo de la prochaine sortie avec compte à rebours en direct
     et « Me prévenir » (message prêt à envoyer à la boutique, comme en Streetwear), puis les sorties à venir.
     Une sortie = un produit dont le commerçant a mis la date d'arrivage dans le futur (il n'est pas vendu avant).
     Sans sortie prévue : grande photo titrée avec le titre du commerçant, sans compte à rebours. */
  var JOURS_COURTS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  var dropMinuterie = null;
  function dateSortie(iso) {
    var d = new Date(iso + "T00:00:00");
    return JOURS_COURTS[d.getDay()] + " " + d.getDate() + " " + MOIS_COURTS[d.getMonth()];
  }
  function majCompteDrop() {
    var z = document.getElementById("dpCompte"); if (!z) { clearInterval(dropMinuterie); dropMinuterie = null; return; }
    var reste = Math.max(0, Math.floor((new Date(z.getAttribute("data-cible") + "T00:00:00").getTime() - Date.now()) / 1000));
    var v = [Math.floor(reste / 86400), Math.floor(reste % 86400 / 3600), Math.floor(reste % 3600 / 60), reste % 60];
    Array.prototype.forEach.call(z.querySelectorAll("b"), function (b, i) { b.textContent = (v[i] < 10 ? "0" : "") + v[i]; });
    z.setAttribute("aria-label", "Sortie dans " + v[0] + " jours, " + v[1] + " heures et " + v[2] + " minutes");
  }
  function blocsDrop(r, heroT, heroA) {
    clearInterval(dropMinuterie); dropMinuterie = null;
    var vieux = document.getElementById("dpAccueil"); if (vieux) vieux.remove();
    var sty = document.documentElement.getAttribute("data-template-style");
    if (sty !== "drop" && sty !== "drop-clair") return;
    var photoDe = function (p) { return p && p.medias && typeof p.medias[0] === "string" ? p.medias[0] : ""; };
    var aVenir = (ETAT.aVenir || []).slice().sort(function (x, y) { return x.arrivage < y.arrivage ? -1 : x.arrivage > y.arrivage ? 1 : 0; });
    var prochain = aVenir[0] || null;
    var tous = (ETAT.produits || []).filter(function (p) { return p && !p.rdv; });
    var b = bandeauReglages() || {};
    var galerie = Array.isArray(b.medias) ? b.medias.filter(function (m) { return typeof m === "string" && m; }) : [];
    var photo = photoDe(prochain) || galerie[0] || photoDe(tous.filter(photoDe)[0]);
    /* Bandeau : la prochaine sortie, puis les pastilles affichées (textes du commerçant, sinon automatiques). */
    var items = [];
    if (prochain) items.push("Prochaine sortie : " + dateSortie(prochain.arrivage));
    Array.prototype.forEach.call(document.querySelectorAll(".heros .preuves li:not([hidden])"), function (li) {
      var t = (String((li.querySelector("b") || {}).textContent || "").trim() + " " + String((li.querySelector("span") || {}).textContent || "").trim()).trim();
      if (t) items.push(t);
    });
    var ruban = items.length ? '<div class="dp-ruban" role="note" aria-label="' + esc(items.join(" · ")) + '"><div class="dp-ruban__piste" aria-hidden="true">' +
      [0, 1].map(function () { return items.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join(""); }).join("") + '</div></div>' : '';
    var oeil = prochain ? "Prochaine sortie · " + dateSortie(prochain.arrivage) : (r.slogan || r.nom || nomEnregistre() || "");
    var titre = prochain ? esc(prochain.nom) : esc(heroT) + (heroA ? '<br>' + esc(heroA) : '');
    var compte = prochain ? '<div class="dp-compte" id="dpCompte" role="timer" data-cible="' + esc(prochain.arrivage) + '">' +
      ["jours", "heures", "min", "sec"].map(function (l) { return '<div><b>00</b><span>' + l + '</span></div>'; }).join("") + '</div>' : '';
    var action = prochain
      ? '<button class="dp-btn" type="button" data-prevenir="' + esc(prochain.id) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>Me prévenir de la sortie</button>'
      : '<a class="dp-btn" href="#catalogue">Voir la boutique</a>';
    var hero = '<section class="dp-hero' + (photo ? '' : ' dp-hero--sans-photo') + '" aria-label="' + (prochain ? "Prochaine sortie" : "Accueil") + '">' +
      (photo ? '<img class="dp-hero__fond" src="' + esc(photo) + '" alt="" loading="eager">' : '') + '<span class="dp-hero__voile" aria-hidden="true"></span>' +
      (oeil ? '<p class="dp-hero__oeil">' + esc(oeil) + '</p>' : '') + '<h1 class="dp-hero__titre">' + titre + '</h1>' +
      '<div class="dp-hero__bas">' + (prochain ? '<p class="dp-hero__prix">' + euros(prixDe(prochain)) + '</p>' : (r.accroche ? '<p class="dp-hero__accroche">' + esc(r.accroche) + '</p>' : '')) + compte + action + '</div></section>';
    var carte = function (p) {
      var v = photoDe(p) ? '<img src="' + esc(photoDe(p)) + '" alt="" loading="lazy">' : '<span class="dp-carte__vide" aria-hidden="true">' + esc(p.emoji || "✦") + '</span>';
      return '<article class="dp-carte"><div class="dp-carte__photo">' + v + '<span class="dp-carte__puce">Bientôt</span></div><div class="dp-carte__corps">' +
        '<span class="dp-carte__date">' + esc(dateSortie(p.arrivage)) + '</span><b class="dp-carte__nom">' + esc(p.nom) + '</b>' +
        '<span class="dp-carte__prix">' + euros(prixDe(p)) + '</span>' +
        '<button class="dp-carte__btn" type="button" data-prevenir="' + esc(p.id) + '" aria-label="Me prévenir de la sortie de ' + esc(p.nom) + '">Me prévenir</button></div></article>';
    };
    var sorties = aVenir.length ? '<section class="dp-bloc" aria-labelledby="dpSortiesTitre"><h2 class="dp-bloc__titre" id="dpSortiesTitre">Sorties à venir</h2><div class="dp-rail">' +
      aVenir.slice(0, 10).map(carte).join("") + '</div></section>' : '';
    var zone = document.createElement("div"); zone.id = "dpAccueil"; zone.className = "dp-accueil";
    zone.innerHTML = ruban + hero + sorties;
    var accueil = document.getElementById("accueil"); if (accueil && accueil.parentNode) accueil.parentNode.insertBefore(zone, accueil);
    if (prochain) {
      majCompteDrop();
      /* Le compte à rebours avance chaque seconde, sauf si l'appareil demande moins d'animations (il se met alors à jour chaque minute). */
      dropMinuterie = setInterval(majCompteDrop, moinsDAnimations() ? 60000 : 1000);
    }
    if (!document.body.getAttribute("data-prevenir-ok")) {
      document.body.setAttribute("data-prevenir-ok", "1");
      document.addEventListener("click", function (e) {
        var bt = e.target.closest ? e.target.closest("[data-prevenir]") : null; if (!bt) return;
        e.preventDefault(); prevenirArrivage(bt.getAttribute("data-prevenir"));
      });
    }
  }
  /* V310 : structure « Éditorial » — titre à empattements, grande photo d'ambiance (visuel du catalogue, sinon photo
     d'un produit) avec le produit mis en avant, texte de la maison (l'accroche du commerçant), puis le catalogue aéré
     et un vrai avis client en citation (seulement s'il en existe un). Rien d'inventé. */
  function blocsEdito(r, heroT, heroA) {
    ["edAccueil", "edAvis"].forEach(function (id) { var x = document.getElementById(id); if (x) x.remove(); });
    var sty = document.documentElement.getAttribute("data-template-style");
    if (sty !== "edito" && sty !== "edito-nuit") return;
    var photoDe = function (p) { return p && p.medias && typeof p.medias[0] === "string" ? p.medias[0] : ""; };
    var tous = (ETAT.produits || []).filter(function (p) { return p && !p.rdv; });
    var vedette = tous.filter(function (p) { return photoDe(p) && !enRupture(p); })[0] || tous.filter(photoDe)[0] || null;
    var b = bandeauReglages() || {};
    var galerie = Array.isArray(b.medias) ? b.medias.filter(function (m) { return typeof m === "string" && m; }) : [];
    var visuel = galerie[0] || photoDe(vedette);
    var oeil = r.slogan || "";
    var intro = '<section class="ed-intro" aria-label="Accueil">' + (oeil ? '<p class="ed-oeil">' + esc(oeil) + '</p>' : '') +
      '<h1 class="ed-titre">' + esc(heroT) + (heroA ? ' <em>' + esc(heroA) + '</em>' : '') + '</h1></section>';
    var look = visuel ? '<section class="ed-look"><img class="ed-look__photo" src="' + esc(visuel) + '" alt="" loading="eager">' +
      (vedette ? '<button class="ed-look__produit" type="button" data-ouvrir="' + esc(vedette.id) + '">' +
        (photoDe(vedette) ? '<img src="' + esc(photoDe(vedette)) + '" alt="">' : '') +
        '<span class="ed-look__txt"><span class="ed-look__nom">' + esc(vedette.nom) + '</span><span class="ed-look__prix">' + euros(prixDe(vedette)) + '</span></span>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>' : '') + '</section>' : '';
    var histoire = r.accroche ? '<section class="ed-histoire" aria-labelledby="edHistoireTitre"><h2 class="ed-oeil" id="edHistoireTitre">La maison</h2>' +
      '<p class="ed-histoire__texte">' + esc(r.accroche) + '</p><a class="ed-lien" href="#catalogue">Voir la sélection</a></section>' : '';
    var zone = document.createElement("div"); zone.id = "edAccueil"; zone.className = "ed-accueil";
    zone.innerHTML = intro + look + histoire;
    var accueil = document.getElementById("accueil"); if (accueil && accueil.parentNode) accueil.parentNode.insertBefore(zone, accueil);
    var avis = (ETAT.avis || []).filter(function (a) { return a && Number(a.note) >= 4 && String(a.texte || "").trim().length >= 20; })[0];
    if (avis) {
      var cit = document.createElement("section"); cit.id = "edAvis"; cit.className = "ed-avis"; cit.setAttribute("aria-label", "Avis client");
      cit.innerHTML = '<blockquote class="ed-avis__texte">« ' + esc(String(avis.texte).trim()) + ' »</blockquote><p class="ed-avis__auteur">' + esc(avis.auteur || "Client") + '</p>';
      var cat = document.getElementById("catalogue"); if (cat && cat.parentNode) cat.parentNode.insertBefore(cit, cat.nextSibling);
    }
  }
  /* V311 : structure « Appli rapide » — recherche en premier (ouvre la recherche habituelle), carte de la boutique avec
     le mode de réception choisi dès l'accueil (le même que celui proposé à la commande), rayons en vignettes,
     pastilles du commerçant en tuiles colorées, carte en liste, barre panier flottante. Rien d'inventé (pas de délai
     de préparation ni de promotion qui n'existent pas dans les réglages). */
  function estAppli() { var s = document.documentElement.getAttribute("data-template-style"); return s === "appli" || s === "appli-nuit"; }
  function majBarrePanier() {
    var bar = document.getElementById("apPanier");
    if (!estAppli()) { if (bar) bar.remove(); return; }
    var n = nbArticles();
    if (!n) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement("a"); bar.id = "apPanier"; bar.className = "ap-panier"; bar.href = "#/panier"; bar.setAttribute("data-aller", "panier");
      document.body.appendChild(bar);
    }
    bar.innerHTML = '<span class="ap-panier__nb">' + n + '</span><span class="ap-panier__lib">Voir le panier</span><span class="ap-panier__total">' + euros(totalPanier()) + '</span>';
    bar.setAttribute("aria-label", "Voir le panier : " + n + (n > 1 ? " articles, " : " article, ") + euros(totalPanier()));
  }
  function blocsAppli(r) {
    var vieux = document.getElementById("apAccueil"); if (vieux) vieux.remove();
    if (!estAppli()) { majBarrePanier(); return; }
    var photoDe = function (p) { return p && p.medias && typeof p.medias[0] === "string" ? p.medias[0] : ""; };
    var tous = (ETAT.produits || []).filter(function (p) { return p && !p.rdv; });
    var nom = r.nom || nomEnregistre() || "";
    var recherche = '<button class="ap-recherche" type="button" data-ap-recherche><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<span>Rechercher' + (nom ? ' chez ' + esc(nom) : '') + '…</span></button>';
    var modes = modesOuverts(), actuel = modeReception();
    var lib = function (m) { var d = window.Corner69Paiement && window.Corner69Paiement.modeDe(m); return (d && d.label) || m; };
    var l = livraison(), ligne = [];
    if (modes.indexOf("livraison") !== -1 || modes.indexOf("envoi") !== -1) {
      if (l.frais <= 0) ligne.push("Livraison offerte");
      else ligne.push("Livraison " + euros(l.frais) + (l.seuil > 0 ? " · offerte dès " + euros(l.seuil) : ""));
    }
    if (l.minimum > 0) ligne.push("Minimum " + euros(l.minimum));
    var zoneL = r.livraison && r.livraison.zone ? String(r.livraison.zone) : "";
    var carte = '<section class="ap-carte" aria-label="La boutique"><div class="ap-carte__txt">' + (nom ? '<b class="ap-carte__nom">' + esc(nom) + '</b>' : '') +
      (r.slogan ? '<span class="ap-carte__slogan">' + esc(r.slogan) + '</span>' : '') +
      (ligne.length ? '<span class="ap-carte__infos">' + esc(ligne.join(" · ")) + '</span>' : '') + (zoneL ? '<span class="ap-carte__infos">' + esc(zoneL) + '</span>' : '') + '</div>' +
      (modes.length > 1 ? '<div class="ap-modes" role="group" aria-label="Mode de réception">' + modes.map(function (m) {
        return '<button class="ap-mode" type="button" data-ap-mode="' + esc(m) + '" aria-pressed="' + (m === actuel ? 'true' : 'false') + '">' + esc(lib(m)) + '</button>'; }).join("") + '</div>'
        : '<span class="ap-mode ap-mode--seul">' + esc(lib(modes[0])) + '</span>') + '</section>';
    var cats = (window.CORNER69_CATEGORIES || []).filter(function (c) { return c && c.id && tous.some(function (p) { return p.rayon === c.id; }); });
    var rayons = cats.length > 1 ? '<nav class="ap-rayons" aria-label="Rayons">' + cats.map(function (c) {
      var p = tous.filter(function (x) { return x.rayon === c.id && photoDe(x); })[0];
      var vis = c.icon_url ? '<img src="' + esc(c.icon_url) + '" alt="">' : (p ? '<img src="' + esc(photoDe(p)) + '" alt="">' : '<span aria-hidden="true">' + esc(c.emoji || "✦") + '</span>');
      return '<button class="ap-rayon" type="button" data-filtre="' + esc(c.id) + '" data-st-voir aria-pressed="' + (ETAT.filtre === c.id ? 'true' : 'false') + '"><span class="ap-rayon__vis">' + vis + '</span>' + esc(c.nom) + '</button>';
    }).join("") + '</nav>' : '';
    var pas = Array.prototype.map.call(document.querySelectorAll(".heros .preuves li:not([hidden])"), function (li) {
      return { b: String((li.querySelector("b") || {}).textContent || "").trim(), s: String((li.querySelector("span") || {}).textContent || "").trim() };
    }).filter(function (x) { return x.b || x.s; }).slice(0, 3);
    var tuiles = pas.length ? '<section class="ap-tuiles" data-n="' + pas.length + '" aria-label="Infos de la boutique">' + pas.map(function (x, i) {
      return '<div class="ap-tuile ap-tuile--' + (i + 1) + '"><b>' + esc(x.b) + '</b>' + (x.s ? '<span>' + esc(x.s) + '</span>' : '') + '</div>'; }).join("") + '</section>' : '';
    var zone = document.createElement("div"); zone.id = "apAccueil"; zone.className = "ap-accueil";
    zone.innerHTML = recherche + carte + rayons + tuiles;
    var accueil = document.getElementById("accueil"); if (accueil && accueil.parentNode) accueil.parentNode.insertBefore(zone, accueil);
    majBarrePanier();
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest;
    if (!t) return;
    var m = e.target.closest("[data-ap-mode]");
    if (m) {
      ETAT.mode = m.getAttribute("data-ap-mode");
      Array.prototype.forEach.call(document.querySelectorAll("[data-ap-mode]"), function (b) { b.setAttribute("aria-pressed", b === m ? "true" : "false"); });
      return;
    }
    if (e.target.closest("[data-ap-recherche]")) {
      var z = document.getElementById("zoneRecherche"), btn = document.getElementById("btnRecherche");
      if (z && z.hidden && btn) btn.click();
      var champ = document.getElementById("recherche"); if (champ) { try { champ.focus(); } catch (er) {} }
    }
  });
  /* Un clic sur une catégorie de l'accueil emmène au catalogue filtré. */
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest("[data-st-voir]");
    if (!t) return;
    setTimeout(function () { var c = document.getElementById("catalogue"); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: moinsDAnimations() ? "auto" : "smooth", block: "start" }); }, 30);
  });
  function lancerDefilementBanniere() { /* Les visuels complémentaires restent consultables sous le bandeau. */ }

  /* V247 : un produit dont la date d'arrivage est à venir n'est pas vendu ; il est annoncé dans « Prochains arrivages ». */
  function dateAujourdhui() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function partagerAVenir() {
    var tous = ETAT.produitsTous || ETAT.produits || [];
    if (!estStreetwear() && !estDrop()) { ETAT.aVenir = []; if (ETAT.produitsTous) ETAT.produits = tous.slice(); return; }
    var auj = dateAujourdhui();
    ETAT.aVenir = tous.filter(function (p) { return p && p.arrivage && p.arrivage > auj; });
    ETAT.produits = tous.filter(function (p) { return !(p && p.arrivage && p.arrivage > auj); });
  }

  function rendreBoutique() {
    partagerAVenir();
    var l = listeFiltree();
    var r = ETAT.reglages || {};
    var secteurId = (r.infos && r.infos.secteur) || document.documentElement.getAttribute("data-sector") || "cafe";
    var profilSecteur = (window.Corner69Theme && window.Corner69Theme.secteurs[secteurId]) || { hero:"Découvrez", accent:"notre sélection", description:"Une sélection choisie avec soin." };
    var templateId = (r.infos && r.infos.template_id) || modeleAttribue();
    if (window.Corner69Templates) window.Corner69Templates.apply(secteurId, templateId);
    appliquerBoutonAjout(r.infos);
    /* V120 : Templates.apply remet la présentation du secteur quand aucun modèle n'est choisi ;
       la présentation choisie par le commerçant doit rester en place. */
    var layoutChoisi = (r.infos && r.infos.catalogue_layout) || (API.central ? null : lire("corner69.catalogue.layout", null));
    if (layoutChoisi) document.documentElement.setAttribute("data-catalog-layout", layoutChoisi);
    var heroT = (r.infos && r.infos.hero_titre) || profilSecteur.hero, heroA = (r.infos && r.infos.hero_accent) || profilSecteur.accent;
    $("#herosTitre").innerHTML = esc(heroT) + '<br><em>' + esc(heroA) + '</em>';
    ajusterAccentTitre();
    $("#herosTexte").textContent = r.accroche || profilSecteur.description || "";
    var oeilHero = document.querySelector(".heros .oeil"); if (oeilHero) oeilHero.textContent = r.slogan || r.nom || nomEnregistre() || profilSecteur.nom || "La boutique";
    /* V114 : « Dès 45 € de panier » était écrit en dur dans index.html, quel que soit le réglage. */
    var preuveFrais = document.querySelector(".heros .preuves li:nth-child(3)");
    if (preuveFrais) {
      var seuilHero = livraison().seuil, bHero = preuveFrais.querySelector("b"), sHero = preuveFrais.querySelector("span");
      if (bHero && sHero && isFinite(seuilHero)) {
        /* 0 = pas de franchise : les frais s'appliquent à toute commande. */
        bHero.textContent = seuilHero > 0 ? "0 €" : (livraison().frais <= 0 ? "Offerte" : euros(livraison().frais));
        sHero.textContent = seuilHero > 0 ? "Dès " + String(Math.round(seuilHero * 100) / 100).replace(".", ",") + " € de panier" : (livraison().frais <= 0 ? "Livraison" : "Frais de livraison");
      }
    }
    /* V115 : « 48 h Expédition » et « 5 étapes » étaient figés, même sans envoi de colis. */
    var mo = modesOuverts && modesOuverts();
    var p1 = document.querySelector(".heros .preuves li:nth-child(1)"), p2 = document.querySelector(".heros .preuves li:nth-child(2)");
    if (p1 && mo && p1.querySelector("b") && p1.querySelector("span")) {
      var libre = function (k) { return mo.indexOf ? mo.indexOf(k) !== -1 : !!mo[k]; };
      var t1 = libre("envoi") ? ["48 h", "Expédition"] : libre("livraison") ? ["Local", "Livraison à domicile"] : ["Sur place", "Retrait en main propre"];
      p1.querySelector("b").textContent = t1[0]; p1.querySelector("span").textContent = t1[1];
    }
    if (preuveFrais && mo) preuveFrais.hidden = !(mo.indexOf ? mo.indexOf("livraison") !== -1 || mo.indexOf("envoi") !== -1 : true);
    if (p2 && p2.querySelector("b")) p2.querySelector("b").textContent = ((r.etapes && r.etapes.length) || 5) + " étapes";
    /* V134 : textes des trois pastilles modifiables par le commerçant (vide = texte automatique). */
    var pastilles = (r.infos && Array.isArray(r.infos.pastilles)) ? r.infos.pastilles : [];
    [p1, p2, preuveFrais].forEach(function (li, k) {
      var pa = pastilles[k], b = li && li.querySelector("b"), sp = li && li.querySelector("span");
      if (!pa || !b || !sp) return;
      if (pa.b) b.textContent = pa.b;
      if (pa.s) sp.textContent = pa.s;
      if (pa.b || pa.s) li.hidden = false;
    });
    stylePastilles((r.infos || {}).pastilles_style);
    $("#herosNote").textContent = (r.livraison && r.livraison.zone) ? ("Livraison : " + r.livraison.zone) : "";
    $("#compteProduits").textContent = l.length + (l.length > 1 ? " références" : " référence");
    $("#banniere") && ($("#banniere").innerHTML = blocBandeauBoutique());
    initBanniere();
    lancerDefilementBanniere();
    blocsNeon(r);
    blocEnseigne(r);
    blocsStructure(r, heroT, heroA);
    blocsDrop(r, heroT, heroA);
    blocsEdito(r, heroT, heroA);
    blocsAppli(r);
    /* V299 : cadrage des photos du catalogue, au choix du commerçant — « remplir » (par défaut : la photo épouse le cadre,
       bords éventuellement rognés) ou « entiere » (produit en entier, bords remplis par la photo floutée). */
    document.documentElement.setAttribute("data-photos-cadrage", ((r.infos || {}).photos_cadrage === "entiere") ? "entiere" : "remplir");
    $("#grille").innerHTML = l.length
      ? l.map(carteHTML).join("")
      : '<div class="vide" style="grid-column:1/-1"><p class="vide__ico">🔍</p><p>Aucun produit ne correspond.</p></div>';
    rendreFiltres();
    rendreFiltreTaille();
    rendreFiltreMarque();
    rendreAccueilMode();
  }

  /* Sections éditoriales de la référence Jeu : elles utilisent exclusivement les données
     réellement publiées dans le catalogue et les avis du SaaS. */
  function rendreAccueilMode() {
    /* V248 : ces sections n'existent que dans le modèle Streetwear ; les autres boutiques n'affichent rien de plus. */
    if (!estStreetwear()) {
      var hm = $("#modeHeroMedias"); if (hm) { hm.innerHTML = ""; hm.hidden = true; }
      ["#arrivages", "#modeJournal", "#avis-accueil", "#modePied"].forEach(function (sel) { var el = $(sel); if (el) el.hidden = true; });
      return;
    }
    var produits = (ETAT.produits || []).filter(function (p) { return p && p.id; });
    var medias = produits.filter(function (p) { return p.medias && p.medias[0]; }).slice(0, 3);
    var hero = $("#modeHeroMedias");
    if (hero) {
      hero.innerHTML = medias.map(function (p, i) {
        return '<button class="mode-hero-media mode-hero-media--' + (i + 1) + '" type="button" data-ouvrir="' + esc(p.id) + '" aria-label="Voir ' + esc(p.nom) + '"><img src="' + esc(p.medias[0]) + '" alt="' + esc(p.nom) + '" loading="' + (i === 0 ? 'eager' : 'lazy') + '"></button>';
      }).join("");
      hero.hidden = !medias.length;
    }
    /* Pas de faux « arrivages » : seuls les articles explicitement marqués par le commerçant
       comme arrivage/précommande apparaissent dans cette section. */
    var arrivees = $("#modeArrivages"), sectionArrivees = $("#arrivages");
    if (arrivees && sectionArrivees) {
      var selection;
      if (estStreetwear()) {
        selection = (ETAT.aVenir || []).slice().sort(function (x, y) { return x.arrivage < y.arrivage ? -1 : x.arrivage > y.arrivage ? 1 : 0; }).slice(0, 8);
        arrivees.innerHTML = selection.map(ligneArrivageHTML).join("");
      } else {
        selection = produits.filter(function (p) { return /arrivage|précommande|precommande|drop/i.test(String(p.badge || "")); }).slice(0, 4);
        arrivees.innerHTML = selection.map(carteHTML).join("");
      }
      sectionArrivees.hidden = !selection.length;
    }
    var journal = $("#modeJournal"), journalTitre = $("#modeJournalTitre"), journalTexte = $("#modeJournalTexte"), journalMedia = $("#modeJournalMedia");
    var reg = ETAT.reglages || {}, infos = reg.infos || {};
    var texte = String(reg.accroche || infos.accroche || reg.slogan || "").trim();
    var imageEditoriale = (reg.catalogue_medias || []).filter(function (m) { return m && m.type === "image" && m.url; })[0];
    if (journal && journalTitre && journalTexte && journalMedia) {
      journalTitre.textContent = reg.nom || nomEnregistre() || "La boutique";
      journalTexte.textContent = texte;
      journalMedia.innerHTML = imageEditoriale ? '<img src="' + esc(imageEditoriale.url) + '" alt="' + esc(reg.nom || "Visuel de la boutique") + '" loading="lazy">' : "";
      journal.hidden = !texte;
      if (!imageEditoriale) journal.classList.add("mode-editorial--sans-image");
      else journal.classList.remove("mode-editorial--sans-image");
    }
    habillerStreetwear();
    var avis = (ETAT.avis || []).filter(function (a) { return a && String(a.texte || "").trim(); }).slice(0, 3);
    var avisZone = $("#modeAvisAccueil"), avisSection = $("#avis-accueil");
    if (avisZone && avisSection) {
      avisZone.innerHTML = avis.map(function (a) {
        var n = Math.max(0, Math.min(5, Number(a.note) || 0));
        return '<article class="mode-avis-card"><div class="mode-avis-card__stars" aria-label="' + n + ' sur 5">' + "★★★★★".slice(0,n) + "☆☆☆☆☆".slice(0,5-n) + '</div><p>' + esc(a.texte) + '</p><span>' + esc(a.auteur || "Client") + '</span></article>';
      }).join("");
      avisSection.hidden = !avis.length;
    }
  }

  var MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  function ligneArrivageHTML(p) {
    var d = new Date(p.arrivage + "T12:00:00"), jour = d.getDate();
    var opts = (p.options || []).map(function (o) { return o && o.nom; }).filter(Boolean);
    var tailles = opts.length > 1 ? opts[0] + " à " + opts[opts.length - 1] : (opts[0] || "");
    var meta = [p.marque || rayonDe(p.rayon).nom, tailles].filter(Boolean).join(" · ");
    return '<article class="mode-arrivage"><div class="mode-arrivage__date"><b>' + (jour < 10 ? "0" : "") + jour + '</b><span>' + MOIS_COURTS[d.getMonth()] + '</span></div>' +
      '<div class="mode-arrivage__corps"><strong>' + esc(p.nom) + '</strong><span>' + esc(meta) + '</span></div>' +
      '<button class="mode-arrivage__btn" type="button" data-prevenir="' + esc(p.id) + '">Me prévenir</button></article>';
  }
  /* « Me prévenir » : ouvre un message prêt à envoyer à la boutique (WhatsApp, sinon Telegram ou SMS). */
  function prevenirArrivage(id) {
    var p = (ETAT.aVenir || []).filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var d = new Date(p.arrivage + "T12:00:00");
    var quand = (d.getDate() < 10 ? "0" : "") + d.getDate() + "/" + ((d.getMonth() + 1) < 10 ? "0" : "") + (d.getMonth() + 1);
    ecrireBoutique("Bonjour, prévenez-moi dès l'arrivage de « " + p.nom + " » (prévu le " + quand + "). Merci !");
  }
  /* V313 : lien vers la messagerie de la boutique (WhatsApp avec le message prêt, sinon Telegram, sinon SMS),
     ou "" si le commerçant n'a indiqué aucun de ces contacts. */
  function lienEcrireBoutique(texte) {
    var num = contactBoutique("whatsapp").replace(/\D/g, "");
    var tg = contactBoutique("telegram").trim().replace(/^https?:\/\//i, "").replace(/^(www\.)?t\.me\//i, "").replace(/^@/, "").replace(/\/+$/, "");
    var tel = (contactBoutique("sms") || contactBoutique("phone")).replace(/[^\d+]/g, "");
    var url = "";
    if (num.length >= 8 && num.length <= 15) url = "https://wa.me/" + num + "?text=" + encodeURIComponent(texte);
    else if (/^[A-Za-z0-9_]{4,64}$/.test(tg)) url = "https://t.me/" + tg;
    else if (tel.replace(/\D/g, "").length >= 8) url = "sms:" + tel + "?&body=" + encodeURIComponent(texte);
    return url;
  }
  function ecrireBoutique(texte) {
    var url = lienEcrireBoutique(texte);
    if (!url) { dire("La boutique n'a pas encore indiqué de contact pour être prévenue.", "erreur"); return; }
    window.open(url, "_blank", "noopener");
  }

  /* V304 : style des pastilles de l'accueil (taille, police, effet), réglé par le commerçant. */
  var compteurPastillesJoue = false;
  function stylePastilles(ps) {
    ps = ps && typeof ps === "object" ? ps : {};
    var R = document.documentElement;
    var taille = /^(petite|grande|tres-grande)$/.test(ps.taille) ? ps.taille : "";
    var police = /^(moderne|ronde|impact|epaisse|elegante|classique)$/.test(ps.police) ? ps.police : "";
    var effet = /^(compteur|apparition|brillance|lueur)$/.test(ps.effet) ? ps.effet : "";
    if (taille) R.setAttribute("data-pa-taille", taille); else R.removeAttribute("data-pa-taille");
    if (police) R.setAttribute("data-pa-police", police); else R.removeAttribute("data-pa-police");
    if (effet) R.setAttribute("data-pa-effet", effet); else R.removeAttribute("data-pa-effet");
    /* Taille : chaque modèle a ses propres tailles ; on les agrandit ou réduit d'un même facteur. */
    var k = { petite: .85, grande: 1.25, "tres-grande": 1.5 }[taille] || 1;
    Array.prototype.forEach.call(document.querySelectorAll(".heros .preuves li b, .heros .preuves li span"), function (x) {
      x.style.removeProperty("font-size");
      if (k !== 1) x.style.setProperty("font-size", (parseFloat(getComputedStyle(x).fontSize) * k).toFixed(1) + "px", "important");
    });
    if (effet === "compteur" && !compteurPastillesJoue) lancerCompteurPastilles();
  }
  function lancerCompteurPastilles() {
    var ul = document.querySelector(".heros .preuves"); if (!ul) return;
    var calme = false; try { calme = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    if (calme) return;
    var jouer = function () {
      if (compteurPastillesJoue) return; compteurPastillesJoue = true;
      Array.prototype.forEach.call(ul.querySelectorAll("li:not([hidden]) b"), function (b) {
        var fin = b.textContent, nombres = fin.match(/\d+/g); if (!nombres) return;
        var t0 = null, duree = 1300;
        var pas = function (t) {
          if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - k, 3);
          b.textContent = k >= 1 ? fin : fin.replace(/\d+/g, function (m) { return String(Math.round(Number(m) * e)); });
          if (k < 1) requestAnimationFrame(pas);
        };
        requestAnimationFrame(pas);
      });
    };
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { io.disconnect(); jouer(); } }, { threshold: .4 });
      io.observe(ul);
    } else jouer();
  }

  /* V246 — modèle Streetwear : détails de la référence (marque, menu, pastille de stock, filtres, pied de page). */
  function habillerStreetwear() {
    if (!estStreetwear()) return;
    var mn = $("#marqueNom"); if (mn) mn.innerHTML = marqueHTML(nomEnTete());
    var dispo = (ETAT.produits || []).filter(function (p) { return p && p.id && !enRupture(p); }).length;
    var m1 = document.querySelector("#modeHeroMedias .mode-hero-media--1");
    if (m1 && !m1.querySelector(".mode-stock-badge") && dispo) {
      var b = document.createElement("span"); b.className = "mode-stock-badge";
      b.textContent = dispo + (dispo > 1 ? " modèles" : " modèle") + " en stock";
      m1.appendChild(b);
    }
    var tri = $("#tri"), triLib = document.querySelector('label[for="tri"]');
    if (tri && triLib && !tri.parentNode.classList.contains("mode-filtre-ligne")) {
      var ligne = document.createElement("div"); ligne.className = "mode-filtre-ligne";
      tri.parentNode.insertBefore(ligne, triLib); ligne.appendChild(triLib); ligne.appendChild(tri);
    }
    /* 2e bouton de l'accueil et en-tête des arrivages : formulation de la boutique de référence */
    var cta2 = document.querySelector(".mode-hero-cta .mode-btn--ghost");
    if (cta2) { cta2.textContent = "Prochains arrivages"; cta2.setAttribute("href", "#arrivages"); }
    var arr = document.getElementById("arrivages");
    if (arr && !arr.getAttribute("data-v246")) {
      arr.setAttribute("data-v246", "1");
      var oe = arr.querySelector(".oeil"), h2 = arr.querySelector("h2"), lienTout = arr.querySelector(".sec__tete a"), grilleArr = document.getElementById("modeArrivages");
      if (oe) oe.textContent = "Calendrier";
      if (h2) h2.textContent = "Prochains arrivages";
      if (lienTout && lienTout.parentNode) lienTout.parentNode.removeChild(lienTout);
      if (grilleArr && grilleArr.parentNode) {
        var intro = document.createElement("p"); intro.className = "plomb"; intro.textContent = "Les prochains modèles annoncés par la boutique.";
        var bouton = document.createElement("a"); bouton.className = "mode-btn mode-btn--accent mode-arrivages__cta"; bouton.href = "#catalogue"; bouton.textContent = "Voir ce qui est disponible";
        grilleArr.parentNode.insertBefore(intro, grilleArr); grilleArr.parentNode.insertBefore(bouton, grilleArr);
      }
    }
    Array.prototype.forEach.call(document.querySelectorAll('.mode-nav a[href^="#"], .mode-hero-cta a[href^="#"]'), function (lien) {
      var h = lien.getAttribute("href"); if (h.indexOf("#/") === 0) return;
      var cible = document.getElementById(h.slice(1));
      lien.style.display = (cible && cible.hidden) ? "none" : "";
    });
    var intro = document.querySelector("#arrivages .plomb");
    if (intro) intro.textContent = "Les arrivages sont annoncés à l'avance. Demandez à être prévenu : vous ne payez rien.";
    var marques = listeMarques(), bande = $("#modeMarques"), cat = $("#catalogue");
    if (marques.length >= 2 && cat && cat.parentNode) {
      if (!bande) { bande = document.createElement("div"); bande.id = "modeMarques"; bande.className = "mode-marques"; bande.setAttribute("aria-label", "Marques"); cat.parentNode.insertBefore(bande, cat); }
      var suite = marques.map(function (m) { return '<span>' + esc(m) + '</span><i aria-hidden="true">—</i>'; }).join("");
      var cle = marques.join("|");
      if (bande.getAttribute("data-cle") !== cle) { bande.setAttribute("data-cle", cle); bande.innerHTML = '<div class="mode-marques__piste">' + suite + suite + suite + suite + '</div>'; }
      bande.hidden = false;
    } else if (bande) bande.hidden = true;
    if (!document.body.getAttribute("data-prevenir-ok")) {
      document.body.setAttribute("data-prevenir-ok", "1");
      document.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-prevenir]") : null; if (!b) return;
        e.preventDefault(); prevenirArrivage(b.getAttribute("data-prevenir"));
      });
    }
    var pied = $("#modePied");
    if (pied) {
      var r = ETAT.reglages || {}, l = livraison();
      var txt = (l.zone ? l.zone + " : " : "") + euros(l.frais) + (l.seuil > 0 ? ", offerte dès " + euros(l.seuil) : "") + (l.minimum > 0 ? ". Commande minimum " + euros(l.minimum) + "." : ".");
      pied.innerHTML =
        '<div class="mode-pied__marque">' + marqueHTML(nomEnTete()) + '</div>' +
        (r.slogan ? '<p class="mode-pied__slogan">' + esc(r.slogan) + '</p>' : '') +
        '<h3>Livraison</h3><p>' + esc(txt) + '</p>' +
        '<a href="#/suivi" data-aller="suivi">Suivre ma commande</a>';
      pied.hidden = false;
    }
    initNavStreetwear();
    majNavStreetwear();
  }
  var NAV_SW_OK = false;
  /* V283 : liens du menu du haut (Accueil, Catalogue…) gérés dès le démarrage, depuis n'importe quelle page
     (mentions légales, panier…), même si la page d'accueil n'a pas encore été dessinée.
     Une section absente ou masquée ramène simplement en haut de la boutique au lieu de ne rien faire. */
  document.addEventListener("click", function (e) {
    var lien = e.target && e.target.closest ? e.target.closest(".mode-nav a, .mode-hero-cta a") : null; if (!lien) return;
    if (lien.hasAttribute("data-aller")) return; /* Suivi, Compte… : déjà gérés par le lien [data-aller] (sinon double rafraîchissement). */
    var h = lien.getAttribute("href") || "";
    if (h.indexOf("#/") === 0) {
      var v = h.slice(2) || "boutique";
      if (VUES.indexOf(v) !== -1) { e.preventDefault(); aller(v); }
      return;
    }
    if (h.charAt(0) !== "#") return;
    e.preventDefault();
    var cible = document.getElementById(h.slice(1));
    if (ETAT.vue !== "boutique") aller("boutique");
    setTimeout(function () {
      if (h === "#accueil" || !cible || cible.hidden || !cible.offsetParent) window.scrollTo({ top: 0, behavior: "smooth" });
      else cible.scrollIntoView({ behavior: "smooth", block: "start" });
      try { majNavStreetwear(); } catch (e3) {}
    }, 60);
  });
  function initNavStreetwear() {
    if (NAV_SW_OK) return; NAV_SW_OK = true;
    var tic = null;
    window.addEventListener("scroll", function () { if (tic) return; tic = setTimeout(function () { tic = null; majNavStreetwear(); }, 80); }, { passive: true });
    window.addEventListener("hashchange", function () { setTimeout(majNavStreetwear, 120); });
  }
  function majNavStreetwear() {
    var nav = document.querySelector(".mode-nav"); if (!nav) return;
    var actif = "";
    if (ETAT.vue === "boutique") {
      ["accueil", "catalogue", "arrivages", "modeJournal", "avis-accueil"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el && !el.hidden && el.getBoundingClientRect().top <= 150) actif = "#" + id;
      });
      if (!actif) actif = "#accueil";
    }
    Array.prototype.forEach.call(nav.querySelectorAll("a"), function (lien) {
      var h = lien.getAttribute("href") || "", da = lien.getAttribute("data-aller");
      var on = ETAT.vue === "boutique" ? h === actif : (da && da === ETAT.vue);
      lien.classList.toggle("actif", !!on);
    });
  }

  /* V293 : une variante ressemble-t-elle à une taille ? (XS…XXL, 3XL, TU, 38, 42.5, 38/40, 36-38) */
  var ORDRE_LETTRES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "2XL", "3XL", "4XL", "5XL", "TU", "TAILLE UNIQUE"];
  function estTaille(nom) {
    var t = String(nom || "").trim().toUpperCase();
    return ORDRE_LETTRES.indexOf(t) >= 0 || /^\d{1,2}([.,]5)?$/.test(t) || /^\d{2}\s*[\/-]\s*\d{2}$/.test(t);
  }
  function ordreTailles(x, y) {
    var a = ORDRE_LETTRES.indexOf(String(x).trim().toUpperCase()), b = ORDRE_LETTRES.indexOf(String(y).trim().toUpperCase());
    if (a >= 0 && b >= 0) return a - b;
    if (a >= 0) return -1; if (b >= 0) return 1;
    return (parseFloat(String(x).replace(",", ".")) || 0) - (parseFloat(String(y).replace(",", ".")) || 0) || String(x).localeCompare(String(y));
  }
  /* V245.2 : liste des tailles issue des options « Taille / Pointure » des produits publiés (modèle c69-51 uniquement). */
  function rendreFiltreTaille() {
    var zone = $("#modeFiltreTailleZone"), sel = $("#modeFiltreTaille");
    if (!zone || !sel) return;
    var tailles = [];
    if (modeleAttribue() === "c69-51") {
      /* V293 : avant, seules les variantes nommées « Taille » ou « Pointure » comptaient : les vêtements (XS…XXL) dont la
         variante n'avait pas de nom étaient absents. On reconnaît aussi des variantes sans nom qui sont des tailles. */
      ETAT.produits.forEach(function (p) {
        var lib = String(p.options_label || ""), opts = (p.options || []).filter(function (o) { return o && o.nom; });
        var nomme = /taille|pointure|size/i.test(lib), sansNom = !lib || /^variantes?$/i.test(lib.trim());
        if (!nomme && !(sansNom && opts.length && opts.every(function (o) { return estTaille(o.nom); }))) return;
        opts.forEach(function (o) { if (o.stock !== "rupture" && tailles.indexOf(o.nom) < 0) tailles.push(o.nom); });
      });
      tailles.sort(ordreTailles);
    }
    if (tailles.indexOf(ETAT.taille) < 0) ETAT.taille = "";
    var opt = function (t) { return '<option value="' + esc(t) + '"' + (ETAT.taille === t ? " selected" : "") + ">" + esc(t) + "</option>"; };
    var lettres = tailles.filter(function (t) { return !/^\d/.test(t); }), chiffres = tailles.filter(function (t) { return /^\d/.test(t); });
    /* Vêtements et chaussures dans la même boutique : deux groupes dans la liste. */
    sel.innerHTML = '<option value="">Toutes</option>' + (lettres.length && chiffres.length
      ? '<optgroup label="Tailles">' + lettres.map(opt).join("") + '</optgroup><optgroup label="Pointures">' + chiffres.map(opt).join("") + '</optgroup>'
      : tailles.map(opt).join(""));
    zone.hidden = !tailles.length;
    if (!sel.dataset.lie) {
      sel.dataset.lie = "1";
      sel.addEventListener("change", function () { ETAT.taille = sel.value; rendreBoutique(); });
    }
  }

  function listeMarques() {
    var m = [];
    (ETAT.produits || []).forEach(function (p) { if (p && p.marque && m.indexOf(p.marque) < 0) m.push(p.marque); });
    return m;
  }
  function rendreFiltreMarque() {
    var zone = $("#modeFiltreMarqueZone"), sel = $("#modeFiltreMarque");
    if (!zone || !sel) return;
    var marques = estStreetwear() ? listeMarques().sort(function (x, y) { return String(x).localeCompare(String(y)); }) : [];
    if (marques.indexOf(ETAT.marque) < 0) ETAT.marque = "";
    sel.innerHTML = '<option value="">Toutes</option>' + marques.map(function (t) { return '<option value="' + esc(t) + '"' + (ETAT.marque === t ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("");
    zone.hidden = marques.length < 2;
    if (!sel.dataset.lie) {
      sel.dataset.lie = "1";
      sel.addEventListener("change", function () { ETAT.marque = sel.value; rendreBoutique(); });
    }
  }

  function rendreFiltres() {
    var sw = estStreetwear() || estEpure() || estStructureEnseigne() || estDrop() || /^(edito|appli)/.test(document.documentElement.getAttribute("data-template-style") || "");
    var cats = [{ id: "", nom: sw ? "Tous" : "Tout", emoji: sw ? "" : "✦" }].concat(window.CORNER69_CATEGORIES || []);
    $("#filtres").innerHTML = cats.map(function (c) {
      var ico = !sw && c.icon_url
        ? '<img src="' + esc(c.icon_url) + '" alt="" style="width:18px;height:18px;object-fit:contain;vertical-align:middle;margin-right:5px">'
        : (sw ? "" : esc(c.emoji || "") + " ");
      var fond = /^#[0-9a-f]{6}$/i.test(c.bg_color || "") ? c.bg_color : "";
      var texte = "#fff";
      if (fond) {
        var rgb = fond.slice(1).match(/.{2}/g).map(function (v) { return parseInt(v, 16); });
        var lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
        texte = lum > 0.62 ? "#17120d" : "#fff";
      }
      var styleFond = fond && !sw ? ' style="background:' + fond + ';border-color:' + fond + ';color:' + texte + '"' : "";
      return '<button class="puce" type="button" data-filtre="' + esc(c.id) + '" aria-pressed="' +
        (ETAT.filtre === c.id ? "true" : "false") + '"' + styleFond + '>' + ico + esc(c.nom) + '</button>';
    }).join("");
  }

  /* =======================================================
     RENDU — FICHE PRODUIT
     ======================================================= */
  /* Le visuel de la fiche : plusieurs photos qui défilent, et la
     vidéo si le commerçant en a mis une. Un lien YouTube ou Vimeo
     passe par le lecteur intégré ; un fichier court est lu
     directement par le navigateur. */
  function mediasFiche(p) {
    var l = (p.medias || []).filter(function (m) { return typeof m === "string" && m; })
      .map(function (src) { return { type: "image", src: src }; });
    if (p.video) l.push({ type: "video", src: p.video });
    return l;
  }

  function contenuMediaFiche(media, index, total) {
    var visuel = media.type === "video"
      ? lecteurVideo(media.src)
      : '<img src="' + esc(media.src) + '" alt="Photo du produit" id="fichePhoto">';
    return '<div class="fiche__visuel" data-carrousel-index="' + index + '">' + visuel +
      (total > 1 ? '<button class="carrousel__nav carrousel__nav--prev" type="button" data-carrousel-prev aria-label="Média précédent">‹</button>' +
        '<button class="carrousel__nav carrousel__nav--next" type="button" data-carrousel-next aria-label="Média suivant">›</button>' +
        '<span class="carrousel__compteur">' + (index + 1) + ' / ' + total + '</span>' : '') +
      '</div>';
  }

  /* V239 : index de la photo liée à une variante (-1 si aucune). */
  function indexPhotoDe(p, optionId) {
    if (!p || !optionId || !p.mediasOption) return -1;
    return p.mediasOption.indexOf(optionId);
  }
  function blocVisuelFiche(p) {
    var medias = mediasFiche(p);
    var debut = Math.max(0, Math.min(medias.length - 1, ETAT.photoIndex || 0));
    if (!medias.length) return '<div class="fiche__visuel fiche__visuel--vide">' + esc(p.emoji || "🛒") + '</div>';
    var html = '<div class="fiche-carrousel" id="ficheCarrousel" data-total="' + medias.length + '">' +
      contenuMediaFiche(medias[debut], debut, medias.length);
    if (medias.length > 1) {
      html += '<div class="carrousel__vignettes" aria-label="Choisir un média">' + medias.map(function (m, i) {
        return '<button class="carrousel__vignette" type="button" data-carrousel-go="' + i + '" aria-pressed="' + (i === debut ? 'true' : 'false') + '">' +
          (m.type === 'video' ? '<span class="carrousel__video-ico">▶</span>' : '<img src="' + esc(m.src) + '" alt="">') +
        '</button>';
      }).join('') + '</div>';
    }
    return html + '</div>';
  }

  function lecteurVideo(v) {
    var m = String(v).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
    if (m) {
      return '<iframe src="https://www.youtube-nocookie.com/embed/' + esc(m[1]) +
        '" allow="encrypted-media; fullscreen" allowfullscreen loading="lazy" ' +
        'title="Vidéo du produit"></iframe>';
    }
    var vim = String(v).match(/vimeo\.com\/(\d+)/);
    if (vim) {
      return '<iframe src="https://player.vimeo.com/video/' + esc(vim[1]) +
        '" allow="fullscreen" allowfullscreen loading="lazy" title="Vidéo du produit"></iframe>';
    }
    return '<video src="' + esc(v) + '" controls playsinline></video>';
  }

  /* V228 : une vidéo ne continue jamais à jouer (ni à parler) quand on quitte la fiche produit, qu'on change
     de page dans la boutique, qu'on passe à un autre onglet ou qu'on met l'application en arrière-plan.
     Vidéos de la boutique : mises en pause. YouTube / Vimeo : le lecteur est rechargé (il s'arrête net). */
  function couperVideos(racine) {
    var zone = racine || document;
    Array.prototype.forEach.call(zone.querySelectorAll("video"), function (v) { try { if (!v.paused) v.pause(); } catch (e) {} });
    Array.prototype.forEach.call(zone.querySelectorAll('iframe[src*="youtube"], iframe[src*="vimeo"]'), function (f) {
      try { var src = f.getAttribute("src"); f.setAttribute("src", "about:blank"); f.setAttribute("src", src); } catch (e) {}
    });
  }

  function rendreFiche() {
    var p = articleDe(ETAT.ficheId);
    if (!p) { aller("boutique"); return; }
    var cat = rayonDe(p.rayon);
    /* V239 : optionDe() renvoie la 1re variante quand rien n'est choisi, donc la variante par défaut n'était
       jamais sélectionnée (aucune pastille active, choix client non visible). On cherche la variante réellement choisie. */
    var o = ETAT.option ? ((p.options || []).filter(function (x) { return x.id === ETAT.option; })[0] || null) : null;
    if (!o && p.options && p.options.length) {
      /* À l'ouverture, sélectionner une variante disponible si possible.
         Les variantes épuisées restent visibles et désactivées dans la liste. */
      var premiereDisponible = (p.options || []).find(function (x) { return !enRupture(p, x.id); });
      ETAT.option = (premiereDisponible || p.options[0]) && (premiereDisponible || p.options[0]).id;
      o = optionDe(p, ETAT.option);
      /* V239 : à l'ouverture, la photo affichée est celle de la variante présélectionnée. */
      var ipOuverture = indexPhotoDe(p, ETAT.option);
      if (ipOuverture >= 0) ETAT.photoIndex = ipOuverture;
    }
    $("#fiche").innerHTML =
      '<button class="btn btn--fantome btn--mini" data-retour type="button">← Retour</button>' +
      blocVisuelFiche(p) +
      '<p class="oeil">' + esc(cat.nom) + '</p>' +
      '<h1 class="fiche__nom">' + esc(p.nom) + '</h1>' +
      '<p class="plomb" style="margin-bottom:0">' + (p.note ? "<i style='color:var(--c-accent)'>★</i> " + String(p.note).replace(".", ",") + " · " + p.nbAvis + " avis" : "Nouveau") + '</p>' +
      '<p class="fiche__prix">' + euros(o ? o.prix : prixDe(p)) + '</p>' +
      '<p class="fiche__desc">' + esc(p.description) + '</p>' +
      '<div class="choix' + ((p.options || []).every(function (x) { return x.prix === (p.options[0] || {}).prix; }) ? ' choix--prix-unique' : '') + '"><span class="etiquette">' + esc(p.options_label || "Variante") + (o && p.options.length > 1 ? ' : <b class="choix__courant">' + esc(o.nom) + '</b>' : '') + '</span><div class="choix__ligne">' +
        p.options.map(function (x) {
          var indisponible = enRupture(p, x.id);
          return '<button class="option' + (indisponible ? ' option--rupture' : '') + '" type="button" data-option="' + esc(x.id) + '" aria-pressed="' +
            (x.id === ETAT.option ? "true" : "false") + '"' + (indisponible ? ' disabled aria-disabled="true"' : '') + '>' + esc(x.nom) + '<span class="option__prix"> · ' + euros(x.prix) + '</span>' + (indisponible ? '<span class="option__epuise"> · Épuisé</span>' : '') + '</button>';
        }).join("") +
      '</div></div>' +
      '<div class="quantite"><span class="etiquette" style="margin:0">Quantité</span>' +
        '<button class="pas" type="button" data-moins ' + (ETAT.quantite <= 1 ? "disabled" : "") + '>−</button>' +
        '<b id="qteVue">' + ETAT.quantite + '</b>' +
        '<button class="pas" type="button" data-plus>+</button></div>' +
      (p.rdv
        ? '<p class="plomb">📅 Prestation sur rendez-vous · ' + esc(window.STVRendezVous ? window.STVRendezVous.libDuree(p.rdv.duree) : p.rdv.duree + " min") + '</p>' +
          '<div class="btn__groupe"><button class="btn btn--accent btn--large" type="button" data-reserver="' + esc(p.id) + '">📅 Réserver un créneau</button></div>'
        : enRupture(p, ETAT.option || (p.options[0] && p.options[0].id))
        ? '<div class="bandeau bandeau--alerte">Cette variante est épuisée. Choisissez une autre disponibilité.</div>' +
          /* V313 : plus de fausse promesse (« Nous vous préviendrons… » sans rien enregistrer) : le bouton ouvre un
             message prêt à envoyer à la boutique, qui préviendra le client elle-même. Sans contact : pas de bouton. */
          (lienEcrireBoutique("x") ? '<button class="btn btn--fantome btn--large" type="button" data-me-prevenir>Demander à être prévenu</button>' +
            '<p class="plomb fiche__prevenir-aide">Un message prêt à envoyer à la boutique s’ouvre : elle vous préviendra du retour en stock.</p>' : '')
        : '<div class="btn__groupe"><button class="btn btn--accent btn--large" type="button" data-ajouter-fiche>Ajouter au panier</button></div>');

    if (enRupture(p, ETAT.option || (p.options[0] && p.options[0].id))) {
      var b = $("[data-me-prevenir]", $("#fiche"));
      if (b) b.addEventListener("click", function () {
        var opt = (p.options || []).filter(function (x) { return x.id === (ETAT.option || (p.options[0] && p.options[0].id)); })[0];
        var autreDispo = (p.options || []).some(function (x) { return !enRupture(p, x.id); });
        var nomV = p.nom + (opt && p.options.length > 1 && autreDispo ? " (" + opt.nom + ")" : "");
        ecrireBoutique("Bonjour, « " + nomV + " » est épuisé sur votre boutique : pouvez-vous me prévenir quand il sera de nouveau disponible ? Merci !");
      });
    }
    var ra = $("[data-retour]", $("#fiche"));
    if (ra) ra.addEventListener("click", function () { aller("boutique"); });
  }

  /* =======================================================
     RENDU — PANIER
     ======================================================= */
  function rendrePanier() {
    var host = $("#panierContenu");
    if (!ETAT.panier.length) {
      host.innerHTML = '<div class="vide"><p class="vide__ico">🛍️</p><p>Votre panier est vide.</p></div>' +
        '<button class="btn btn--accent btn--large" type="button" data-aller="boutique">Découvrir la boutique</button>';
      return;
    }
    var sous = totalPanier();
    var f = frais(sous);
    var l = livraison();
    var manque = l.minimum - sous;

    host.innerHTML =
      (manque > 0
        ? '<div class="bandeau bandeau--accent">Encore ' + euros(manque) + " pour atteindre le minimum de commande (" + euros(l.minimum) + ").</div>"
        : ((l.frais <= 0 || (l.seuil > 0 && sous >= l.seuil))
          ? '<div class="bandeau bandeau--ok">Livraison offerte 🎁</div>'
          : (l.seuil <= 0 ? "" : '<div class="bandeau">Plus que ' + euros(l.seuil - sous) + " pour la livraison offerte.</div>"))) +
      '<div class="cmd-grille"><div class="cmd-col cmd-col--infos">' +
      ETAT.panier.map(function (x, i) {
        var p = articleDe(x.id);
        if (!p) return "";
        var o = optionDe(p, x.option);
        return '<div class="ligne">' +
          '<span class="ligne__ico">' + esc(p.emoji) + '</span>' +
          '<span><span class="ligne__nom">' + esc(p.nom) + '</span>' +
          '<span class="ligne__meta">' + esc(o ? o.nom : "") + ' · ' + euros((o ? o.prix : prixDe(p)) * x.qte) + '</span></span>' +
          '<span class="ligne__cote">' +
            '<span class="quantite" style="margin:0;gap:6px">' +
              '<button class="pas" style="width:30px;height:30px;font-size:16px" type="button" data-qte-moins="' + i + '">−</button>' +
              '<b style="min-width:16px;text-align:center">' + x.qte + '</b>' +
              '<button class="pas" style="width:30px;height:30px;font-size:16px" type="button" data-qte-plus="' + i + '">+</button>' +
            '</span>' +
            '<button class="ligne__retirer" type="button" data-ligne-retirer="' + i + '">Retirer</button>' +
          '</span>' +
        '</div>';
      }).join("") +
      '</div><div class="cmd-col cmd-col--recap">' +
      '<div class="totaux">' +
        '<div class="total-ligne"><span>Sous-total</span><b>' + euros(sous) + '</b></div>' +
        '<div class="total-ligne"><span>Livraison</span><b>' + (f === 0 ? "Offerte" : euros(f)) + '</b></div>' +
        '<div class="total-ligne total-ligne--grand"><span>Total</span><b>' + euros(sous + f) + '</b></div>' +
      '</div>' +
      '<button class="btn btn--accent btn--large" style="margin-top:14px" type="button" data-aller="commander"' +
        (manque > 0 ? " disabled" : "") + '>' +
        (manque > 0 ? "Minimum non atteint" : "Passer commande") + '</button>' +
      '</div></div>';
  }

  /* =======================================================
     RENDU — COMMANDER (coordonnées)
     ======================================================= */
  /* Capture ce que le client a tapé AVANT de redessiner le
     formulaire. Sans ça, chaque clic sur un mode, un moyen de
     paiement ou un canal effaçait la saisie : c'était le défaut
     le plus agaçant du tunnel de commande. */
  function capturerSaisie() {
    var champs = {
      nom: "cNom", telephone: "cTel", adresse: "cAdr",
      codePostal: "cCp", ville: "cVille", note: "cNote"
    };
    var p = ETAT.profil || {};
    Object.keys(champs).forEach(function (cle) {
      var el = document.getElementById(champs[cle]);
      if (el && typeof el.value === "string") p[cle] = el.value;
    });
    var creneau = document.getElementById("cCreneau");
    if (creneau) ETAT.creneau = creneau.value;
    var parrain = document.getElementById("cParrain");
    if (parrain) ETAT.codeParrain = parrain.value.trim().toUpperCase();
    var wa = document.getElementById("cWhatsApp");
    if (wa) ETAT.numWhatsApp = wa.value.trim();
    var tgi = document.getElementById("cTelegram");
    if (tgi) ETAT.idTelegram = tgi.value.trim();
    var m = ETAT.metier, ids = { destinataire: "mDest", tel: "mDestTel", message: "mMsg", date: "mDate", allergies: "mAllergies", perso: "mPerso" };
    Object.keys(ids).forEach(function (k) { var el = document.getElementById(ids[k]); if (el && typeof el.value === "string") m[k] = el.value; });
    var off = document.getElementById("mOffrir"); if (off) m.offrir = !!off.checked;
    ETAT.profil = p;
    return p;
  }

  /* =======================================================
     MESSAGE D'ACCUEIL
     À l'ouverture, un panneau propose d'installer la boutique
     sur l'écran d'accueil : plus besoin de repasser par une
     application à la prochaine commande. Le commerçant
     l'active dans ses Réglages, et choisit les canaux cités.
     Il ne revient plus une fois fermé.
     ======================================================= */
  var CLE_ACCUEIL_VU = "corner69.accueil.v3.vu";

  function accueilReglages() {
    var r = (ETAT.reglages && ETAT.reglages.accueil) || null;
    if (!r && !API.central) {
      try {
        var reg = JSON.parse(localStorage.getItem("corner69.reglages.demo")) || {};
        r = reg.accueil || null;
      } catch (e) { r = null; }
    }
    r = r || {};
    /* Une ancienne configuration partielle ne doit pas désactiver
       silencieusement le panneau : seul actif:false le désactive. */
    return {
      actif: r.actif !== false,
      telegram: r.telegram !== false,
      potato: r.potato !== undefined ? !!r.potato : !!r.pota,
      snapchat: !!r.snapchat, whatsapp: !!r.whatsapp, tiktok: !!r.tiktok,
      delai: r.delai === undefined ? 3 : r.delai,
      titre: r.titre || "Ajouter à l’écran d’accueil",
      commentaire: r.commentaire || "Installez la boutique sur votre écran d’accueil pour y accéder en un clic, afin d’y accéder rapidement et de l’ouvrir directement depuis votre écran d’accueil.",
      bouton: r.bouton || "J’ai compris", style: r.style || "theme", taille: r.taille || "standard", cadre: r.cadre || "round",
      fond: r.fond || (getComputedStyle(document.documentElement).getPropertyValue("--c-carte").trim() || "#15141b"), bordure: r.bordure || (getComputedStyle(document.documentElement).getPropertyValue("--c-bordure").trim() || "#45404b"), accent: r.accent || (getComputedStyle(document.documentElement).getPropertyValue("--c-accent").trim() || "#b8ff45"), icone: r.icone || "＋",
      duree: r.duree || "0", frequence: r.frequence || "once"
    };
  }

  function contexteTelegramActif() {
    /* Le script Telegram définit aussi un objet WebApp dans certains
       navigateurs ordinaires. La présence de l'objet ne suffit pas :
       initData est injecté lorsque la page est réellement ouverte
       dans une Mini App Telegram. */
    return !!(tg && typeof tg.initData === "string" && tg.initData.length > 0);
  }
  /* Un lien ouvert dans le navigateur intégré Telegram n'est pas une Mini App :
     il ne peut pas installer la PWA directement et ne doit pas recevoir la fenêtre
     promotionnelle « Ajouter à l'écran d'accueil ». */
  function navigateurTelegramIntegre() {
    var ua = navigator.userAgent || "";
    return !!(window.TelegramWebviewProxy || window.TelegramWebviewProxyProto) || /Telegram/i.test(ua);
  }

  function surIOS() {
    var ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && Number(navigator.maxTouchPoints) > 1);
  }

  function surTelephone() {
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && Number(navigator.maxTouchPoints) > 1);
  }

  function phraseCanaux(a) {
    var l = [];
    if (a.snapchat) l.push("Snapchat");
    if (a.whatsapp) l.push("WhatsApp");
    if (a.potato !== undefined ? a.potato : a.pota) l.push("Potato");
    if (a.tiktok) l.push("TikTok");
    if (a.telegram) l.push("Telegram");
    if (!l.length) return "";
    if (l.length === 1) return "Plus besoin de rouvrir " + l[0] + " pour nous retrouver.";
    return "Plus besoin de rouvrir " + l.slice(0, -1).join(", ") + " ou " + l[l.length - 1] + " pour nous retrouver.";
  }

  /* Le nom du commerce vient des Réglages : « SHOPTAVITRINE » aujourd'hui,
     le nom du prochain client demain. Jamais écrit en dur. */
  function nomBoutique() {
    var r = ETAT.reglages || {};
    return r.nom || nomEnregistre() || (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.nom) || "la boutique";
  }
  /* Nom saisi à la création de la boutique (plateforme). Sur une vraie boutique, il remplace
     la marque ShopTavitrine quand le commerçant n'a pas encore rempli le nom dans ses Réglages. */
  function nomEnregistre() {
    var T = window.CORNER69_TENANT;
    return T && !T.localDemo && T.slug && typeof T.nom === "string" ? T.nom.trim() : "";
  }
  /* V220 : logo de la boutique (image du préchargeur réglée par le commerçant), pour l'icône installée et la fenêtre d'installation. */
  function logoBoutique() {
    var T = window.CORNER69_TENANT;
    var u = T && !T.localDemo && T.prechargeur && T.prechargeur.image && T.prechargeur.image.url;
    return typeof u === "string" && /^https:\/\/[a-z0-9.-]+\/[^\s"'<>]{1,400}$/i.test(u) ? u : "";
  }
  /* Nom affiché dans l'en-tête : Réglages → nom de la boutique → marque (démo uniquement). */
  function nomEnTete() {
    var r = ETAT.reglages || {};
    return String(r.nom || "").trim() || nomEnregistre() || "ShopTavitrine";
  }

  function proposerAccueil() {
    var a = accueilReglages();
    if (!a.actif) return;
    /* Ne pas afficher dans Telegram, où l'application est déjà intégrée. */
    if (contexteTelegramActif() || navigateurTelegramIntegre()) return;
    /* Ne pas proposer l'installation si la boutique est déjà installée. */
    var dejaInstallee = navigator.standalone === true ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    if (dejaInstallee || !surTelephone()) return;
    var frequence = a.frequence || "once", cleJour = "corner69.accueil.jour";
    if (frequence === "session" && sessionStorage.getItem("corner69.accueil.session")) return;
    if (frequence === "day" && localStorage.getItem(cleJour) === new Date().toISOString().slice(0,10)) return;
    if (frequence === "once" && lire(CLE_ACCUEIL_VU, false)) return;

    var delai = Math.max(0, Math.min(30, Number(a.delai === undefined ? 3 : a.delai) || 0)) * 1000;
    window.setTimeout(function () {
      if ((frequence === "once" && lire(CLE_ACCUEIL_VU, false)) || document.getElementById("accueilInvite")) return;
      var z = document.createElement("div");
      z.className = "accueil-invite";
      z.id = "accueilInvite";
      z.setAttribute("role", "dialog");
      z.setAttribute("aria-modal", "true");
      z.setAttribute("aria-labelledby", "accueilInviteTitre");
      var ios = surIOS();
      var nom = nomBoutique();
      /* V220 : fenêtre d'installation repensée — logo de la boutique, avantages concrets (dont les notifications de suivi),
         étapes illustrées avec les vrais pictogrammes de Safari, bouton toujours visible en bas. */
      var logo = logoBoutique();
      var android = !ios && window.STVPwa && window.STVPwa.peutInstaller && window.STVPwa.peutInstaller();
      var icoPartage = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      var icoAjout = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      var icoMenu = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="19" r="1.8" fill="currentColor"/></svg>';
      /* Le panneau d'installation est distinct du guide de gestion. Dans les webviews
         iOS (Telegram, Instagram, Snapchat, TikTok, Facebook), il faut d'abord ouvrir Safari. */
      var uaInstallation = navigator.userAgent || "";
      var navigateurIntegreIOS = ios && (!!(window.TelegramWebviewProxy || window.TelegramWebviewProxyProto) || /Telegram|Instagram|Snapchat|TikTok|FBAN|FBAV|Messenger|ChatGPT|GSA|LinkedInApp/i.test(uaInstallation) || !/Safari/i.test(uaInstallation));
      var etapes = android ? "" : ios
        ? (navigateurIntegreIOS
          ? '<li><i>' + icoMenu + '</i><span>1. Touchez la <b>boussole en bas à droite</b> pour ouvrir cette page dans Safari.</span></li>' +
            '<li><i>' + icoPartage + '</i><span>2. Dans Safari, touchez <b>Partager</b>.</span></li>' +
            '<li><i>' + icoAjout + '</i><span>3. Choisissez <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</span></li>'
          : '<li><i>' + icoPartage + '</i><span>1. Touchez <b>Partager</b> dans Safari (ou <b>•••</b> puis Partager).</span></li>' +
            '<li><i>' + icoAjout + '</i><span>2. Choisissez <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</span></li>')
        : '<li><i>' + icoMenu + '</i><span>Ouvrez le <b>menu</b> du navigateur</span></li>' +
          '<li><i>' + icoAjout + '</i><span>Touchez <b>Ajouter à l’écran d’accueil</b></span></li>';
      var avantages = [];
      if (fonctionBoutique("notifications") !== false) avantages.push(["🔔", "Le suivi de vos commandes en notification", "cloche"]);
      avantages.push(["⚡", "La boutique en un geste, sans chercher le lien"]);
      var perso = String(a.commentaire || "").trim();
      if (perso && perso.indexOf("Installez la boutique sur votre écran d’accueil pour y accéder en un clic") !== 0) avantages.push(["💬", perso]);
      if (phraseCanaux(a)) avantages.push(["✈️", phraseCanaux(a), "telegram"]);
      z.classList.add("accueil-invite--v220", "accueil-invite--" + (a.style || "theme"), "accueil-invite--" + (a.taille || "standard"), "accueil-invite--" + (a.cadre || "round"));
      z.style.setProperty("--accueil-fond", a.fond || "#15141b");
      z.style.setProperty("--accueil-bordure", a.bordure || "#c69a50");
      z.style.setProperty("--accueil-accent", a.accent || "#e9a83b");
      z.innerHTML =
        '<div class="accueil-invite__boite">' +
          '<button class="accueil-invite__fermer" type="button" data-accueil-ok aria-label="Fermer">×</button>' +
          '<div class="ai-tete">' +
            (logo ? '<img class="ai-logo" src="' + esc(logo) + '" alt="" referrerpolicy="no-referrer">' : '<div class="ai-logo ai-logo--txt" aria-hidden="true">' + esc(a.icone) + '</div>') +
            '<div><p class="ai-nom">' + esc(nom) + '</p><p class="ai-sous">Gratuit · rien à télécharger</p></div>' +
          '</div>' +
          '<p class="accueil-invite__titre" id="accueilInviteTitre">' + esc(a.titre) + '</p>' +
          '<ul class="ai-plus">' + avantages.map(function (v) { return '<li><span aria-hidden="true"' + (v[2] ? ' data-ico-perso="' + v[2] + '"' : '') + '>' + v[0] + '</span>' + esc(v[1]) + '</li>'; }).join("") + '</ul>' +
          (etapes ? '<p class="ai-comment">' + (navigateurIntegreIOS ? "D’abord, ouvrez Safari :" : ios ? "Sur iPhone, en 2 gestes :" : "En 2 gestes :") + '</p><ol class="ai-etapes">' + etapes + '</ol>' : '') +
          '<div class="ai-actions">' +
            (android
              ? '<button class="btn btn--accent accueil-invite__ok" type="button" data-accueil-installer>Installer maintenant</button><button class="btn btn--fantome ai-plus-tard" type="button" data-accueil-ok>Plus tard</button>'
              : '<button class="btn btn--accent accueil-invite__ok" type="button" data-accueil-ok>' + esc(a.bouton) + '</button>') +
          '</div>' +
        '</div>';
      var inst = z.querySelector("[data-accueil-installer]");
      if (inst) inst.addEventListener("click", function () {
        window.STVPwa.installer().then(function (r) { if (r === "installee") dire("Boutique ajoutée à votre écran d’accueil.", "ok"); });
        z.classList.remove("ouverte"); setTimeout(function () { if (z.isConnected) z.remove(); }, 260);
        ecrire(CLE_ACCUEIL_VU, true);
      });
      document.body.appendChild(z);
      if (frequence === "once") ecrire(CLE_ACCUEIL_VU, true);
      if (frequence === "session") { try { sessionStorage.setItem("corner69.accueil.session", "1"); } catch (x) {} }
      if (frequence === "day") { try { localStorage.setItem(cleJour, new Date().toISOString().slice(0,10)); } catch (x) {} }
      requestAnimationFrame(function () { z.classList.add("ouverte"); });
      var duree = Math.max(0, Math.min(60, Number(a.duree) || 0));
      if (duree > 0) window.setTimeout(function(){
        if (z.isConnected) { z.classList.remove("ouverte"); window.setTimeout(function(){ if(z.isConnected)z.remove(); },260); }
      }, duree * 1000);
    }, delai);
  }

  /* =======================================================
     COPIER
     Sur iPhone, navigator.clipboard refuse hors d'un geste
     direct, et la promesse échoue en silence : le bouton
     semblait mort. On essaie, puis on se rabat sur une
     sélection du texte, qui marche partout.
     ======================================================= */
  function copierTexte(texte) {
    var t = String(texte || "");
    if (!t) return;

    function repli() {
      /* On sélectionne le texte : l'utilisateur n'a plus qu'à
         appuyer longuement pour copier. C'est le seul moyen
         fiable dans un WebView. */
      try {
        var el = document.querySelector('[data-copie="' + t + '"]');
        if (el && window.getSelection) {
          var plage = document.createRange();
          plage.selectNodeContents(el);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(plage);
        }
      } catch (e) {}
      dire("Texte sélectionné : appuyez longuement pour copier.", "");
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () {
        dire("Code copié", "ok");
      }).catch(function () {
        repli();
      });
      return;
    }
    repli();
  }

  /* =======================================================
     NOTIFICATIONS
     Tout est écrit dès maintenant. En démonstration, ce qui
     peut partir sans serveur part (WhatsApp s'ouvre, Telegram
     s'ouvre). Le jour où Supabase est branché, la fonction
     notify prend le relais : rien à réécrire, juste brancher.
     ======================================================= */
  function canalDuClient(c) {
    return (c && (c.contact || ETAT.contactClient)) || "";
  }

  /* Le message qui part au commerçant, à la confirmation. */
  function notifierCommerçant(c, resume) {
    var canaux = canauxVendeur();
    if (!canaux.length) return;

    /* En ligne : la fonction notify fait le travail, côté serveur. */
    if (API.enLigne && API.notifierCommande) {
      API.notifierCommande(c, resume).catch(function () {
        /* Un échec d'envoi ne doit jamais faire échouer la commande. */
      });
      return;
    }

    /* Hors ligne : rien ne part tout seul. Le client dispose du bouton
       WhatsApp visible sur l'écran de confirmation. */
  }

  /* Le message qui part au client, sur le canal qu'il a choisi. */
  function notifierClientCommande(c, resume) {
    if (!API.enLigne) return;
    var canal = canalDuClient(c);
    var cible = (canal === "whatsapp")
      ? (ETAT.numWhatsApp || c.client_tel || "")
      : (ETAT.idTelegram || (utilisateurTelegram() ? utilisateurTelegram().id : ""));
    if (!cible) return;
    if (API.notifierClient) API.notifierClient(c, cible, resume, canal).catch(function () {});
  }

  /* =======================================================
     AUTOCOMPLÉTION D'ADRESSE
     La Base Adresse Nationale, celle de l'État, est gratuite,
     publique et sans clé : api-adresse.data.gouv.fr. On
     interroge au fil de la frappe, avec un délai pour ne pas
     marteler le serveur, et on remplit le code postal et la
     ville quand le client choisit une proposition.
     ======================================================= */
  var minuteurAdresse = null;

  function chercherAdresse(q) {
    if (!q || q.length < 3) return Promise.resolve([]);
    var url = "https://api-adresse.data.gouv.fr/search/?limit=5&q=" + encodeURIComponent(q);
    return fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      return (d && d.features) ? d.features : [];
    }).catch(function () {
      /* API injoignable : on rend la main, le champ reste normal. */
      return [];
    });
  }

  function proposerAdresses(liste) {
    var zone = document.getElementById("suggestionsAdresse");
    if (!zone) return;
    if (!liste.length) { zone.hidden = true; zone.innerHTML = ""; return; }
    zone.hidden = false;
    zone.innerHTML = liste.map(function (f) {
      var p = f.properties || {};
      return '<button type="button" class="suggestion" ' +
        'data-rue="' + esc(p.name || "") + '" ' +
        'data-cp="' + esc(p.postcode || "") + '" ' +
        'data-ville="' + esc(p.city || "") + '">' +
        '<b>' + esc(p.label || "") + '</b>' +
      '</button>';
    }).join("");
  }

  function brancherAdresse() {
    var champ = document.getElementById("cAdr");
    if (!champ) return;
    champ.setAttribute("autocomplete", "off");
    champ.addEventListener("input", function () {
      var q = champ.value;
      capturerSaisie();
      if (minuteurAdresse) clearTimeout(minuteurAdresse);
      if (q.trim().length < 3) { proposerAdresses([]); return; }
      minuteurAdresse = setTimeout(function () {
        chercherAdresse(q).then(proposerAdresses);
      }, 280);
    });
  }

  /* =======================================================
     V171 — RENDEZ-VOUS (métiers de service)
     Prestation → jour → créneau libre → coordonnées → confirmation.
     En ligne, le serveur décide (créneaux, capacité, délais) ; en démo, STVRendezVous calcule sur l'appareil.
     ======================================================= */
  function confRdv() { return window.STVRendezVous ? window.STVRendezVous.conf(ETAT.reglages || {}) : { actif: false }; }
  var RDV = {
    creneaux: function (p, jour) { return API.enLigne ? API.creneaux(p.id, jour) : window.STVRendezVous.DEMO.creneaux(ETAT.reglages || {}, p, jour); },
    reserver: function (p, jour, heure, c) {
      return API.enLigne ? API.reserver({ prestation: p.id, jour: jour, heure: heure, nom: c.nom, telephone: c.tel, contact: c.contact_canal, contactValeur: c.contact_valeur, note: c.note })
        : window.STVRendezVous.DEMO.reserver(ETAT.reglages || {}, p, jour, heure, c);
    },
    suivre: function (ref, jeton) { return API.enLigne ? API.suivreRdv(ref, jeton) : window.STVRendezVous.DEMO.suivre(ref, jeton); },
    annuler: function (ref, jeton) { return API.enLigne ? API.annulerRdv(ref, jeton) : window.STVRendezVous.DEMO.annuler(ETAT.reglages || {}, ref, jeton); }
  };
  function ouvrirRdv(id) {
    ETAT.rdv = { prestationId: id, jour: "", heure: "", creneaux: null, chargement: false, resultat: null };
    aller("rdv");
  }
  function capturerRdv() {
    var r = ETAT.rdv || (ETAT.rdv = {});
    ["rNom", "rTel", "rNote"].forEach(function (k) { var el = document.getElementById(k); if (el) r[k] = el.value; });
    var tgi = document.getElementById("cTelegram"); if (tgi) ETAT.idTelegram = tgi.value.trim();
  }
  function chargerCreneaux() {
    var r = ETAT.rdv, p = articleDe(r.prestationId);
    if (!p || !r.jour) { rendreRdv(); return; }
    r.chargement = true; r.creneaux = null; r.erreur = ""; rendreRdv();
    var demande = r.jour;
    RDV.creneaux(p, demande).then(function (d) {
      if (ETAT.rdv.jour !== demande) return;
      ETAT.rdv.creneaux = (d && d.creneaux) || []; ETAT.rdv.chargement = false; rendreRdv();
    }).catch(function (e) { ETAT.rdv.chargement = false; ETAT.rdv.creneaux = []; ETAT.rdv.erreur = e.message || "Créneaux indisponibles."; rendreRdv(); });
  }
  function mesRdvHtml() {
    var R = window.STVRendezVous;
    if (!R || !R.mes().length) return "";
    return '<div class="info-bloc" style="margin-top:18px"><h3>📅 Mes rendez-vous</h3><div id="mesRdvListe"><p class="plomb">Chargement…</p></div></div>';
  }
  var LIB_STATUT_RDV = { demande: "⏳ En attente de confirmation par la boutique", confirmee: "✅ Confirmé", annulee: "❌ Annulé", terminee: "✔️ Terminé", absent: "Absent" };
  function remplirMesRdv() {
    var R = window.STVRendezVous, zone = document.getElementById("mesRdvListe");
    if (!R || !zone) return;
    var c = confRdv(), mes = R.mes();
    Promise.all(mes.map(function (m) { return RDV.suivre(m.ref, m.jeton).then(function (d) { return Object.assign({ jeton: m.jeton }, d.rdv); }).catch(function () { return null; }); }))
      .then(function (l) {
        l = l.filter(Boolean).sort(function (a, b) { return String(b.debut).localeCompare(String(a.debut)); });
        var z = document.getElementById("mesRdvListe"); if (!z) return;
        z.innerHTML = l.length ? l.map(function (b) {
          var p = b.prestation || {}, peut = R.annulable(c, b);
          return '<div class="rdv-carte" data-mon-rdv="' + esc(b.ref) + '" style="border:1px solid var(--c-bordure);border-radius:12px;padding:11px;margin-bottom:9px">' +
            '<b>' + esc(p.nom || "Rendez-vous") + '</b><br><span>' + esc(R.quand(b.debut)) + '</span><br>' +
            '<small>' + esc(LIB_STATUT_RDV[b.statut] || b.statut) + ' · réf. ' + esc(b.ref) + '</small>' +
            (peut ? '<div style="margin-top:8px"><button class="btn btn--fantome btn--mini" type="button" data-rdv-annuler="' + esc(b.ref) + '">Annuler ce rendez-vous</button></div>'
              : (b.statut === "demande" || b.statut === "confirmee") && c.annulation_client === false ? '<p class="plomb" style="font-size:12px;margin:6px 0 0">Pour annuler, contactez la boutique.</p>'
              : (b.statut === "demande" || b.statut === "confirmee") ? '<p class="plomb" style="font-size:12px;margin:6px 0 0">Le délai d’annulation en ligne (' + c.annulation_heures + ' h avant) est passé : contactez la boutique.</p>' : '') +
            '</div>';
        }).join("") : '<p class="plomb">Aucun rendez-vous retrouvé sur ce téléphone.</p>';
      });
  }
  function annulerRdv(ref) {
    var R = window.STVRendezVous, m = R.mes().filter(function (x) { return x.ref === ref; })[0];
    if (!m) return;
    RDV.annuler(ref, m.jeton).then(function () { dire("Rendez-vous annulé. Le créneau est libéré.", "ok"); remplirMesRdv(); })
      .catch(function (e) { dire(e.message || "Annulation impossible.", "ko"); });
  }
  function confirmerRdv() {
    capturerRdv();
    var r = ETAT.rdv, p = articleDe(r.prestationId), nom = String(r.rNom || "").trim(), tel = String(r.rTel || "").trim();
    if (!r.jour || !r.heure) { dire("Choisissez un jour et un créneau.", "ko"); return; }
    if (nom.length < 2) { dire("Indiquez votre nom pour continuer.", "ko"); var f0 = document.getElementById("rNom"); if (f0) f0.focus(); return; }
    if (tel.replace(/\D/g, "").length < 9) { dire("Indiquez un téléphone valide.", "ko"); return; }
    var canal = ETAT.contactClient || "";
    if (canauxContact().length && !canal) { dire("Choisissez comment vous souhaitez être recontacté.", "ko"); return; }
    if (canal === "telegram" && !utilisateurTelegram() && !/^[1-9][0-9]{4,19}$/.test(ETAT.idTelegram || "")) { dire("Indiquez votre ID Telegram numérique (pas votre @pseudo).", "ko"); return; }
    var valeur = canal === "telegram" ? (utilisateurTelegram() ? String(utilisateurTelegram().id) : ETAT.idTelegram) : (canal ? tel : "");
    ETAT.profil = Object.assign({}, ETAT.profil || {}, { nom: nom, telephone: tel, contact: canal }); ecrire(CLE.profil, ETAT.profil);
    var b = $("[data-rdv-confirmer]"); if (b) { b.disabled = true; b.textContent = "Réservation…"; }
    RDV.reserver(p, r.jour, r.heure, { nom: nom, tel: tel, contact_canal: canal, contact_valeur: valeur, note: String(r.rNote || "").trim() })
      .then(function (d) {
        window.STVRendezVous.garder(d.ref, d.jeton);
        ETAT.rdv.resultat = d; rendreRdv(); window.scrollTo({ top: 0, behavior: "smooth" });
      })
      .catch(function (e) {
        if (b) { b.disabled = false; b.textContent = "Confirmer le rendez-vous"; }
        dire(e.message || "Réservation impossible.", "ko");
        if (/pris/.test(e.message || "")) { ETAT.rdv.heure = ""; chargerCreneaux(); }
      });
  }
  function rendreRdv() {
    var host = document.getElementById("rdvContenu"), R = window.STVRendezVous;
    if (!host || !R) return;
    var r = ETAT.rdv || (ETAT.rdv = { prestationId: "" }), c = confRdv(), p = r.prestationId ? articleDe(r.prestationId) : null;
    var prestations = (ETAT.produits || []).filter(function (x) { return x.rdv && !enRupture(x); });
    if (r.resultat) {
      var d = r.resultat, pr = d.prestation || {}, blob = "data:text/calendar;charset=utf-8," + encodeURIComponent(R.ics(d, (ETAT.reglages && ETAT.reglages.nom) || ""));
      host.innerHTML = '<div class="bandeau" style="margin-bottom:14px"><b>' + (d.statut === "demande" ? "⏳ Demande envoyée" : "✅ Rendez-vous confirmé") + '</b><br>' +
          (d.statut === "demande" ? "La boutique doit encore valider votre demande : vous serez prévenu." : "Votre créneau est réservé.") + '</div>' +
        '<div class="info-bloc"><h3>' + esc(pr.nom || "") + '</h3><p>' + esc(R.quand(d.debut)) + '</p><p class="plomb">Durée : ' + esc(R.libDuree(pr.duree)) + ' · ' + euros(pr.prix) + ' · règlement sur place</p>' +
        '<p class="plomb">Référence : <b>' + esc(d.ref) + '</b></p>' +
        '<a class="btn btn--fantome" download="rendez-vous.ics" href="' + blob + '" data-rdv-ics>📆 Ajouter à mon agenda</a></div>' +
        '<button class="btn btn--fantome" type="button" data-rdv-autre style="margin-top:12px">Prendre un autre rendez-vous</button>' + mesRdvHtml();
      remplirMesRdv(); return;
    }
    if (!c.actif) {
      host.innerHTML = '<div class="vide"><p class="vide__ico">📅</p><p>La prise de rendez-vous en ligne n’est pas ouverte pour le moment. Contactez la boutique.</p></div>' + mesRdvHtml();
      remplirMesRdv(); return;
    }
    if (!p) {
      host.innerHTML = (prestations.length ? '<p class="plomb">Choisissez une prestation :</p>' + prestations.map(function (x) {
        return '<button class="moyen" type="button" data-reserver="' + esc(x.id) + '"><span class="moyen__ico">📅</span><span class="moyen__txt"><b>' + esc(x.nom) + '</b><small>' + esc(R.libDuree(x.rdv.duree)) + ' · ' + euros(prixDe(x)) + '</small></span></button>';
      }).join("") : '<p class="plomb">Aucune prestation réservable pour le moment.</p>') + mesRdvHtml();
      remplirMesRdv(); return;
    }
    var jours = R.jours(c);
    var h = '<div class="info-bloc"><h3>' + esc(p.nom) + '</h3><p class="plomb">' + esc(R.libDuree(p.rdv.duree)) + ' · ' + euros(prixDe(p)) + ' · règlement sur place</p></div>' +
      '<span class="etiquette">1. Choisissez un jour</span><div class="rdv-jours" style="display:flex;gap:8px;overflow-x:auto;padding:4px 0 10px">' +
      jours.map(function (j) {
        return '<button class="option" type="button" data-rdv-jour="' + j.jour + '" aria-pressed="' + (j.jour === r.jour ? "true" : "false") + '"' + (j.ouvert ? "" : " disabled") +
          ' style="flex:0 0 auto' + (j.ouvert ? "" : ";opacity:.45") + '">' + esc(j.libelle) + (j.ouvert ? "" : " · fermé") + '</button>';
      }).join("") + '</div>';
    if (r.jour) {
      h += '<span class="etiquette">2. Choisissez un créneau</span>';
      if (r.chargement) h += '<p class="plomb">Recherche des créneaux libres…</p>';
      else if (r.erreur) h += '<div class="bandeau bandeau--alerte">' + esc(r.erreur) + '</div>';
      else if (r.creneaux && !r.creneaux.length) h += '<p class="plomb">Plus aucun créneau libre ce jour-là. Essayez un autre jour.</p>';
      else if (r.creneaux) h += '<div class="rdv-heures" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px">' + r.creneaux.map(function (x) {
        return '<button class="option" type="button" data-rdv-heure="' + x + '" aria-pressed="' + (x === r.heure ? "true" : "false") + '">' + x + '</button>';
      }).join("") + '</div>';
    }
    if (r.jour && r.heure) {
      var pf = ETAT.profil || {};
      h += '<div id="rdvForm"><span class="etiquette">3. Vos coordonnées</span>' +
        '<div class="bloc-champ"><label class="etiquette" for="rNom">Nom</label><input class="champ" id="rNom" autocomplete="name" value="' + esc(r.rNom !== undefined ? r.rNom : pf.nom || "") + '" placeholder="Prénom et nom"></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="rTel">Téléphone</label><input class="champ" id="rTel" type="tel" autocomplete="tel" value="' + esc(r.rTel !== undefined ? r.rTel : pf.telephone || "") + '" placeholder="06 12 34 56 78"></div>' +
        '<div class="bloc-champ"><label class="etiquette" for="rNote">Précision pour la boutique (optionnel)</label><textarea class="champ" id="rNote" rows="2" maxlength="400" placeholder="Première visite, cheveux longs…">' + esc(r.rNote || "") + '</textarea></div>' +
        blocContactClient("Comment souhaitez-vous être prévenu ?") +
        '<div class="bandeau" style="margin-bottom:12px">📅 ' + esc(R.quand(r.jour + "T" + r.heure + ":00")) + ' · ' + esc(p.nom) + (c.confirmation === "manuelle" ? '<br><small>La boutique confirmera votre demande.</small>' : '') + '</div>' +
        '<button class="btn btn--accent btn--large" type="button" data-rdv-confirmer>Confirmer le rendez-vous</button>' +
        (c.annulation_client ? '<p class="plomb" style="font-size:12px;text-align:center;margin-top:10px">Annulation en ligne possible jusqu’à ' + c.annulation_heures + ' h avant.</p>' : '') + '</div>';
    }
    host.innerHTML = '<button class="btn btn--fantome btn--mini" type="button" data-rdv-autre>← Prestations</button>' + h + mesRdvHtml();
    remplirMesRdv();
  }

  /* =======================================================
     V172 — VÉRIFICATION D'IDENTITÉ DES NOUVEAUX CLIENTS
     Pièce d'identité + selfie vidéo envoyés directement à la boutique (WhatsApp / Telegram) :
     rien n'est déposé sur la plateforme.
     ======================================================= */
  function verifReglage() {
    var v = ETAT.reglages && ETAT.reglages.verification_clients;
    return v && v.actif === true ? v : null;
  }
  function contactBoutique(cle) {
    var l = (ETAT.reglages && Array.isArray(ETAT.reglages.contact)) ? ETAT.reglages.contact : [];
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].cle === cle && l[i].valeur) return String(l[i].valeur);
    return "";
  }
  function noticeVerification() {
    if (!verifReglage()) return "";
    if (verifDansBoutique()) return '<div class="bandeau" style="margin-bottom:13px">🪪 <b>Première commande dans cette boutique ?</b> Juste après, vous prendrez une photo de votre pièce d’identité et un selfie vidéo de quelques secondes, directement depuis cette page. Les clients déjà vérifiés n’ont rien à refaire.</div>';
    return '<div class="bandeau" style="margin-bottom:13px">🪪 <b>Première commande dans cette boutique ?</b> Elle vous demandera une photo de votre pièce d’identité et un court selfie vidéo, ' +
      'à lui envoyer sur ' + (verifReglage().canaux || ["whatsapp"]).map(function (c) { return c === "bot" ? "son bot Telegram" : c === "telegram" ? "Telegram" : "WhatsApp"; }).join(" ou ") + '. Les clients déjà vérifiés n’ont rien à refaire.</div>';
  }
  function blocVerificationClient(c) {
    if (!c || !c.verification) return "";
    if (c.verification === "verifiee") return '<p class="plomb">🪪 Identité vérifiée par la boutique ✓</p>';
    if (c.verification === "refusee") return '<div class="bandeau bandeau--alerte">🪪 La boutique n’a pas pu vérifier votre identité : la commande est annulée. Contactez-la pour en savoir plus.</div>';
    if (c.verification !== "a_faire") return "";
    var v = verifReglage() || { texte: "", canaux: ["whatsapp"] }, nomB = (ETAT.reglages && ETAT.reglages.nom) || "la boutique";
    var texte = String(v.texte || "Je suis {nom}. Je commande chez {boutique}, commande {ref}.")
      .replace(/\{nom\}/g, c.client_nom || "").replace(/\{ref\}/g, c.ref || "").replace(/\{boutique\}/g, nomB);
    if (verifDansBoutique() && c.ref && c.jeton) return blocVerificationBoutique(c, texte, boutonsVerifCanaux(c, v));
    return blocVerificationCanaux(c, texte, boutonsVerifCanaux(c, v));
  }
  function boutonsVerifCanaux(c, v) {
    var msg = "Bonjour, voici ma vérification d’identité pour la commande " + (c.ref || "") + " : une photo de ma pièce d’identité et mon selfie vidéo.";
    /* V183 : un bouton par canal choisi par le commerçant, avec le bon lien (numéro français → international). */
    var ico = function (n) { return window.STVIcones ? window.STVIcones.pastille(n) : ""; };
    return (v.canaux || ["whatsapp"]).map(function (canal) {

      /* V211 : vérification guidée dans le bot de la boutique (il demande la vidéo puis la pièce d'identité). */
      if (canal === "bot") {
        var T = window.CORNER69_TENANT || {}, bot = String(T.telegram_bot || "").replace(/^@/, ""), slug = String(T.slug || "");
        return /^[A-Za-z0-9_]{5,64}$/.test(bot) && /^[A-Z0-9]{6,12}$/.test(String(c.ref || "")) && /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)
          ? '<a class="btn verif-canal verif-canal--tg" target="_blank" rel="noopener noreferrer" data-verif-canal="bot" href="https://t.me/' + esc(bot) + '?start=v_' + esc(c.ref) + '_' + esc(slug) + '">' + ico("telegram") + '<span>Vérifier dans le bot Telegram</span></a>' : "";
      }
      if (canal === "whatsapp") {
        var num = contactBoutique("whatsapp").replace(/\D/g, "");
        if (/^0[1-9]\d{8}$/.test(num)) num = "33" + num.slice(1);
        if (/^00\d{8,15}$/.test(num)) num = num.slice(2);
        return num.length >= 8 && num.length <= 15 ? '<a class="btn verif-canal verif-canal--wa" target="_blank" rel="noopener noreferrer" data-verif-canal="whatsapp" href="https://wa.me/' + esc(num) + '?text=' + encodeURIComponent(msg) + '">' + ico("whatsapp") + '<span>Envoyer sur WhatsApp</span></a>' : "";
      }
      var tg = contactBoutique("telegram").trim().replace(/^https?:\/\//i, "").replace(/^(www\.)?t\.me\//i, "").replace(/^@/, "").replace(/\/+$/, "");
      return /^[A-Za-z0-9_]{4,64}$/.test(tg) ? '<a class="btn verif-canal verif-canal--tg" target="_blank" rel="noopener noreferrer" data-verif-canal="telegram" href="https://t.me/' + esc(tg) + '">' + ico("telegram") + '<span>Envoyer sur Telegram</span></a>' : "";
    }).filter(Boolean).join("");
  }
  /* V230 : vérification DANS la boutique — photo de la pièce + selfie vidéo déposés depuis cette page, vers un espace
     privé que seul le commerçant voit ; effacés dès sa décision (au plus tard 7 jours). WhatsApp / Telegram ne servent
     plus qu'en secours, si l'envoi échoue. */
  function centralVerif() {
    var T = window.CORNER69_TENANT || {}, cfg = window.CORNER69_TENANT_CONFIG || {};
    var base = String(window.URL_BASE || cfg.centralUrl || "").replace(/\/+$/, ""), cle = String(window.CLE_PUBLIQUE || cfg.centralPublishableKey || "");
    return !T.localDemo && T.slug && base && cle ? { base: base, cle: cle, slug: String(T.slug) } : null;
  }
  function verifDansBoutique() { return !!centralVerif(); }
  function appelVerif(corps) {
    var C = centralVerif(); if (!C) return Promise.reject(new Error("indisponible"));
    corps.slug = C.slug;
    return fetch(C.base + "/functions/v1/verif-api", { method: "POST", headers: { "Content-Type": "application/json", apikey: C.cle, Authorization: "Bearer " + C.cle }, body: JSON.stringify(corps) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || !d.ok) { var e = new Error(d.error || "Envoi impossible. Réessayez."); e.recus = d.recus; throw e; } return d; }); });
  }
  function blocVerificationBoutique(c, texte, secours) {
    /* V298 : en plus de l'appareil photo, « choisir dans ma galerie » (photo ou vidéo déjà prise) : sur téléphone, filmer
       depuis la page peut échouer (le téléphone recharge parfois la page au retour de la caméra). */
    var champ = function (kind, accept, capture) {
      return '<input type="file" accept="' + accept + '"' + (capture ? ' capture="' + capture + '"' : '') + ' data-verif-fichier="' + kind + '" data-ref="' + esc(c.ref) + '" data-jeton="' + esc(c.jeton) + '">';
    };
    var tuile = function (kind, ico, titre, sous, accept, capture) {
      return '<div class="verif-tuile-bloc"><label class="verif-tuile" data-verif-tuile="' + kind + '">' + champ(kind, accept, capture) +
        '<span class="verif-tuile__ico" aria-hidden="true">' + ico + '</span><span class="verif-tuile__txt"><b>' + titre + '</b><small>' + sous + '</small></span>' +
        '<span class="verif-tuile__etat" data-verif-etat="' + kind + '">À faire</span></label>' +
        '<label class="verif-galerie" data-verif-galerie="' + kind + '">' + champ(kind, accept, "") + '<span>🖼️ ' + (kind === "piece" ? "ou choisir une photo dans ma galerie" : "ou choisir une vidéo déjà filmée") + '</span></label></div>';
    };
    return '<div class="info-bloc verif-boutique" id="blocVerification" data-verif-ref="' + esc(c.ref) + '" data-verif-jeton="' + esc(c.jeton) + '">' +
      '<h3>🪪 Vérification d’identité</h3>' +
      '<p class="plomb">C’est votre première commande ici. Pour que la boutique la confirme, envoyez-lui ces 2 éléments <b>depuis cette page</b> :</p>' +
      '<div class="verif-tuiles">' +
        tuile("piece", "📷", "Photo de votre pièce d’identité", "Carte d’identité, passeport ou titre de séjour, bien lisible", "image/*", "environment") +
        tuile("selfie", "🤳", "Selfie vidéo de 3 à 5 secondes", "Face caméra, dites : « " + esc(texte) + " »", "video/*", "user") +
      '</div>' +
      '<p class="verif-msg" data-verif-msg role="status" aria-live="polite"></p>' +
      (secours ? '<div class="verif-secours" data-verif-secours hidden><p class="plomb">Un souci avec l’envoi ? Envoyez-les plutôt à la boutique :</p><div class="verif-canaux">' + secours + '</div></div>' : '') +
      '<p class="plomb verif-prive">🔒 Seule la boutique voit ces documents. Ils sont effacés dès qu’elle a vérifié (au plus tard 7 jours).</p></div>';
  }
  function majVerifBoutique(bloc, recus, fini) {
    if (!bloc) return;
    ["piece", "selfie"].forEach(function (k) {
      var ok = recus.indexOf(k) !== -1, t = bloc.querySelector('[data-verif-tuile="' + k + '"]'), e = bloc.querySelector('[data-verif-etat="' + k + '"]');
      if (t) t.classList.toggle("fait", ok); if (e && ok) e.textContent = "✓ Envoyé";
    });
    if (fini) {
      bloc.classList.add("verif-boutique--fini");
      var m = bloc.querySelector("[data-verif-msg]");
      if (m) { m.className = "verif-msg verif-msg--ok"; m.textContent = "✅ Bien reçu ! La boutique vérifie et confirme votre commande. Vous n’avez plus rien à faire."; }
    }
  }
  function etatVerifBoutique() {
    var bloc = document.querySelector(".verif-boutique:not([data-verif-lu])"); if (!bloc) return;
    bloc.setAttribute("data-verif-lu", "1");
    appelVerif({ action: "etat", ref: bloc.getAttribute("data-verif-ref"), token: bloc.getAttribute("data-verif-jeton") })
      .then(function (d) { majVerifBoutique(bloc, d.recus || [], (d.recus || []).length >= 2); }).catch(function () {});
  }
  function envoyerVerif(input) {
    var f = input.files && input.files[0]; if (!f) return;
    /* V298 : un seul envoi par fichier choisi (l'écouteur direct et l'écouteur général voient le même choix). */
    if (input.__stvEnvoye === f) return; input.__stvEnvoye = f;
    var kind = input.getAttribute("data-verif-fichier");
    var ref = input.getAttribute("data-ref"), jeton = input.getAttribute("data-jeton");
    /* V298 : si la page a été redessinée pendant que la caméra était ouverte, on retrouve le bloc affiché. */
    var bloc = (input.isConnected && input.closest(".verif-boutique")) || document.querySelector('.verif-boutique[data-verif-ref="' + String(ref).replace(/["\\]/g, "") + '"]');
    if (!bloc) return;
    occuper(10 * 60 * 1000);
    var etat = bloc.querySelector('[data-verif-etat="' + kind + '"]'), msg = bloc.querySelector("[data-verif-msg]");
    var mime = (f.type || (kind === "piece" ? "image/jpeg" : "video/mp4")).toLowerCase();
    if (etat) etat.textContent = "Envoi…";
    if (msg) { msg.className = "verif-msg"; msg.textContent = ""; }
    appelVerif({ action: "deposer", ref: ref, token: jeton, kind: kind, mime: mime, size: f.size }).then(function (d) {
      var form = new FormData(); form.append("", f, f.name || kind);
      return fetch(d.upload.url, { method: "PUT", headers: { "x-upsert": "false" }, body: form }).then(function (r) {
        if (!r.ok) throw new Error(r.status === 413 ? "Fichier trop lourd. Pour la vidéo, filmez 3 à 5 secondes." : "Envoi interrompu. Vérifiez votre connexion et réessayez.");
      });
    }).then(function () {
      var recus = ["piece", "selfie"].filter(function (k) { var t = bloc.querySelector('[data-verif-tuile="' + k + '"]'); return k === kind || (t && t.classList.contains("fait")); });
      majVerifBoutique(bloc, recus, false);
      if (recus.length < 2) { if (msg) msg.textContent = kind === "piece" ? "Pièce envoyée ✓ Il reste le selfie vidéo." : "Selfie envoyé ✓ Il reste la photo de votre pièce d’identité."; return; }
      return appelVerif({ action: "fini", ref: ref, token: jeton }).then(function () { majVerifBoutique(bloc, ["piece", "selfie"], true); });
    }).catch(function (e) {
      if (etat) etat.textContent = "À refaire";
      if (msg) { msg.className = "verif-msg verif-msg--ko"; msg.textContent = (e && e.message) || "Envoi impossible. Réessayez."; }
      var sec = bloc.querySelector("[data-verif-secours]"); if (sec) sec.hidden = false;
    }).then(function () { input.value = ""; input.__stvEnvoye = null; occuper(0); });
  }
  /* V298 : tant qu'un fichier est en cours de choix ou d'envoi, la page ne se recharge pas toute seule
     (mise à jour de l'application) : sinon la photo ou la vidéo prise est perdue. */
  function occuper(ms) { try { window.STV_OCCUPE_JUSQUA = ms ? Date.now() + ms : 0; } catch (e) {} }
  function blocVerificationCanaux(c, texte, boutons) {
    return '<div class="info-bloc" id="blocVerification" style="border:2px solid var(--c-accent);margin-bottom:14px">' +
      '<h3>🪪 Vérification d’identité demandée</h3>' +
      '<p class="plomb">C’est votre première commande dans cette boutique. Pour qu’elle soit confirmée, envoyez-lui :</p>' +
      '<p>1. une photo de votre <b>pièce d’identité</b> (carte d’identité, passeport ou titre de séjour) ;<br>2. un <b>selfie vidéo</b> de quelques secondes où vous dites :</p>' +
      '<p class="bandeau" style="font-weight:700">« ' + esc(texte) + ' »</p>' +
      (boutons ? '<p class="plomb" style="margin:12px 0 8px">Envoyez-les en un geste :</p><div class="verif-canaux">' + boutons + '</div>' : '<p class="plomb">Contactez la boutique avec les coordonnées de la page Infos.</p>') +
      '<p class="plomb" style="font-size:12px;margin-top:8px">Ces documents sont envoyés directement à la boutique, ils ne sont pas conservés par ShopTavitrine. Une fois vérifié, vous n’aurez plus à le refaire ici.</p></div>';
  }

  /* Parcours par métier : questions choisies par la boutique (ou celles de son métier par défaut). */
  function questionsMetier() {
    if (!window.STVParcours) return [];
    var r = ETAT.reglages || {};
    var secteur = (r.infos && r.infos.secteur) || document.documentElement.getAttribute("data-sector") || "";
    return window.STVParcours.actives(r, secteur);
  }
  function blocQuestionsMetier() {
    var q = questionsMetier(), m = ETAT.metier, h = "";
    if (!q.length) return "";
    var envoiOuLivraison = modeInfos().adresse;
    if (q.indexOf("offrir") !== -1) {
      h += '<label class="bloc-champ" style="display:flex;gap:9px;align-items:center;cursor:pointer"><input type="checkbox" id="mOffrir"' + (m.offrir ? " checked" : "") + '> <span>🎁 C’est pour offrir</span></label>' +
        '<div id="mOffrirChamps"' + (m.offrir ? "" : " hidden") + '>' +
          '<div class="bloc-champ"><label class="etiquette" for="mDest">Nom du destinataire</label>' +
            '<input class="champ" id="mDest" maxlength="80" value="' + esc(m.destinataire) + '" placeholder="Prénom et nom"></div>' +
          (envoiOuLivraison ? '<div class="bloc-champ"><label class="etiquette" for="mDestTel">Téléphone du destinataire (optionnel)</label>' +
            '<input class="champ" id="mDestTel" type="tel" maxlength="30" value="' + esc(m.tel) + '" placeholder="Pour le prévenir de la livraison"></div>' : '') +
          '<div class="bloc-champ"><label class="etiquette" for="mMsg">Message de la carte (optionnel)</label>' +
            '<textarea class="champ" id="mMsg" rows="2" maxlength="300" placeholder="Joyeux anniversaire !">' + esc(m.message) + '</textarea></div>' +
          (envoiOuLivraison ? '<p class="plomb" style="font-size:12px;margin:-4px 0 12px">L’adresse indiquée plus haut est celle du destinataire.</p>' : '') +
        '</div>';
    }
    if (q.indexOf("date") !== -1) {
      var auj = window.STVParcours.aujourdhui();
      h += '<div class="bloc-champ"><label class="etiquette" for="mDate">Date souhaitée (optionnel)</label>' +
        '<input class="champ" id="mDate" type="date" min="' + auj + '" value="' + esc(m.date) + '"></div>';
    }
    if (q.indexOf("allergies") !== -1) {
      h += '<div class="bloc-champ"><label class="etiquette" for="mAllergies">Allergies et précisions (optionnel)</label>' +
        '<textarea class="champ" id="mAllergies" rows="2" maxlength="300" placeholder="Sans gluten, allergie aux fruits à coque…">' + esc(m.allergies) + '</textarea></div>';
    }
    if (q.indexOf("perso") !== -1) {
      h += '<div class="bloc-champ"><label class="etiquette" for="mPerso">Personnalisation (optionnel)</label>' +
        '<input class="champ" id="mPerso" maxlength="120" value="' + esc(m.perso) + '" placeholder="Texte à graver, prénom, initiales…"></div>';
    }
    return h;
  }
  /* Réponses à envoyer avec la commande (null s'il n'y en a pas). Renvoie { erreur } si une réponse est invalide. */
  function reponsesMetier() {
    var q = questionsMetier(), m = ETAT.metier;
    if (!q.length || !window.STVParcours) return null;
    if (q.indexOf("offrir") !== -1 && m.offrir && String(m.destinataire || "").trim().length < 2) return { erreur: "Indiquez le nom du destinataire.", champ: "mDest" };
    if (q.indexOf("date") !== -1 && m.date && m.date < window.STVParcours.aujourdhui()) return { erreur: "Choisissez une date à partir d’aujourd’hui.", champ: "mDate" };
    var brut = { date: m.date, allergies: m.allergies, perso: m.perso };
    if (m.offrir) brut.offrir = { destinataire: m.destinataire, tel: m.tel, message: m.message };
    var net = window.STVParcours.nettoyer(brut, q);
    return Object.keys(net).length ? net : null;
  }

  /* V221 : client qui revient — ses coordonnées, gardées sur SON téléphone seulement, sont déjà remplies.
     Une carte « Re-bonjour » les résume ; « Modifier » rouvre le formulaire, « Ce n'est pas moi » efface tout. */
  function clientHabitue(p) {
    if (!p || String(p.nom || "").trim().length < 2 || String(p.telephone || "").replace(/\D/g, "").length < 9) return false;
    if (modeInfos().adresse && String(p.adresse || "").trim().length < 4) return false;
    return true;
  }
  function carteHabitue(p) {
    var prenom = String(p.nom || "").trim().split(/\s+/)[0];
    var adr = modeInfos().adresse ? [p.adresse, [p.codePostal, p.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
    return '<div class="carte-habitue">' +
      '<p class="carte-habitue__salut">👋 Re-bonjour ' + esc(prenom) + ' !</p>' +
      '<p class="carte-habitue__info">' + esc(String(p.nom || "").trim()) + ' · ' + esc(p.telephone) + '</p>' +
      (adr ? '<p class="carte-habitue__info">📍 ' + esc(adr) + '</p>' : '') +
      (p.note ? '<p class="carte-habitue__info">📝 ' + esc(String(p.note).slice(0, 80)) + '</p>' : '') +
      '<div class="carte-habitue__actions"><button class="btn btn--fantome btn--mini" type="button" data-coords-modifier>Modifier</button>' +
      '<button class="carte-habitue__pasmoi" type="button" data-coords-pasmoi>Ce n’est pas moi</button></div>' +
    '</div>';
  }

  function rendreCommander() {
    /* On récupère la saisie en cours, puis on redessine. */
    capturerSaisie();
    var p = ETAT.profil || {};
    var sous = totalPanier();
    var remiseCommande = Math.min(sous, Math.max(0, Number(ETAT.remise) || 0));
    var fraisCommande = modeInfos().frais ? frais(sous) : 0;
    /* Seulement d'après les coordonnées ENREGISTRÉES (commande précédente), jamais pendant la première saisie. */
    var habitue = clientHabitue(lire(CLE.profil, null)) && clientHabitue(p) && !ETAT.coordsOuvert;
    $("#commandeContenu").innerHTML = '<div class="cmd-grille"><div class="cmd-col cmd-col--infos">' +
      '<button class="btn btn--fantome btn--mini" type="button" data-aller="panier">← Panier</button>' +
      '<h1 class="titre" style="margin-top:10px">Vos coordonnées</h1>' +
      (habitue ? carteHabitue(p) : '<p class="plomb">Renseignez vos coordonnées, puis choisissez comment régler.</p>') +
      '<div id="coordsForm"' + (habitue ? ' hidden' : '') + '>' +
      '<div class="bloc-champ"><label class="etiquette" for="cNom">Nom</label>' +
        '<input class="champ" id="cNom" autocomplete="name" value="' + esc(p.nom) + '" placeholder="Prénom et nom"></div>' +
      '<div class="bloc-champ"><label class="etiquette" for="cTel">Téléphone</label>' +
        '<input class="champ" id="cTel" type="tel" autocomplete="tel" value="' + esc(p.telephone) + '" placeholder="06 12 34 56 78"></div>' +
      (modeInfos().adresse
        ? '<div class="bloc-champ"><label class="etiquette" for="cAdr">Adresse</label>' +
            '<input class="champ" id="cAdr" autocomplete="off" value="' + esc(p.adresse) + '" ' +
              'placeholder="Tapez votre adresse…"></div>' +
            '<div class="suggestions" id="suggestionsAdresse" hidden></div>' +
          '<div style="display:flex;gap:9px">' +
            '<div class="bloc-champ" style="flex:0 0 110px"><label class="etiquette" for="cCp">Code postal</label>' +
              '<input class="champ" id="cCp" inputmode="numeric" autocomplete="postal-code" value="' + esc(p.codePostal) + '" placeholder="5 chiffres"></div>' +
            '<div class="bloc-champ" style="flex:1"><label class="etiquette" for="cVille">Ville</label>' +
              '<input class="champ" id="cVille" autocomplete="address-level2" value="' + esc(p.ville) + '" placeholder="Votre ville"></div>' +
          '</div>'
        : '<div class="bandeau" style="margin-bottom:13px">' +
            '<b>Retrait sur place.</b> Le point de rendez-vous vous sera envoyé par la boutique ' +
            'après votre commande, sur le canal que vous avez choisi.' +
            (lieuMeetup() ? '<br>Lieu habituel : ' + esc(lieuMeetup()) : '') +
          '</div>') +
      '<div class="bloc-champ"><label class="etiquette" for="cCreneau">Créneau souhaité</label>' +
        '<select class="champ" id="cCreneau">' +
          /* V283 : une liste de créneaux vide donnait un menu vide ; on propose alors « Dès que possible ». */
          (function () { var cr = ETAT.reglages && ETAT.reglages.livraison && ETAT.reglages.livraison.creneaux; return Array.isArray(cr) && cr.filter(Boolean).length ? cr.filter(Boolean) : ["Dès que possible"]; })()
            .map(function (c) {
              return '<option' + (c === ETAT.creneau ? " selected" : "") + '>' + esc(c) + '</option>';
            }).join("") +
        '</select></div>' +
      '<div class="bloc-champ"><label class="etiquette" for="cNote">Note pour la boutique (optionnel)</label>' +
        '<textarea class="champ" id="cNote" rows="2" placeholder="Sonnette, code, étage…">' +
          esc(p.note || "") + '</textarea></div>' +
      '</div>' +
      blocQuestionsMetier() +
      '</div><div class="cmd-col cmd-col--recap">' +
      '<div class="totaux" style="margin-bottom:14px">' +
        '<div class="total-ligne"><span>Sous-total</span><b>' + euros(sous) + '</b></div>' +
        (modeInfos().frais
          ? '<div class="total-ligne"><span>' + (modeInfos().cle === "envoi" ? "Frais de port" : "Livraison à domicile") + '</span><b>' + (fraisCommande === 0 ? "Offerte" : euros(fraisCommande)) + '</b></div>'
          : '') +
        (remiseCommande > 0
          ? '<div class="total-ligne"><span>Remise parrainage</span><b>−' + euros(remiseCommande) + '</b></div>'
          : '') +
        '<div class="total-ligne total-ligne--grand"><span>Total</span><b>' +
          euros(Math.max(0, sous + fraisCommande - remiseCommande)) + '</b></div>' +
      '</div>' +
      blocMode() +
      blocContactClient() +
      blocParrainage() +
      blocMoyens() +
      noticeVerification() +
      '<button class="btn btn--accent btn--large" type="button" data-envoyer-commande>Confirmer la commande</button>' +
      (legalActif("cgv") || legalActif("confidentialite") ? '<p class="plomb" style="margin-top:10px;text-align:center;font-size:12px">En confirmant, vous acceptez ' +
        (legalActif("cgv") ? 'les <a href="#/legal" data-aller="legal" data-legal="cgv">conditions générales de vente</a>' : '') +
        (legalActif("cgv") && legalActif("confidentialite") ? ' et ' : '') +
        (legalActif("confidentialite") ? 'la <a href="#/legal" data-aller="legal" data-legal="confidentialite">politique de confidentialité</a>' : '') + ' de la boutique.</p>' : '') +
      '<p class="plomb" style="margin-top:12px;text-align:center;font-size:12px">' +
        (API.enLigne ? "Commande enregistrée : la boutique est prévenue tout de suite." : "Mode démo : la commande reste dans ce navigateur.") + '</p>' +
      '</div></div>';
  }

  /* =======================================================
     LES MODES DE SERVICE
     Meet-up, livraison ou envoi. Seuls les modes ouverts par le
     commerçant sont proposés, et tout le formulaire s'y adapte :
     l'adresse, les créneaux, les frais et les moyens de paiement.
     ======================================================= */
  function blocMode() {
    var l = modesOuverts();
    if (!window.Corner69Paiement || l.length < 1) return "";
    var P = window.Corner69Paiement;
    if (l.length === 1) {
      /* Un seul mode ouvert : on le dit sans faire choisir. */
      var m0 = P.modeDe(l[0]);
      return '<div class="bandeau bandeau--accent" style="margin-bottom:14px">' +
        '<b>' + esc(m0.label) + '</b> — ' + esc(m0.note) + '</div>';
    }
    return '<div class="choix" style="margin-bottom:16px">' +
      '<span class="etiquette">Comment souhaitez-vous être servi ?</span>' +
      '<div class="moyens">' +
      l.map(function (k) {
        var m = P.modeDe(k);
        return '<button class="moyen" type="button" data-mode="' + esc(k) + '" aria-pressed="' +
          (k === modeReception() ? "true" : "false") + '">' +
          '<span class="moyen__ico" aria-hidden="true">' + esc(m.emoji) + '</span>' +
          '<span class="moyen__txt"><b>' + esc(m.label) + '</b><small>' + esc(m.note) + '</small></span>' +
        '</button>';
      }).join("") +
      '</div></div>';
  }

  /* =======================================================
     COMMENT LE CLIENT VEUT ÊTRE PRÉVENU
     On ne propose que les canaux que le commerçant a allumés.
     Deux réalités, dites franchement :
       - Telegram : le client vient de la mini app, on a son
         identifiant, le message partira tout seul ;
       - WhatsApp : Meta interdit d'initier la conversation. On
         propose donc un bouton qui OUVRE la discussion — c'est
         le client qui écrit, donc c'est autorisé.
     ======================================================= */
  var LIBELLE_CANAL = { whatsapp: "WhatsApp", phone: "Appel téléphonique", telegram: "Telegram", sms: "SMS" };
  var ICONE_CANAL = { whatsapp: "💬", phone: "📞", telegram: "✈️", sms: "✉️" };
  /* Canaux du COMMERÇANT : allumés ET renseignés (notification, bouton WhatsApp vendeur). */
  function canauxVendeur() {
    var liste = (ETAT.reglages && ETAT.reglages.contact) || [];
    if (!Array.isArray(liste)) return [];
    var ordre = ["whatsapp", "phone", "telegram", "sms"];
    return liste.filter(function (c) {
      return c && c.actif && String(c.valeur || "").trim() && ordre.indexOf(c.cle) !== -1;
    }).sort(function (a, b) { return ordre.indexOf(a.cle) - ordre.indexOf(b.cle); });
  }
  /* V115 : le client choisit son canal indépendamment des coordonnées PERSONNELLES du commerçant
     (qui ne servent qu'à l'afficher dans Infos). Le commerçant règle les canaux proposés dans
     Réglages → infos.canaux_client ; absent = les quatre. */
  function fonctionBoutique(nom) {
    var f = window.CORNER69_TENANT && window.CORNER69_TENANT.fonctions;
    return f && typeof f[nom] === "boolean" ? f[nom] : undefined;
  }
  function canauxContact() {
    var infos = (ETAT.reglages && ETAT.reglages.infos) || {};
    var voulus = Array.isArray(infos.canaux_client) ? infos.canaux_client : ["whatsapp", "phone", "telegram", "sms"];
    var ordre = ["whatsapp", "phone", "telegram", "sms"];
    /* V187 : sans le bot (formule Essentielle), Telegram n'est pas proposé pour être prévenu. */
    if (fonctionBoutique("bot") === false) ordre = ordre.filter(function (k) { return k !== "telegram"; });
    return ordre.filter(function (k) { return voulus.indexOf(k) !== -1; }).map(function (k) { return { cle: k, actif: true }; });
  }

  /* Le client choisit comment être joint, et DONNE sa coordonnée.
     Sans identifiant, aucun message ne peut lui parvenir : c'est la
     différence entre « je veux du WhatsApp » et « voici mon numéro ». */
  function blocContactClient(titreCanal) {
    var dispo = canauxContact();
    var u = utilisateurTelegram();
    if (!dispo.length) {
      return '<div class="choix" style="margin-bottom:16px" id="blocContact">' +
        '<span class="etiquette">' + esc(titreCanal || "Choisissez votre canal de communication pour le suivi de commande") + '</span>' +
        '<p class="r-aide">Cette boutique n’a activé aucun canal de suivi : suivez votre commande depuis l’onglet Suivi.</p>' +
      '</div>';
    }
    var choisi = ETAT.contactClient || (ETAT.profil && ETAT.profil.contact) || "";
    if (!dispo.some(function (c) { return c.cle === choisi; })) choisi = "";
    ETAT.contactClient = choisi;

    var bloc = '<div class="choix" style="margin-bottom:16px" id="blocContact">' +
      '<span class="etiquette">' + esc(titreCanal || "Choisissez votre canal de communication pour le suivi de commande") + '</span>' +
      '<div class="moyens">' +
      dispo.map(function (c) {
        var note = c.cle === "telegram"
          ? (u ? "Votre compte Telegram est déjà connu." : "Indiquez votre identifiant Telegram ci-dessous.")
          : c.cle === "phone" ? "La boutique vous appellera au numéro indiqué plus haut."
          : "La boutique vous écrira au numéro indiqué plus haut.";
        var icone = window.STVIcones && window.STVIcones.pastille ? window.STVIcones.pastille(c.cle) : ICONE_CANAL[c.cle];
        return '<button class="moyen" type="button" data-contact="' + esc(c.cle) + '" aria-pressed="' +
          (c.cle === choisi ? "true" : "false") + '">' +
          '<span class="moyen__ico moyen__ico--canal" aria-hidden="true">' + icone + '</span>' +
          '<span class="moyen__txt"><b>' + LIBELLE_CANAL[c.cle] + '</b><small>' + esc(note) + '</small></span>' +
        '</button>';
      }).join("") +
      '</div>';

    if (choisi === "telegram") {
      /* Dans la Mini App, Telegram fournit déjà l'identifiant numérique
         du compte. On le récupère directement : aucun pseudo à saisir. */
      if (u && u.id) {
        ETAT.idTelegram = String(u.id);
        bloc += '<div class="bloc-champ" style="margin-top:11px">' +
          '<label class="etiquette" for="cTelegram">Votre identifiant Telegram</label>' +
          '<input class="champ" id="cTelegram" inputmode="numeric" readonly value="' + esc(ETAT.idTelegram) + '">' +
          '<p class="r-aide" role="status">Identifiant détecté automatiquement depuis Telegram.</p>' +
          '<button class="btn btn--fantome" type="button" data-telegram-find>Trouver mon ID</button>' +
        '</div>';
      } else if (lienBotBoutique()) {
        /* V213 : rien à recopier. Après la commande, « Activer le suivi Telegram » relie la commande au compte du client. */
        bloc += '<div class="bloc-champ" style="margin-top:11px" data-tg-sans-id>' +
          '<p class="bandeau" style="margin:0">📲 <b>Rien à recopier.</b> Juste après votre commande, touchez « Activer le suivi Telegram » : ' +
          'le bot de la boutique s’ouvre et relie votre commande à votre Telegram en un geste.</p>' +
          '<details style="margin-top:8px"><summary class="r-aide" style="cursor:pointer">J’ai déjà mon identifiant Telegram</summary>' +
          '<input class="champ" id="cTelegram" inputmode="numeric" autocomplete="off" value="' + esc(ETAT.idTelegram || "") + '" placeholder="Ex. 123456789" style="margin-top:6px">' +
          '<div><button class="btn btn--fantome" style="margin-top:8px" type="button" data-telegram-find>Trouver mon ID</button>' +
          '<p class="r-aide">Touchez « Trouver mon ID » : le bot de la boutique s’ouvre dans Telegram et vous envoie votre identifiant. Copiez-le et revenez le coller ici.</p></div></details>' +
        '</div>';
      } else {
        bloc += '<div class="bloc-champ" style="margin-top:11px">' +
          '<label class="etiquette" for="cTelegram">Votre identifiant Telegram numérique</label>' +
          '<input class="champ" id="cTelegram" inputmode="numeric" autocomplete="off" value="' + esc(ETAT.idTelegram || "") + '" placeholder="Ex. 123456789">' +
          '<button class="btn btn--fantome" style="margin-top:8px" type="button" data-telegram-find>Trouver mon ID</button>' +
          '<p class="r-aide">' + (lienBotBoutique()
            ? 'Touchez « Trouver mon ID » : le bot de la boutique s’ouvre dans Telegram et vous envoie votre identifiant. Copiez-le et revenez le coller ici. Vous recevrez ensuite les étapes de votre commande dans Telegram.'
            : 'Dans un navigateur classique, ouvrez le lien Telegram pour récupérer votre ID numérique, puis revenez le saisir. Un @pseudo ne suffit pas pour recevoir un message du bot.') + '</p>' +
        '</div>';
      }
    }
    return bloc + '</div>';
  }

  /* Le message récapitulatif adressé au vendeur. Il est PRÊT mais pas
     envoyé : c'est le client qui appuie sur « Envoyer » dans WhatsApp. */
  /* V288 : adresse complète d'une commande (rue, code postal et ville) — la page de suivi n'affichait que la rue. */
  function adresseComplete(c) {
    var lieu = [c.code_postal || c.codePostal, c.ville].map(function (x) { return String(x || "").trim(); }).filter(Boolean).join(" ");
    return [String(c.adresse || "").trim(), lieu].filter(Boolean).join(", ");
  }
  function messageVendeur(c) {
    var P = window.Corner69Paiement;
    var m = P && P.moyenDe ? P.moyenDe(c.paiement) : null;
    var mode = c.mode === "envoi" ? "Envoi de colis" : c.mode === "meetup" ? "Retrait / remise en main propre (meet-up)" : "Livraison à domicile";
    var L = ["Bonjour, je viens de passer la commande " + c.ref + ".", ""];
    (c.articles || []).forEach(function (a) {
      L.push("• " + a.qte + " × " + a.nom + (a.option ? " (" + a.option + ")" : "") + " — " + euros(a.prix * a.qte));
    });
    L.push("");
    L.push("Mode de réception : " + mode);
    if (c.mode !== "meetup") {
      var adr = adresseComplete(c);
      if (adr) L.push("Adresse : " + adr);
    }
    if (c.creneau) L.push("Créneau : " + c.creneau);
    if (c.remise_parrainage) L.push("Remise parrainage : −" + euros(c.remise_parrainage));
    if (c.remise_avoir) L.push("Avoir parrainage : −" + euros(c.remise_avoir));
    if (c.mode !== "meetup") L.push("Frais : " + (c.frais ? euros(c.frais) : "offerts"));
    L.push("Total : " + euros(c.total));
    L.push("Paiement : " + (m ? m.label : (c.paiement || "à convenir")));
    L.push("");
    L.push("Client : " + (c.client_nom || "—") + " — " + (c.client_tel || "—"));
    if (c.contact_canal) L.push("Je souhaite être recontacté par : " + (LIBELLE_CANAL[c.contact_canal] || c.contact_canal));
    return L.join("\n");
  }

  /* Bouton visible, jamais automatique. Il n'apparaît que si le
     commerçant a réellement configuré un numéro WhatsApp. */
  function blocWhatsAppVendeur(c) {
    var wa = canauxVendeur().filter(function (x) { return x.cle === "whatsapp"; })[0];
    if (!wa) return "";
    return '<div class="bandeau" style="margin-top:12px"><b>Prévenir le vendeur sur WhatsApp</b><br>' +
      'Votre commande est déjà enregistrée. Ce bouton ouvre WhatsApp avec un message prêt : ' +
      'il ne part que si vous appuyez sur « Envoyer » dans WhatsApp.</div>' +
      '<button class="btn btn--accent" style="margin-top:10px" type="button" data-whatsapp="' + esc(c.ref) + '">' +
      '💬 Notifier le vendeur instantanément</button>';
  }

  /* Ouvre la discussion WhatsApp, message pré-rempli. C'est le
     client qui l'envoie : la règle de Meta est respectée. */
  function ouvrirWhatsApp(c, texte) {
    var canal = canauxVendeur().filter(function (x) { return x.cle === "whatsapp"; })[0];
    if (!canal) return;
    var num = String(canal.valeur).replace(/\D/g, "");
    var t = encodeURIComponent(texte || ("Bonjour, je viens de commander " + c.ref + " sur la boutique."));
    var url = "https://wa.me/" + num + "?text=" + t;
    if (tg && tg.openLink) { try { tg.openLink(url); return; } catch (e) {} }
    window.open(url, "_blank", "noopener");
  }

  /* =======================================================
     PARRAINAGE
     Le client saisit un code, la remise s'affiche TOUT DE
     SUITE — avant de valider. La base reste le juge : elle
     recalcule au moment de la commande, et refuse un code
     inconnu, le sien, ou un code déjà utilisé.
     ======================================================= */
  function blocParrainage() {
    var r = (ETAT.reglages && ETAT.reglages.parrainage) || {};
    /* Le parrainage coupé ne s'affiche pas du tout : le
       commerçant l'allume depuis sa gestion. */
    if (!r.actif) return "";
    var info = ETAT.remiseInfo;
    var message = "";
    if (info && info.ok) {
      message = '<p class="parrain__ok">Code valide — remise de ' + euros(info.remise) +
        ' appliquée' + (info.parrain_nom ? ', merci ' + esc(info.parrain_nom) : "") + '.</p>';
    } else if (info && info.erreur) {
      message = '<p class="parrain__ko">' + esc(info.erreur) + '</p>';
    }
    return '<div class="choix" style="margin-bottom:16px">' +
      '<label class="etiquette" for="cParrain">Code parrainage (facultatif)</label>' +
      '<input class="champ" id="cParrain" autocomplete="off" placeholder="STV-XXXXX" value="' +
        esc(ETAT.codeParrain) + '" style="text-transform:uppercase">' +
      /* V283 : l'unité « € » était collée seule en fin de phrase ; on annonce maintenant la remise réelle. */
      '<p class="form__aide">Un code vous a été donné ? Saisissez-le : la remise s\'applique immédiatement à votre panier' +
        (Number(r.filleul) > 0 ? ' (' + (r.type === "fixe" ? euros(Number(r.filleul)) : esc(String(Number(r.filleul))) + ' %') + ' de remise' +
          (Number(r.minimum) > 0 ? ' dès ' + euros(Number(r.minimum)) + ' d\'achat' : '') + ')' : '') + '.</p>' +
      message +
    '</div>';
  }

  /* Vérifie le code auprès de la base et met l'écran à jour. */
  function verifierCode() {
    var champ = $("#cParrain");
    if (!champ) return;
    var code = champ.value.trim().toUpperCase();
    ETAT.codeParrain = code;
    if (!code) {
      ETAT.remise = 0;
      ETAT.remiseInfo = null;
      rendreCommander(); brancherAdresse();
      return;
    }
    var tel = $("#cTel") ? $("#cTel").value.trim() : "";

    if (!API.enLigne) {
      /* Mode démonstration : on explique plutôt que de faire
         croire à une remise que rien ne viendrait confirmer. */
      ETAT.remiseInfo = { ok: false, erreur: "Mode démonstration : les codes ne peuvent pas être vérifiés." };
      rendreCommander(); brancherAdresse();
      return;
    }

    var zone = $("#cParrain");
    zone.classList.add("champ--attente");
    API.verifierCodeParrain(code, tel, totalPanier()).then(function (r) {
      ETAT.remiseInfo = r || { ok: false, erreur: "Vérification impossible." };
      ETAT.remise = (r && r.ok) ? Number(r.remise) : 0;
      rendreCommander();
      if (r && r.ok) dire("Remise de " + euros(r.remise) + " appliquée", "ok");
    }).catch(function (e) {
      ETAT.remiseInfo = { ok: false, erreur: e.message };
      ETAT.remise = 0;
      rendreCommander();
    });
  }

  /* =======================================================
     LES MOYENS DE PAIEMENT
     Le mode de réception décide de la liste : espèces pour une
     remise en main propre, crypto / PCS / virement pour un colis.
     ======================================================= */
  function blocMoyens() {
    if (!window.Corner69Paiement) return "";
    var dispo = moyensPaiement();
    if (dispo.indexOf(ETAT.paiement) === -1) ETAT.paiement = dispo[0];
    var P = window.Corner69Paiement;
    return '<div class="choix" style="margin-bottom:16px">' +
      '<span class="etiquette">Comment réglez-vous ?</span>' +
      '<div class="moyens">' +
      dispo.map(function (k) {
        var m = P.moyenDe(k);
        return '<button class="moyen" type="button" data-moyen="' + esc(k) + '" aria-pressed="' +
          (k === ETAT.paiement ? "true" : "false") + '">' +
          '<span class="moyen__ico" aria-hidden="true">' + esc(m.emoji) + '</span>' +
          '<span class="moyen__txt"><b>' + esc(m.label) + '</b><small>' + esc(m.note) + '</small></span>' +
        '</button>';
      }).join("") +
      '</div></div>';
  }

  /* =======================================================
     RENDU — PAIEMENT
     Calqué sur le tunnel du dépôt `jeu` : des étapes
     numérotées, puis la déclaration. Rien ne part tant que la
     boutique n'a pas validé.
     ======================================================= */
  function rendrePaiement() {
    var c = ETAT.suivi;
    var host = $("#paiementContenu");
    if (!c) { aller("boutique"); return; }
    var P = window.Corner69Paiement;
    var m = P ? P.moyenDe(c.paiement) : null;
    var r = (ETAT.reglages && ETAT.reglages.reglement) || {};
    var etat = P ? P.etatDe(c) : "attendu";

    var tete = '<div class="suivi-tete" style="display:block">' +
      '<p class="oeil">Paiement</p>' +
      '<p class="suivi-tete__etat">' + esc(m ? m.label : c.paiement) + '</p>' +
      '<p class="fiche__prix" style="margin:8px 0 4px">' + euros(c.total) + '</p>' +
      '<span class="suivi-tete__ref">Commande ' + esc(c.ref) + '</span>' +
      '<span class="etat-paie etat-paie--' + esc(P ? P.etats[etat].classe : "att") + '">' +
        esc(P ? P.libelleEtat(c) : "") + '</span>' +
    '</div>';

    var corps = "";

    if (!m) {
      corps = '<div class="bandeau">Moyen de paiement inconnu.</div>';
    } else if (c.paiement === "especes") {
      corps =
        '<div class="paiement__etapes">' +
          '<div class="paiement__etape"><span>1</span><p>Votre commande est enregistrée.</p></div>' +
          '<div class="paiement__etape"><span>2</span><p>Préparez <b>' + euros(c.total) + '</b> en espèces.</p></div>' +
          '<div class="paiement__etape"><span>3</span><p>' +
            (c.mode === "meetup"
              ? "Vous réglez sur place, quand vous venez chercher votre commande. " +
                "Le point de rendez-vous vous sera envoyé par la boutique."
              : "Le livreur encaisse à la remise. Aucun paiement en ligne.") +
          '</p></div>' +
        '</div>' +
        '<button class="btn btn--accent btn--large" type="button" data-aller="suivi">Voir ma commande</button>';

    } else if (c.paiement === "crypto") {
      /* L'adresse vient du wallet enregistré par le commerçant dans
         sa page de gestion. Sans wallet, on le dit franchement. */
      var wallet = {};
      try { wallet = JSON.parse(localStorage.getItem("corner69.crypto")) || {}; } catch (e) {}
      var adr = r.crypto_adresse || wallet.adresse || "";
      var res = r.crypto_reseau || wallet.reseau || "";
      corps =
        '<div class="paiement__etapes">' +
          '<div class="paiement__etape"><span>1</span><p>Envoyez <b>' + euros(c.total) +
            '</b>' + (res ? ' en <b>' + esc(res) + '</b>' : ' en crypto') + ' à l\'adresse ci-dessous.</p></div>' +
          '<div class="paiement__etape"><span>2</span><p>' +
            (adr ? 'Adresse : <b class="copiable" data-copie="' + esc(adr) + '">' + esc(adr) + '</b>' +
              (res ? ' <small>(' + esc(res) + ')</small>' : '')
                 : 'La boutique vous envoie son adresse par Telegram ou WhatsApp.') +
            '</p></div>' +
          '<div class="paiement__etape"><span>3</span><p>Collez le hash de la transaction ci-dessous.</p></div>' +
        '</div>' +
        '<form class="paiement" data-declarer="' + esc(c.ref) + '" novalidate>' +
          '<label class="etiquette" for="decHash">Hash de la transaction</label>' +
          '<input class="champ" id="decHash" autocomplete="off" placeholder="0x… ou 64 caractères">' +
          '<p class="form__note" id="decErreur" role="alert" hidden></p>' +
          '<button class="btn btn--accent btn--large" style="margin-top:11px" type="submit">J\'ai payé</button>' +
        '</form>';

    } else if (c.paiement === "pcs") {
      corps =
        '<div class="paiement__etapes">' +
          '<div class="paiement__etape"><span>1</span><p>Procurez-vous un coupon PCS.</p></div>' +
          '<div class="paiement__etape"><span>2</span><p>Chargez <b>' + euros(c.total) + '</b> dessus.</p></div>' +
          '<div class="paiement__etape"><span>3</span><p>Recopiez les codes de rechargement, un par ligne.</p></div>' +
        '</div>' +
        '<form class="paiement" data-declarer="' + esc(c.ref) + '" novalidate>' +
          '<label class="etiquette" for="decCodes">Vos codes de rechargement</label>' +
          '<textarea class="champ" id="decCodes" rows="3" placeholder="Un code par ligne"></textarea>' +
          '<p class="form__aide">Ces codes valent de l\'argent : ils ne servent qu\'à vérifier votre paiement.</p>' +
          '<p class="form__note" id="decErreur" role="alert" hidden></p>' +
          '<button class="btn btn--accent btn--large" style="margin-top:11px" type="submit">J\'ai payé</button>' +
        '</form>';

    } else {
      var iban = r.iban || "";
      var tit = r.titulaire || "";
      corps =
        '<div class="paiement__etapes">' +
          '<div class="paiement__etape"><span>1</span><p>Faites un virement instantané de <b>' + euros(c.total) + '</b>.</p></div>' +
          '<div class="paiement__etape"><span>2</span><p>' +
            (iban ? 'IBAN : <b class="copiable" data-copie="' + esc(iban) + '">' + esc(iban) + '</b>' +
              (tit ? ' <small>' + esc(tit) + '</small>' : '')
                 : 'La boutique vous envoie ses coordonnées par Telegram ou WhatsApp.') +
            '</p></div>' +
          '<div class="paiement__etape"><span>3</span><p>Mettez <b>' + esc(c.ref) + '</b> en motif, puis indiquez la référence.</p></div>' +
        '</div>' +
        '<form class="paiement" data-declarer="' + esc(c.ref) + '" novalidate>' +
          '<label class="etiquette" for="decRef">Référence de votre virement</label>' +
          '<input class="champ" id="decRef" autocomplete="off" placeholder="Ex. VIR-2026-1206">' +
          '<p class="form__note" id="decErreur" role="alert" hidden></p>' +
          '<button class="btn btn--accent btn--large" style="margin-top:11px" type="submit">J\'ai payé</button>' +
        '</form>';
    }

    if (c.mode === "envoi" && etat !== "recu") {
      corps += '<p class="suivi__attente"><b>Votre colis partira dès que la boutique ' +
        'aura confirmé la réception des fonds.</b> Pour un règlement en crypto, cela peut ' +
        'prendre quelques minutes : le temps que la transaction soit confirmée sur le réseau.</p>';
    }

    /* V172 : un nouveau client voit d'abord ce qu'il doit envoyer à la boutique. */
    host.innerHTML = blocVerificationClient(c) + tete + corps +
      blocWhatsAppVendeur(c) +
      '<button class="btn btn--fantome" style="margin-top:10px" type="button" data-aller="suivi">Voir le suivi de ma commande</button>';
    etatVerifBoutique();
  }

  /* Le client déclare son paiement. */
  function declarerPaiement(ref) {
    var c = ETAT.suivi;
    if (!c || c.ref !== ref) return;
    var P = window.Corner69Paiement;
    var champ = $("#decHash") || $("#decCodes") || $("#decRef");
    var zone = $("#decErreur");
    if (!champ) return;
    var v = champ.value.trim();
    var ctrl = P.validerDeclaration(c.paiement, v);
    if (!ctrl.ok) {
      if (zone) { zone.hidden = false; zone.textContent = ctrl.erreur; }
      else dire(ctrl.erreur, "ko");
      return;
    }

    if (!API.enLigne) {
      c.paye_etat = "declare";
      if (c.paiement === "crypto") c.hash_crypto = ctrl.valeur;
      if (c.paiement === "pcs") c.codes_pcs = ctrl.valeur;
      if (c.paiement === "virement") c.ref_virement = ctrl.valeur;
      var loc = lire("corner69.commandes.demo", {}) || {};
      if (loc[c.ref]) {
        loc[c.ref].paye_etat = "declare";
        if (c.paiement === "crypto") loc[c.ref].hash_crypto = ctrl.valeur;
        if (c.paiement === "pcs") loc[c.ref].codes_pcs = ctrl.valeur;
        if (c.paiement === "virement") loc[c.ref].ref_virement = ctrl.valeur;
        loc[c.ref].maj_le = new Date().toISOString();
        ecrire("corner69.commandes.demo", loc);
      }
      dire("Paiement déclaré. Mode démo : rien n'a été envoyé.", "ok");
      rendrePaiement();
      return;
    }

    API.declarerPaiement(c.ref, c.jeton, c.paiement, ctrl.valeur).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Déclaration refusée.");
      c.paye_etat = "declare";
      dire(r.message || "Paiement déclaré, la boutique vérifie.", "ok");
      rendrePaiement();
    }).catch(function (e) {
      if (zone) { zone.hidden = false; zone.textContent = e.message; }
      else dire(e.message, "ko");
    });
  }

  function envoyerCommande() {
    /* V283 : articles qui n'existent plus → retirés avant d'envoyer, avec un message clair. */
    var retires = nettoyerPanier();
    if (retires.length) {
      dire((retires.length > 1 ? "Des articles ne sont plus disponibles et ont été retirés" : (retires[0] === "un article" ? "Un article n'est plus disponible et a été retiré" : "« " + retires[0] + " » n'est plus disponible et a été retiré")) + " de votre panier. Vérifiez puis confirmez à nouveau.", "ko");
      if (!ETAT.panier.length) { aller("panier"); return; }
      rendreCommander(); return;
    }
    if (!ETAT.panier.length) { dire("Votre panier est vide.", "ko"); aller("panier"); return; }
    var f = {
      nom: $("#cNom"), tel: $("#cTel"), adr: $("#cAdr"),
      cp: $("#cCp"), ville: $("#cVille"), creneau: $("#cCreneau"), note: $("#cNote")
    };
    /* En meet-up, les champs adresse, code postal et ville n'existent
       pas dans le formulaire : lire f.adr.value levait une erreur et le
       bouton ne répondait plus du tout. On lit chaque champ s'il existe. */
    function v(el) { return el && typeof el.value === "string" ? el.value.trim() : ""; }
    var nom = v(f.nom), tel = v(f.tel), adr = v(f.adr);
    if (nom.length < 2) {
      dire("Indiquez votre nom pour continuer.", "ko");
      var f0 = document.getElementById("cNom"); if (f0) f0.focus();
      return;
    }
    if (tel.replace(/\D/g, "").length < 9) { dire("Indiquez un téléphone valide.", "ko"); return; }
    /* En meet-up, il n'y a pas d'adresse à demander : le point de
       rendez-vous est transmis par la boutique. */
    if (modeInfos().adresse && adr.length < 4) {
      dire("Indiquez votre adresse.", "ko");
      return;
    }
    if (!modeInfos().adresse) adr = "Retrait sur place";

    var sous = totalPanier();
    if (sous < livraison().minimum) { dire("Minimum de commande non atteint.", "ko"); return; }

    /* Canal de contact : choix explicite quand le vendeur en propose. */
    var canal = ETAT.contactClient || "";
    var tgi = document.getElementById("cTelegram");
    if (tgi) ETAT.idTelegram = tgi.value.trim();
    if (canauxContact().length) {
      if (!canal) {
        dire("Choisissez comment vous souhaitez être recontacté.", "ko");
        var bc = document.getElementById("blocContact"); if (bc && bc.scrollIntoView) bc.scrollIntoView({ block: "center" });
        return;
      }
      /* V213 : avec le bot de la boutique, l'identifiant est facultatif (relié après la commande). */
      if (canal === "telegram" && !utilisateurTelegram() && !/^[1-9][0-9]{4,19}$/.test(ETAT.idTelegram || "") &&
          !(lienBotBoutique() && !ETAT.idTelegram)) {
        dire("Indiquez votre ID Telegram numérique (pas votre @pseudo).", "ko");
        return;
      }
    }
    capturerSaisie();
    var repM = reponsesMetier();
    if (repM && repM.erreur) {
      dire(repM.erreur, "ko");
      var fm = document.getElementById(repM.champ); if (fm) fm.focus();
      return;
    }
    var canalValeur = canal === "telegram"
      ? (utilisateurTelegram() ? String(utilisateurTelegram().id) : (ETAT.idTelegram || ""))
      : (canal ? tel : "");

    ETAT.profil = {
      nom: nom, telephone: tel, adresse: adr,
      codePostal: v(f.cp), ville: v(f.ville), note: v(f.note),
      contact: canal, mode: ETAT.mode
    };
    ecrire(CLE.profil, ETAT.profil);

    var articles = ETAT.panier.map(function (x) {
      var p = articleDe(x.id);
      var o = optionDe(p, x.option);
      return {
        id: x.id, nom: p.nom, option: o ? o.nom : "", option_id: o ? o.id : "",
        prix: o ? o.prix : prixDe(p), qte: x.qte
      };
    });

    var corps = {
      articles: articles,
      nom: nom, telephone: tel, adresse: adr,
      codePostal: ETAT.profil.codePostal, ville: ETAT.profil.ville,
      mode: modeReception(),
      creneau: v(f.creneau),
      paiement: ETAT.paiement,
      codeParrain: ETAT.codeParrain,
      contact: canal,
      contactValeur: canalValeur,
      note: v(f.note),
      metier: repM || undefined,
      sousTotal: sous,
      frais: modeInfos().frais ? frais(sous) : 0,
      total: sous + (modeInfos().frais ? frais(sous) : 0),
      telegram: utilisateurTelegram() ? utilisateurTelegram().id : ""
    };

    var bouton = $("[data-envoyer-commande]");
    if (bouton) { bouton.disabled = true; bouton.textContent = "Enregistrement…"; }

    if (!API.enLigne) {
      try {
        var locale = creerCommandeLocale(corps);
        finir(locale);
      } catch (e) {
        if (bouton) { bouton.disabled = false; bouton.textContent = "Confirmer la commande"; }
        dire(e && e.message ? e.message : "La commande n'a pas pu être enregistrée sur cet appareil. Vérifiez l'espace disponible puis réessayez.", "ko");
      }
      return;
    }
    API.creerCommande(corps).then(function (r) {
      if (!r) throw new Error("La base n'a rien renvoyé.");
      finir({
        ref: r.ref || r.reference,
        jeton: r.suivi_jeton || r.jeton || "",
        etape: Number(r.etape || 0),
        cree_le: r.cree_le || new Date().toISOString(),
        /* Le total qui fait foi est celui recalculé par le serveur (prix, frais, stock). */
        remise_avoir: Number(r.remise_avoir) || 0,
        total: isFinite(Number(r.total)) && r.total !== null && r.total !== undefined && r.total !== "" ? Number(r.total) : corps.total,
        mode: corps.mode,
        adresse: corps.adresse,
        code_postal: corps.codePostal, ville: corps.ville,
        creneau: corps.creneau,
        frais: isFinite(Number(r.frais)) && r.frais !== null && r.frais !== undefined && r.frais !== "" ? Number(r.frais) : corps.frais,
        client_nom: corps.nom, client_tel: corps.telephone,
        paiement: corps.paiement, paye_etat: "attendu",
        verification: r.verification || undefined,
        contact_canal: corps.contact, contact_valeur: corps.contactValeur,
        articles: articles,
        demo: false
      });
    }).catch(function (e) {
      if (bouton) { bouton.disabled = false; bouton.textContent = "Confirmer la commande"; }
      dire("Commande refusée : " + e.message, "ko");
    });
  }

  /* En mode démonstration, la commande est écrite EN ENTIER
     dans le navigateur, dans la même forme que la gestion
     attend : c'est ce qui permet au futur commerçant d'ouvrir
     l'espace gestion et d'y voir ses commandes de test, sans
     aucune base de données. */
  function creerCommandeLocale(corps) {
    var c = {
      ref: uid("STV"),
      jeton: (typeof API.jeton === "function") ? API.jeton(12) : "demo",
      etape: 0,
      statut: "en_cours",
      paiement: corps.paiement || "especes",
      paye_etat: "attendu",
      client_nom: corps.nom,
      client_tel: corps.telephone,
      telegraph: "",
      adresse: corps.adresse,
      code_postal: corps.codePostal,
      ville: corps.ville,
      mode: corps.mode,
      creneau: corps.creneau,
      note: corps.note,
      metier: corps.metier || null,
      verification: (function () {
        if (!verifReglage()) return undefined;
        var cle = String(corps.telephone || "").replace(/\D/g, "").slice(-9), deja = lire("corner69.clients.verifies", []) || [];
        return cle.length === 9 && deja.indexOf(cle) !== -1 ? undefined : "a_faire";
      })(),
      contact_canal: corps.contact || "",
      contact_valeur: corps.contactValeur || "",
      contact: corps.contact || "",
      sous_total: corps.sousTotal,
      remise_parrainage: corps.remise || 0,
      code_parrain: corps.codeParrain || "",
      frais: corps.frais,
      total: corps.total,
      articles: corps.articles,
      cree_le: new Date().toISOString(),
      maj_le: new Date().toISOString(),
      demo: true
    };
    /* Un registre à part donne l'étape : la gestion et le livreur
       l'avancent, la boutique la relit. */
    etapesLocal = lire("corner69.commandes.demo", {}) || {};
    etapesLocal[c.ref] = c;
    if (!ecrire("corner69.commandes.demo", etapesLocal)) {
      throw new Error("Commande non enregistrée : le navigateur ne peut pas écrire dans son stockage local. Libérez de l'espace ou utilisez un autre navigateur, puis réessayez.");
    }
    var controle = lire("corner69.commandes.demo", {}) || {};
    if (!controle[c.ref] || controle[c.ref].ref !== c.ref) {
      throw new Error("Commande non confirmée : la vérification de l'enregistrement a échoué. Votre panier est conservé, vous pouvez réessayer.");
    }

    var refs = lire(CLE.mesRefs, []) || [];
    if (refs.indexOf(c.ref) === -1) refs.unshift(c.ref);
    ecrire(CLE.mesRefs, refs.slice(0, 20));
    return c;
  }
  var etapesLocal = null;

  function finir(c) {
    ETAT.mesRefs = [c.ref].concat(ETAT.mesRefs.filter(function (r) { return r !== c.ref; })).slice(0, 20);
    ecrire(CLE.mesRefs, ETAT.mesRefs);
    ETAT.monCode = null; /* V124 : le code personnel se crée à la première commande */
    ETAT.panier = [];
    enregistrerPanier();
    /* Les réponses « pour offrir », date, allergies… valent pour cette commande seulement. */
    ETAT.metier = { offrir: false, destinataire: "", tel: "", message: "", date: "", allergies: "", perso: "" };
    ETAT.suivi = c;
    if (window.STVSonBoutique) window.STVSonBoutique.declencher("commande");
    /* Le message au commerçant part de son côté (Telegram).
       Ici, si le client a choisi WhatsApp, on lui ouvre la
       discussion : c'est lui qui envoie, donc c'est permis. */
    if (window.Corner69Paiement) {
      var P = window.Corner69Paiement;
      var recapitulatif = P.messageClient(c, etapesRef());

      /* Au commerçant : sur le canal qu'il a activé. */
      notifierCommerçant(c, recapitulatif);
      /* Au client : sur celui qu'il a choisi. */
      notifierClientCommande(c, recapitulatif);

      /* Aucune ouverture automatique de WhatsApp : un bouton visible
         est proposé sur l'écran de confirmation (voir rendrePaiement). */
    }
    /* Le tunnel ne s'arrête pas à la commande : on enchaîne sur
       le paiement, comme dans le dépôt d'origine. La notification
       partira plus loin, à la confirmation. */
    /* Verrou anti double-appui : un second appui sur « Confirmer » ne doit
       pas déclencher le bouton WhatsApp qui prend sa place à l'écran. */
    ETAT.verrouClic = Date.now() + 900;
    ETAT.vue = "paiement";
    afficher();
    dire("Commande " + c.ref + " enregistrée", "ok");
    proposerTelegram(c);
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
    var racine = window.location.href.split("#")[0];
    try { history.replaceState(null, "", racine + "#/paiement"); } catch (e) {}
  }

  /* =======================================================
     COMMENTAIRE POUR LE LIVREUR
     Le commerçant écrit un mot que le livreur lira sur sa
     tournée : code de porte, étage, consigne. Il ne s'affiche
     jamais au client.
     ======================================================= */
  function messageLivreurDe(c) {
    var local = lire("corner69.messages.livreur", {}) || {};
    return local[c.ref] || c.message_livreur || "";
  }
  function ecrireMessageLivreur(ref, texte) {
    var local = lire("corner69.messages.livreur", {}) || {};
    local[ref] = String(texte || "").slice(0, 400);
    ecrire("corner69.messages.livreur", local);
  }

  function blocMessageLivreur(c) {
    return '<div class="bloc-champ" style="margin-top:11px">' +
      '<label class="etiquette" for="mLiv' + esc(c.ref) + '">' +
        'Mot pour le livreur (il ne le voit que sur sa tournée)</label>' +
      '<textarea class="champ" id="mLiv' + esc(c.ref) + '" rows="2" ' +
        'placeholder="Code porte 1234, 3e étage, laisser chez la voisine…">' +
        esc(messageLivreurDe(c)) + '</textarea>' +
    '</div>';
  }

  /* =======================================================
     RENDU — SUIVI
     ======================================================= */
  function etapesRef() {
    var defaut = window.CORNER69_REGLAGES.etapes;
    var source = ETAT.reglages && Array.isArray(ETAT.reglages.etapes) ? ETAT.reglages.etapes : [];
    return defaut.map(function (base, i) {
      var e = source[i] || {};
      var r = Object.assign({}, base || {}, e);
      if (i === 0) { r.label = "Commande reçue"; r.texte = "Nous avons bien reçu votre commande."; }
      if (i === 1) { r.label = "Commande en préparation"; r.texte = "Votre commande est validée par la boutique et en cours de préparation."; }
      return r;
    });
  }

  function notesLivreurClient(ref) {
    var toutes = lire("corner69.notes.client", {}) || {};
    return Array.isArray(toutes[ref]) ? toutes[ref] : [];
  }

  /* V126 : retrouver une commande passée depuis un autre appareil (référence + téléphone de la commande). */
  function formRetrouver() {
    if (!API.central) return "";
    return '<form class="info-bloc" id="formRetrouver" style="margin-top:14px"><h3>Retrouver une commande</h3>' +
      '<p class="form__aide">Commande passée depuis un autre appareil ? Saisissez sa référence et le téléphone utilisé : vous verrez son avancement (lecture seule).</p>' +
      '<label class="etiquette" for="rtRef">Référence</label><input class="champ" id="rtRef" autocomplete="off" style="text-transform:uppercase" value="' + esc(REF_LIEN) + '">' +
      '<label class="etiquette" for="rtTel">Téléphone de la commande</label><input class="champ" id="rtTel" type="tel" autocomplete="tel" value="' + esc((ETAT.profil && ETAT.profil.telephone) || "") + '">' +
      '<p class="form__aide" id="rtMsg" role="status"></p>' +
      '<button class="btn btn--accent" type="submit">Retrouver</button></form>';
  }
  function brancherRetrouver() {
    var f = $("#formRetrouver");
    if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var ref = $("#rtRef").value.trim().toUpperCase(), tel = $("#rtTel").value.trim(), msg = $("#rtMsg");
      if (!ref || tel.replace(/\D/g, "").length < 9) { msg.textContent = "Indiquez la référence et le téléphone de la commande."; return; }
      msg.textContent = "Recherche…";
      API.suivre(ref, tel).then(function (r) {
        if (!r || r.ok !== true) { msg.textContent = "Commande introuvable ou téléphone différent de celui de la commande."; return; }
        ETAT.profil = ETAT.profil || {};
        if (!ETAT.profil.telephone) { ETAT.profil.telephone = tel; ecrire(CLE.profil, ETAT.profil); }
        ETAT.mesRefs = [ref].concat(ETAT.mesRefs.filter(function (x) { return x !== ref; })).slice(0, 20);
        ecrire(CLE.mesRefs, ETAT.mesRefs);
        rendreSuivi();
      }).catch(function (e) { msg.textContent = (e && e.statut === 429 && e.message) ? e.message : "Recherche impossible pour l'instant. Réessayez."; });
    });
  }

  /* Chantier 1 (carte du suivi) : une seule minuterie / carte / écouteur à la fois. */
  var nettoyerSuiviPosition = null;
  /* V184 : lien « Suivre ma commande » reçu sur Telegram (…?ref=XXX#suivi). Commande déjà connue sur cet
     appareil : elle s'affiche en premier. Sinon, la référence est pré-remplie et seul le téléphone est demandé. */
  var REF_LIEN = (function () {
    try { var r = new URLSearchParams(location.search).get("ref") || ""; return /^[A-Za-z0-9-]{4,40}$/.test(r) ? r.toUpperCase() : ""; } catch (e) { return ""; }
  }());
  function rendreSuivi() {
    if (nettoyerSuiviPosition) { try { nettoyerSuiviPosition(); } catch (e) {} nettoyerSuiviPosition = null; }
    var host = $("#suiviContenu");
    if (REF_LIEN && ETAT.mesRefs.indexOf(REF_LIEN) > 0) ETAT.mesRefs = [REF_LIEN].concat(ETAT.mesRefs.filter(function (r) { return r !== REF_LIEN; }));
    if (REF_LIEN && ETAT.mesRefs.indexOf(REF_LIEN) === -1 && API.central) {
      host.innerHTML = formRetrouver();
      brancherRetrouver();
      var tel = $("#rtTel"); if (tel) { try { tel.focus({ preventScroll: true }); } catch (e) {} }
      return;
    }
    if (!ETAT.mesRefs.length) {
      host.innerHTML = '<div class="vide"><p class="vide__ico">🧾</p><p>Aucune commande pour l\'instant.</p></div>' +
        '<button class="btn btn--accent btn--large" type="button" data-aller="boutique">Commander</button>' + formRetrouver();
      brancherRetrouver();
      return;
    }
    host.innerHTML = '<div class="squelette" style="height:110px"></div>';
    var ref = ETAT.mesRefs[0];
    chercherSuivi(ref).then(function (c) {
      if (!c) {
        var telConnu = ETAT.profil && ETAT.profil.telephone;
        host.innerHTML = '<div class="bandeau bandeau--alerte">' +
          (API.enLigne && !telConnu
            ? 'Pour protéger vos informations, renseignez le numéro de téléphone utilisé lors de la commande dans votre compte, puis revenez au suivi.'
            : 'Commande introuvable ou coordonnées non reconnues. Vérifiez le numéro de téléphone utilisé lors de la commande.') +
          '</div>' +
          '<button class="btn btn--fantome" type="button" data-oublier-ref>Oublier cette référence</button>' + formRetrouver();
        brancherRetrouver();
        var b = $("[data-oublier-ref]");
        if (b) b.addEventListener("click", function () {
          ETAT.mesRefs = ETAT.mesRefs.filter(function (r) { return r !== ref; });
          ecrire(CLE.mesRefs, ETAT.mesRefs);
          rendreSuivi();
        });
        return;
      }
      ETAT.suivi = c;
      var et = etapesRef();
      if (c.mode === "envoi") {
        et[2] = Object.assign({}, et[2], { label: "Colis prêt à expédier", texte: "Votre colis est préparé et attend son expédition." });
        et[3] = Object.assign({}, et[3], { label: "Colis expédié", texte: "Votre colis a été remis au transporteur." });
      }
      /* V115 : en retrait / meet-up il n'y a pas de livreur « en route » : les étapes le disent. */
      if (c.mode === "meetup") {
        et[2] = Object.assign({}, et[2], { label: "Prête pour le retrait", texte: "Votre commande est prête. La boutique vous communique le point de rendez-vous." });
        et[3] = Object.assign({}, et[3], { label: "Rendez-vous en cours", texte: "La boutique vous attend au point de rendez-vous convenu." });
        et[4] = Object.assign({}, et[4], { label: "Remise effectuée", texte: "Commande remise en main propre. Merci et à bientôt !" });
      }
      /* Parcours par métier (étape 2) : « En préparation » (cuisine) ou « En confection » selon le métier. */
      if (window.STVParcours) {
        var rM = ETAT.reglages || {}, vM = window.STVParcours.vocabulaire(rM, (rM.infos && rM.infos.secteur) || document.documentElement.getAttribute("data-sector") || "");
        var e1 = window.STVParcours.etapeSuivi(vM, 1);
        if (e1) et[1] = Object.assign({}, et[1], e1);
      }
      var i = Math.max(0, Math.min(et.length - 1, Number(c.etape || 0)));
      /* V210 : commande annulée (bot, tableau de bord ou vérification refusée) : plus de frise « Commande reçue ». */
      var annulee = ["annulee", "refusee"].indexOf(String(c.statut || "")) >= 0;
      var paiement = window.Corner69Paiement;
      if (paiement && paiement.texteReception) et[0] = Object.assign({}, et[0], { texte: paiement.texteReception(c) });
      var etatPaiement = paiement ? paiement.etatDe(c) : "attendu";
      var libellePaiement = paiement && paiement.etats[etatPaiement] ? paiement.libelleEtat(c) : "Paiement en attente";
      var classePaiement = paiement && paiement.etats[etatPaiement] ? paiement.etats[etatPaiement].classe : "att";
      host.innerHTML =
        '<div class="suivi-tete">' +
          (annulee ? '<span class="anneau anneau--annulee" style="--pct:100"><span>✕</span></span>'
            : '<span class="anneau" style="--pct:' + Math.round(((i + 1) / et.length) * 100) + '"><span>' + (i + 1) + '/' + et.length + '</span></span>') +
          '<span><span class="suivi-tete__ref">' + esc(c.ref) + '</span>' +
          '<p class="suivi-tete__etat"' + (annulee ? ' data-suivi-annulee' : '') + '>' + (annulee ? "❌ Commande annulée" : esc(et[i].label)) + '</p>' +
          '<span class="suivi-tete__ref">' + esc(dateCourte(c.cree_le)) + ' · ' + euros(c.total) + '</span>' +
          '<span class="etat-paie etat-paie--' + esc(classePaiement) + '">💳 ' + esc(libellePaiement) + '</span></span>' +
        '</div>' +
        (annulee ? '<div class="bandeau bandeau--alerte suivi-annulee" role="status">❌ Cette commande a été annulée par la boutique' +
            (c.maj_le ? ' (' + esc(dateCourte(c.maj_le)) + ' à ' + heure(c.maj_le) + ')' : '') +
            '. Pour toute question, contactez-la directement.</div>' : '<ol class="frise">' + et.map(function (e, k) {
          var classe = k < i ? "etape etape--faite" : (k === i ? "etape etape--faite etape--courante" : "etape etape--avenir");
          return '<li class="' + classe + '">' +
            '<span class="etape__point">' + esc(e.emoji) + '</span>' +
            '<span><span class="etape__titre">' + esc(e.label) + '</span>' +
            '<p class="etape__txt">' + esc(k <= i ? e.texte : "À venir") + '</p>' +
            (k === i ? '<p class="etape__heure">mise à jour ' + heure(c.maj_le || c.cree_le) + '</p>' : '') +
            '</span></li>';
        }).join("") + '</ol>') +
        (!annulee && pushSuiviPossible(c, i, et.length) ? '<div id="pushSuivi" class="push-suivi" aria-live="polite"></div>' : '') +
        '<div class="info-bloc" style="margin-top:6px"><h3>Articles</h3>' +
          (c.articles || []).map(function (a) {
            return '<p>' + a.qte + ' × ' + esc(a.nom) + (a.option ? " (" + esc(a.option) + ")" : "") + ' — ' + euros(a.prix * a.qte) + '</p>';
          }).join("") +
          '<p style="margin-top:8px">' + (c.mode === "meetup" ? "Remise : retrait en main propre" : "Adresse : " + esc(adresseComplete(c))) + '</p></div>' +
        (annulee ? "" : zonePositionHtml(c)) +
        (!API.enLigne ? (function () {
          var messages = notesLivreurClient(c.ref);
          return messages.length
            ? '<section class="info-bloc" style="margin-top:12px"><h3>Messages du livreur</h3>' +
              messages.map(function (m) {
                return '<article class="note-livreur-client"><p>' + esc(m.texte || "") + '</p>' +
                  '<small>' + esc(m.livreur || "Livreur") + ' · ' + esc(heure(m.date)) + '</small></article>';
              }).join("") + '</section>'
            : '';
        })() : '<div id="notesLivreurLigne"></div>') +
        (c.ref && c.jeton
          ? '<button class="btn btn--accent" type="button" data-ajouter-panier style="width:100%;margin-top:12px">🔁 Recommander la même chose</button>'
          : "");
      remplirPushSuivi(c);
      /* V213 : suivi Telegram à activer (identifiant laissé vide à la commande) : un bouton, et c'est relié. */
      var lienAct = lienActivationTelegram(c);
      if (lienAct && !annulee) host.insertAdjacentHTML("afterbegin", '<div class="info-bloc suivi-tg" style="border:2px solid var(--c-accent);margin-bottom:14px">' +
        '<h3>📲 Recevez chaque étape sur Telegram</h3><p class="plomb">Un geste : le bot de la boutique s’ouvre et relie cette commande à votre Telegram. Rien à recopier.</p>' +
        '<a class="btn btn--accent btn--large" target="_blank" rel="noopener noreferrer" data-activer-tg href="' + esc(lienAct) + '">Activer le suivi Telegram</a></div>');
      /* V172 : nouveau client → instructions de vérification d'identité en tête du suivi. */
      var blocV = blocVerificationClient(c);
      if (blocV) { host.insertAdjacentHTML("afterbegin", blocV); etatVerifBoutique(); }
      /* Connecté : l'historique des notes du livreur vient du serveur central,
         lu avec le jeton de suivi de CETTE commande (aucune lecture locale). */
      var zonePosition = $("#positionLivreurClient");
      var positionSuiviEnCours = false;
      var minuteriePosition = null;
      var cartePositionClient = null, marqueurPositionClient = null, leafletPositionPromise = null;
      var dernierePositionFraiche = 0, derniereHeurePosition = null;
      /* Si aucune lecture serveur récente n'a confirmé la position (réseau coupé, onglet en
         arrière-plan…), elle est signalée comme non actualisée et le repère est atténué. */
      function signalerPositionPerimee() {
        if (!cartePositionClient || !dernierePositionFraiche || Date.now() - dernierePositionFraiche < 45000) return;
        var h = zonePosition && zonePosition.querySelector("[data-position-horodatage]");
        if (h) { h.textContent = "⚠️ Position non actualisée depuis " + heure(derniereHeurePosition) + " : en attente d’une nouvelle position du livreur."; h.classList.add("position-perimee"); }
        if (marqueurPositionClient && marqueurPositionClient.setOpacity) marqueurPositionClient.setOpacity(0.35);
      }
      function retirerCartePosition() {
        if (cartePositionClient) { try { cartePositionClient.remove(); } catch (e) {} }
        cartePositionClient = null; marqueurPositionClient = null; dernierePositionFraiche = 0;
      }
      function chargerCartePositionClient() {
        if (window.L && window.L.map) return Promise.resolve(window.L);
        if (leafletPositionPromise) return leafletPositionPromise;
        leafletPositionPromise = new Promise(function (resolve, reject) {
          if (!document.querySelector('link[data-corner69-leaflet="client"]')) {
            var css = document.createElement("link");
            css.rel = "stylesheet";
            css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
            css.crossOrigin = "";
            css.setAttribute("data-corner69-leaflet", "client");
            document.head.appendChild(css);
          }
          var script = document.createElement("script");
          script.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
          script.crossOrigin = "";
          var delai = window.setTimeout(function () { leafletPositionPromise = null; reject(new Error("Carte indisponible")); }, 12000);
          script.onload = function () { window.clearTimeout(delai); window.L && window.L.map ? resolve(window.L) : reject(new Error("Carte indisponible")); };
          script.onerror = function () { window.clearTimeout(delai); leafletPositionPromise = null; reject(new Error("Carte indisponible")); };
          document.head.appendChild(script);
        });
        return leafletPositionPromise;
      }
      function afficherPositionSurCarte(lat, lng, maj) {
        if (!zonePosition || !zonePosition.isConnected) return Promise.resolve(false);
        var carteHost = zonePosition.querySelector("[data-carte-position-livreur]");
        if (!carteHost) {
          zonePosition.innerHTML = '<h3>Position du livreur</h3><p data-position-horodatage></p>' +
            '<div data-carte-position-livreur role="img" aria-label="Carte indiquant la dernière position transmise par le livreur" style="height:240px;min-height:200px;border-radius:12px;overflow:hidden;background:#eee"></div>' +
            '<p class="r-aide" data-tuiles-ko hidden>Le fond de carte ne se charge pas sur ce réseau. <a data-lien-position target="_blank" rel="noopener" href="#">Ouvrir la position dans Google Maps</a>.</p>' +
            '<p class="r-aide">Position indicative, actualisée automatiquement lorsque cette page est ouverte.</p>' +
            '<button class="btn btn--fantome" type="button" data-actualiser-position>Actualiser la position</button>';
          carteHost = zonePosition.querySelector("[data-carte-position-livreur]");
        }
        var horodatage = zonePosition.querySelector("[data-position-horodatage]");
        /* V275 : le livreur a pu quitter son application (le GPS d'une page s'arrête en arrière-plan) :
           on garde sa dernière position, avec son âge, au lieu de la faire disparaître. */
        var ageMin = Math.floor(Math.max(0, Date.now() - Date.parse(maj || "")) / 60000);
        var ancienne = isFinite(ageMin) && ageMin >= 1;
        if (horodatage) {
          horodatage.textContent = ancienne
            ? "📍 Dernière position connue à " + heure(maj) + " (il y a " + ageMin + " min). Le livreur a quitté son application ou n’a plus de réseau : elle se mettra à jour dès son retour."
            : "Dernière position reçue : " + heure(maj);
          horodatage.classList.toggle("position-perimee", ancienne);
        }
        var lienPos = zonePosition.querySelector("[data-lien-position]");
        if (lienPos) lienPos.href = "https://www.google.com/maps?q=" + encodeURIComponent(lat + "," + lng);
        dernierePositionFraiche = Date.now(); derniereHeurePosition = maj;
        return chargerCartePositionClient().then(function (L) {
          if (!zonePosition || !zonePosition.isConnected) return false;
          var host = zonePosition.querySelector("[data-carte-position-livreur]");
          if (!host) return false;
          if (!cartePositionClient) {
            cartePositionClient = L.map(host, { scrollWheelZoom: false, zoomControl: true }).setView([lat, lng], 15);
            var tuiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
              maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
            }).addTo(cartePositionClient);
            tuiles.once("tileerror", function () {
              var note = zonePosition && zonePosition.querySelector("[data-tuiles-ko]");
              if (note) note.hidden = false;
            });
            marqueurPositionClient = L.marker([lat, lng], { opacity: ancienne ? 0.55 : 1 }).addTo(cartePositionClient).bindPopup("Dernière position du livreur");
          } else {
            marqueurPositionClient.setLatLng([lat, lng]);
            if (marqueurPositionClient.setOpacity) marqueurPositionClient.setOpacity(ancienne ? 0.55 : 1);
            cartePositionClient.panTo([lat, lng], { animate: true, duration: 0.5 });
          }
          window.setTimeout(function () { if (cartePositionClient) cartePositionClient.invalidateSize(); }, 80);
          return true;
        }).catch(function () {
          var host = zonePosition && zonePosition.querySelector("[data-carte-position-livreur]");
          if (host) host.innerHTML = '<p style="padding:12px">La carte ne peut pas être chargée. <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng) + '">Ouvrir la position dans Google Maps</a>.</p>';
          return false;
        });
      }
      function actualiserPositionLivreur() {
        if (!zonePosition || positionSuiviEnCours || !window.Corner69CourierAPI || !window.Corner69CourierAPI.positionSuivi) return;
        positionSuiviEnCours = true;
        var bouton = zonePosition.querySelector("[data-actualiser-position]");
        if (bouton) bouton.disabled = true;
        window.Corner69CourierAPI.positionSuivi(c.ref, c.jeton).then(function (r) {
          if (!zonePosition || !zonePosition.isConnected) return;
          if (r && r.poll === false) {
            if (minuteriePosition) { window.clearInterval(minuteriePosition); minuteriePosition = null; }
            retirerCartePosition();
            zonePosition.innerHTML = '<h3>Position du livreur</h3><p>Le commerçant a désactivé le partage GPS pour cette boutique.</p>';
            return;
          }
          if (r && r.active && r.position) {
            var lat = Number(r.position.lat), lng = Number(r.position.lng);
            if (isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
              return afficherPositionSurCarte(lat, lng, r.position.maj_le);
            }
          }
          retirerCartePosition();
          zonePosition.innerHTML = '<h3>Position du livreur</h3><p>' + (r && r.reason === 'not_shipped' ? 'La position du livreur sera visible dès que votre commande sera en route.' : r && r.reason === 'order_closed' ? 'Cette commande est terminée : le suivi n’est plus disponible.' : 'Le livreur n’a pas encore partagé sa position. Elle apparaîtra ici dès qu’il sera en route et actif sur son téléphone.') + '</p><button class="btn btn--fantome" type="button" data-actualiser-position>Actualiser la position</button>';
        }).catch(function () {
          retirerCartePosition();
          if (zonePosition && zonePosition.isConnected) zonePosition.innerHTML = '<h3>Position du livreur</h3><p>Le suivi GPS n’est pas disponible pour cette commande. Vérifiez votre connexion et réessayez.</p><button class="btn btn--fantome" type="button" data-actualiser-position>Réessayer</button>';
        }).then(function () {
          positionSuiviEnCours = false;
          /* Le bouton de la carte restait grisé après une lecture réussie. */
          var b = zonePosition && zonePosition.querySelector("[data-actualiser-position]");
          if (b) b.disabled = false;
        });
      }
      if (zonePosition && zonePosition.getAttribute("data-mode-carte") === "reel") {
        zonePosition.addEventListener("click", function (event) {
          if (event.target && event.target.closest("[data-actualiser-position]")) actualiserPositionLivreur();
        });
        /* La vue Suivi est masquée (pas retirée) quand le client va sur un autre onglet :
           pas de lecture serveur tant que la zone n'est pas réellement visible. */
        var zoneVisible = function () { return !document.hidden && zonePosition.isConnected && zonePosition.offsetParent !== null; };
        var auRetour = function () {
          if (!zonePosition.isConnected) return;
          signalerPositionPerimee();
          if (zoneVisible() && minuteriePosition) actualiserPositionLivreur();
        };
        var arreterSuiviPosition = function () {
          if (minuteriePosition) { window.clearInterval(minuteriePosition); minuteriePosition = null; }
          document.removeEventListener("visibilitychange", auRetour);
          retirerCartePosition();
        };
        nettoyerSuiviPosition = arreterSuiviPosition;
        document.addEventListener("visibilitychange", auRetour);
        actualiserPositionLivreur();
        /* Actualisation automatique toutes les 15 secondes, uniquement lorsque
           la fiche est encore affichée et que l'onglet est visible. */
        minuteriePosition = window.setInterval(function () {
          if (!zonePosition.isConnected) { arreterSuiviPosition(); return; }
          signalerPositionPerimee();
          if (zoneVisible()) actualiserPositionLivreur();
        }, 15000);
      }
      /* Le client peut aussi rafraîchir la position sans recharger toute sa page. */
      var zoneNotes = $("#notesLivreurLigne");
      if (zoneNotes && c.jeton && window.Corner69CourierAPI && window.Corner69CourierAPI.central) {
        window.Corner69CourierAPI.notesSuivi(c.ref, c.jeton).then(function (r) {
          if (!r.notes || !r.notes.length) return;
          zoneNotes.innerHTML = '<section class="info-bloc" style="margin-top:12px"><h3>Messages du livreur</h3>' +
            r.notes.map(function (m) {
              return '<article class="note-livreur-client"><p>' + esc(m.texte || "") + '</p><small>' +
                esc(m.livreur || "Livreur") + ' · ' + esc(heure(m.date)) + '</small></article>';
            }).join("") + '</section>';
        }).catch(function () {});
      }
      var b2 = $("[data-ajouter-panier]");
      if (b2) b2.addEventListener("click", function () {
        /* V213 : même produit ET même variante ; un article qui n'est plus en vente est signalé, pas ajouté en silence. */
        var faits = 0, absents = 0;
        (c.articles || []).forEach(function (a) {
          var p = articleDe(a.id);
          if (!p || enRupture(p)) { absents++; return; }
          ajouter(a.id, a.option_id || null, a.qte); faits++;
        });
        if (!faits) { dire("Ces articles ne sont plus disponibles.", "ko"); return; }
        aller(absents ? "panier" : "commander");
        if (absents) dire(absents + " article" + (absents > 1 ? "s ne sont" : " n’est") + " plus disponible" + (absents > 1 ? "s" : "") + " : le reste est dans votre panier.", "ko");
      });
    });
  }

  /* V186 — « Me prévenir sur ce téléphone » : notification à chaque étape, même application fermée.
     Seulement sur la boutique en ligne, pour une commande suivie avec son jeton et pas encore terminée. */
  function pushSuiviPossible(c, i, n) {
    if (!API.enLigne || !c || !c.ref || !c.jeton || !window.STVPush || !window.STVPush.enLigne) return false;
    if (fonctionBoutique("notifications") === false) return false;
    if (["livree", "annulee", "archivee", "refusee"].indexOf(String(c.statut || "")) >= 0) return false;
    return i < n - 1;
  }
  function refsPush() { var l = lire("stv.push.refs", []); return Array.isArray(l) ? l : []; }
  function remplirPushSuivi(c) {
    var z = $("#pushSuivi");
    if (!z) return;
    var slug = (window.CORNER69_TENANT && window.CORNER69_TENANT.slug) || "";
    window.STVPush.etat().then(function (etat) {
      if (!z.isConnected) return;
      if (etat === "indisponible") { z.remove(); return; }
      if (etat === "ios-installer") {
        z.innerHTML = '<p class="push-suivi__aide">🔔 Pour être prévenu à chaque étape : <b>Partager → Sur l’écran d’accueil</b>, puis ouvrez la boutique depuis son icône.</p>';
        return;
      }
      if (etat === "refuse") { z.innerHTML = '<p class="push-suivi__aide">🔕 Notifications bloquées : autorisez-les dans les réglages du téléphone pour être prévenu.</p>'; return; }
      if (etat === "actif" && refsPush().indexOf(c.ref) >= 0) { z.innerHTML = '<p class="push-suivi__ok">🔔 Vous serez prévenu sur ce téléphone à chaque étape.</p>'; return; }
      z.innerHTML = '<button class="btn btn--fantome btn--mini push-suivi__btn" type="button">🔔 Me prévenir sur ce téléphone</button>';
      z.querySelector("button").addEventListener("click", function (ev) {
        var b = ev.currentTarget; b.disabled = true; b.textContent = "Activation…";
        window.STVPush.activerClient(slug, c.ref, c.jeton).then(function () {
          var l = refsPush().filter(function (r) { return r !== c.ref; }); l.unshift(c.ref);
          ecrire("stv.push.refs", l.slice(0, 20));
          z.innerHTML = '<p class="push-suivi__ok">🔔 C’est activé : vous serez prévenu sur ce téléphone à chaque étape.</p>';
        }).catch(function (e) {
          z.innerHTML = '<p class="push-suivi__aide">' + esc((e && e.message) || "Activation impossible pour l’instant.") + '</p>';
        });
      });
    });
  }

  /* Chantier 1 : la zone « Position du livreur » est séparée de la lecture de la position.
     - réel : suivi connecté (jeton de la commande + API livreur centrale) → lecture serveur ;
     - démo : zone cartographique explicitement « Démonstration », AUCUNE position simulée ;
     - indisponible : connecté mais sans jeton / sans API centrale → explication.
     Le retrait en main propre n'a pas de livreur : pas de zone en démo / indisponible. */
  function modeCartePosition(c) {
    if (API.enLigne && c.ref && c.jeton && window.Corner69CourierAPI && window.Corner69CourierAPI.central) return "reel";
    if (c.mode === "meetup" || c.mode === "envoi") return "";
    return API.enLigne ? "indisponible" : "demo";
  }
  function zonePositionHtml(c) {
    var mode = modeCartePosition(c);
    if (mode === "reel") {
      return '<section class="info-bloc" id="positionLivreurClient" data-mode-carte="reel" style="margin-top:12px"><h3>Position du livreur</h3><p>Vérification de la disponibilité du suivi…</p><button class="btn btn--fantome" type="button" data-actualiser-position>Actualiser la position</button></section>';
    }
    if (!mode) return "";
    var demo = mode === "demo";
    return '<section class="info-bloc" id="positionLivreurClient" data-mode-carte="' + mode + '" style="margin-top:12px"><h3>Position du livreur</h3>' +
      '<div class="carte-attente" role="img" aria-label="' + (demo ? "Zone de carte de démonstration, sans position réelle" : "Zone de carte, position indisponible") + '">' +
        (demo ? '<span class="carte-attente__badge">Démonstration</span>' : '') +
        '<span class="carte-attente__txt">' + (demo ? "📍 Aucune position simulée" : "📍 Position indisponible") + '</span></div>' +
      '<p>' + (demo
        ? "Mode démonstration : la position réelle du livreur s’affiche ici uniquement lorsque la boutique est en ligne, que le commerçant a activé le suivi GPS et que le livreur partage sa position pendant la livraison."
        : "Le suivi de position n’est pas disponible pour cette commande sur cet appareil. Ouvrez le suivi depuis le lien reçu après votre commande pour voir la position du livreur, si la boutique l’a activée.") + '</p></section>';
  }

  function chercherSuivi(ref) {
    if (!API.enLigne) {
      var local = lire("corner69.commandes.demo", {}) || {};
      var e = local[ref];
      if (!e) return Promise.resolve(null);
      var c = {};
      for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k)) c[k] = e[k];
      c.ref = ref;
      c.demo = true;
      /* L'étape a pu être avancée depuis la gestion ou la tournée :
         on relit la valeur courante, pas celle de la commande. */
      if (typeof e.etape !== "undefined") c.etape = Number(e.etape || 0);
      if (e.statut) c.statut = e.statut;
      return Promise.resolve(c);
    }
    var contact = ETAT.profil && ETAT.profil.telephone
      ? ETAT.profil.telephone : "";
    /* Central : l'accès se prouve par le jeton de suivi gardé sur cet appareil, pas par le téléphone. */
    if (!contact && !API.central) return Promise.resolve(null);
    return API.suivre(ref, contact).then(function (r) {
      if (!r || r.ok !== true) return null;
      return r;
    }).catch(function () { return null; });
  }

  /* =======================================================
     RENDU — AVIS
     ======================================================= */
  function rendreAvis() {
    var l = ETAT.avis || [];
    /* Central : seuls les avis publiés par le commerçant s'affichent ; le formulaire est réservé aux commandes livrées. */
    if (API.central) {
      var formC = $("#avisTexte") && $("#avisTexte").closest(".info-bloc");
      if (formC && !formC.querySelector(".avis-note-central")) {
        var note = document.createElement("p"); note.className = "form__aide avis-note-central";
        note.textContent = "Réservé aux clients dont la commande a été livrée. Votre avis est publié après relecture.";
        formC.insertBefore(note, formC.firstChild);
      }
    }
    $("#avisListe").innerHTML = l.length
      ? l.map(function (a) {
        var n = Number(a.note) || 0;
        return '<article class="avis">' +
          '<div class="avis__tete"><span class="avis__auteur">' + esc(a.auteur || "Anonyme") + '</span>' +
          '<span class="avis__etoiles">' + "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n) + '</span></div>' +
          '<p class="avis__texte">' + esc(a.texte || "") + '</p>' +
          '<p class="avis__date">' + dateCourte(a.cree_le) + '</p></article>';
      }).join("")
      : '<div class="vide"><p class="vide__ico">💬</p><p>Soyez le premier à donner votre avis.</p></div>';
  }

  function envoyerAvis() {
    var note = ETAT.avisEnCours;
    if (note < 1) { dire("Choisissez une note.", "ko"); return; }
    var texte = $("#avisTexte").value.trim();
    if (texte.length < 5) { dire("Écrivez quelques mots de plus.", "ko"); return; }
    var que = $("#avisQui").value;
    var auteur = (que === "moi" && utilisateurTelegram()) ? utilisateurTelegram().prenom : ETAT.profil.nom || "Client";

    if (!API.enLigne) {
      /* Comme dans le produit : l'avis attend la relecture de la boutique (onglet « Avis et parrainage » de la gestion). */
      var attente = lire("corner69.avis.attente", []) || [];
      attente.unshift({ note: note, auteur: auteur, texte: texte, ref: ETAT.mesRefs[0] || "", cree_le: new Date().toISOString() });
      ecrire("corner69.avis.attente", attente.slice(0, 50));
      $("#avisTexte").value = "";
      ETAT.avisEnCours = 0;
      rendreAvis();
      majEtoiles();
      dire("Merci, votre avis sera publié après relecture par la boutique.", "ok");
      return;
    }
    API.laisserAvis(note, auteur, texte, ETAT.mesRefs[0] || null).then(function () {
      dire("Merci, votre avis sera publié après relecture.", "ok");
      $("#avisTexte").value = "";
      ETAT.avisEnCours = 0;
      majEtoiles();
      return API.avis().then(function (l) { if (l) { ETAT.avis = l; rendreAvis(); } });
    }).catch(function (e) { dire("Avis non envoyé : " + e.message, "ko"); });
  }

  function majEtoiles() {
    $$("#etoiles .etoile").forEach(function (b, i) {
      b.setAttribute("aria-pressed", (i + 1) <= ETAT.avisEnCours ? "true" : "false");
      b.textContent = (i + 1) <= ETAT.avisEnCours ? "★" : "☆";
    });
  }

  /* =======================================================
     RENDU — INFOS
     ======================================================= */
  function blocInfosReception(l) {
    var ouverts = modesOuverts(), h = "";
    var creneaux = (l.creneaux || []).filter(function (c) { return String(c || "").trim(); });
    if (ouverts.indexOf("livraison") !== -1 || ouverts.indexOf("envoi") !== -1) {
      var fr = Number(l.frais) || 0, seuil = Number(l.gratuiteAPartirDe) || 0, mini = Number(l.minimum) || 0;
      h += '<div class="info-bloc"><h3>' + (ouverts.indexOf("livraison") !== -1 ? "Livraison" : "Envoi") + '</h3>' +
        (l.zone ? '<p>Zone : ' + esc(l.zone) + '</p>' : '') +
        '<p>' + (fr > 0 ? 'Frais : ' + euros(fr) + (seuil > 0 ? ' · offerts dès ' + euros(seuil) : '') : 'Frais de livraison offerts') + '</p>' +
        (mini > 0 ? '<p>Minimum de commande : ' + euros(mini) + '</p>' : '') +
        (creneaux.length ? '<p>Créneaux : ' + esc(creneaux.join(" · ")) + '</p>' : '') + '</div>';
    }
    if (ouverts.indexOf("meetup") !== -1) {
      var lieu = lieuMeetup();
      h += '<div class="info-bloc"><h3>Retrait sur place</h3>' +
        '<p>' + (lieu ? 'Lieu : ' + esc(lieu) : 'Le lieu vous est précisé après votre commande.') + '</p>' +
        (creneaux.length && ouverts.indexOf("livraison") === -1 ? '<p>Créneaux : ' + esc(creneaux.join(" · ")) + '</p>' : '') + '</div>';
    }
    return h;
  }

  function rendreInfos() {
    var r = ETAT.reglages || {};
    var i = r.infos || {};
    var l = r.livraison || {};
    $("#infosContenu").innerHTML =
      '<h1 class="titre">Infos pratiques</h1>' +
      /* Audit des réglages : le slogan seul (les horaires ont leur bloc), et la livraison
         n'est décrite que si le commerçant la propose ; le lieu du retrait est enfin affiché. */
      (r.slogan ? '<p class="plomb">' + esc(r.slogan) + '</p>' : '') +
      blocInfosReception(l) +
      '<div class="info-bloc"><h3>Horaires</h3><p>' + esc(r.baseline || i.horaires || "—") + '</p>' +
        '<p>' + esc(i.retrait || "") + '</p></div>' +
      '<div class="info-bloc"><h3>Paiement</h3><p>' + esc(i.paiement || (API.central && modesOuverts().length === 1 && modesOuverts()[0] === "envoi" ? "Le règlement vous est indiqué après votre commande." : "Paiement en espèces à la remise.")) + '</p></div>' +
      ((i.retour || !API.central) ? '<div class="info-bloc"><h3>Retour</h3><p>' + esc(i.retour || "14 jours.") + '</p></div>' : '') +
      (window.Corner69Contacts && ETAT.reglages && ETAT.reglages.contact
        ? window.Corner69Contacts.rangee(ETAT.reglages.contact)
        : "") +
      (typeof r.contact === "string" && r.contact ? '<div class="info-bloc"><h3>Boutique</h3><p>Contact : ' + esc(r.contact) + '</p></div>' : '') +
      /* V134 : « Mini app » et « en ligne ✅ » sont des termes techniques : ils n'ont rien à faire chez un client. */
      (tg ? '<button class="btn btn--fantome" type="button" data-fermer-mini-app>Fermer la mini app</button>' : '') +
      '<button class="btn btn--fantome" type="button" data-installer>Ajouter à l\'écran d\'accueil</button>';

    var f = $("[data-fermer-mini-app]");
    if (f) f.addEventListener("click", function () {
      if (tg && tg.close) tg.close();
    });
    var inst = $("[data-installer]");
    if (inst) inst.addEventListener("click", function () {
      /* Dans Telegram, ne pas créer un raccourci Telegram qui rouvre le bot.
         On guide le client vers Safari / son navigateur pour enregistrer la vraie vitrine. */
      if (tg) {
        if (window.STVGuideInstall && typeof window.STVGuideInstall.ouvrir === "function") {
          window.STVGuideInstall.ouvrir();
        } else {
          dire("Ouvrez d’abord cette boutique dans Safari, puis choisissez Partager → Sur l’écran d’accueil.", "");
        }
        return;
      }
      /* V185 : Android / Chrome / Edge — la vraie fenêtre d'installation quand le navigateur la propose. */
      if (window.STVPwa && window.STVPwa.estInstallee()) { dire("La boutique est déjà installée sur cet appareil.", ""); return; }
      if (window.STVPwa && window.STVPwa.peutInstaller()) {
        window.STVPwa.installer().then(function (r) { if (r === "installee") dire("Boutique ajoutée à votre écran d'accueil.", ""); });
        return;
      }
      dire(window.STVPwa && window.STVPwa.estIOS()
        ? "Dans Safari : touchez Partager (carré avec une flèche), puis « Sur l'écran d'accueil »."
        : "Ouvrez le menu de votre navigateur (⋮), puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».", "");
    });
  }

  /* V176 : vitrine fermée par la plateforme (fin d'essai ou abonnement arrêté). Les données restent intactes ;
     le suivi des commandes déjà passées reste accessible. */
  function afficherBoutiqueFermee() {
    var main = document.getElementById("contenu");
    if (!main || document.getElementById("boutiqueFermee")) return;
    var bloc = document.createElement("div");
    bloc.id = "boutiqueFermee";
    bloc.className = "vide";
    bloc.innerHTML = '<p class="vide__ico">🔒</p><h1 class="titre">Boutique momentanément fermée</h1>' +
      '<p class="plomb">Cette boutique ne prend pas de commandes pour le moment. Vous pouvez toujours suivre une commande déjà passée.</p>' +
      '<button class="btn btn--fantome" type="button" data-aller="suivi">Suivre ma commande</button>';
    main.insertBefore(bloc, main.firstChild);
    var vb = document.querySelector('.vue[data-vue="boutique"]');
    if (vb) vb.setAttribute("data-fermee", "1");
    document.documentElement.setAttribute("data-boutique-fermee", "1");
  }

  /* =======================================================
     PAGES LÉGALES (V175) : mentions, CGV, confidentialité,
     rédigées à partir des informations légales du commerçant.
     ======================================================= */
  var PAGES_LEGALES = [["mentions", "Mentions légales"], ["cgv", "CGV"], ["confidentialite", "Confidentialité"]];
  function legalActif(k) { var l=(ETAT.reglages||{}).liens_legaux||{}; return l[k] !== false; }
  function majLiensLegaux() {
    document.querySelectorAll("[data-legal-link]").forEach(function(a){var k=a.getAttribute("data-legal-link");a.hidden=!legalActif(k);});
  }
  function rendreLegal() {
    var host = $("#legalContenu"); if (!host) return;
    var L = window.STVLegal, r = ETAT.reglages || {};
    var pagesActives=PAGES_LEGALES.filter(function(p){return legalActif(p[0]);});
    if (!pagesActives.length) { host.innerHTML = ""; return; }
    var cle = pagesActives.some(function (p) { return p[0] === ETAT.legal; }) ? ETAT.legal : pagesActives[0][0];
    ETAT.legal = cle;
    if (!L) { host.innerHTML = '<p class="plomb">Page indisponible pour le moment.</p>'; return; }
    var m = r.mentions_legales || {}, manque = L.manquants(m);
    host.innerHTML =
      '<div class="filtres" role="tablist" aria-label="Pages légales">' + pagesActives.map(function (p) {
        return '<button class="puce" type="button" role="tab" data-aller="legal" data-legal="' + p[0] + '" aria-pressed="' + (p[0] === cle) + '" aria-selected="' + (p[0] === cle) + '">' + esc(p[1]) + '</button>';
      }).join("") + '</div>' +
      (manque.length ? '<div class="bandeau" style="margin-bottom:13px">Certaines informations légales de la boutique ne sont pas encore renseignées. Pour toute question, contactez la boutique.</div>' : '') +
      '<div class="legal">' + (cle === "cgv" ? L.cgv(m, r) : cle === "confidentialite" ? L.confidentialite(m, r) : L.mentions(m, r)) + '</div>';
  }

  /* =======================================================
     COMPTE
     ======================================================= */
  /* V210 : lien vers le bot Telegram de la boutique (nom public fourni par le serveur), avec « id_<boutique> »
     pour que le bot réponde par l'identifiant et un bouton de retour à la commande. */
  /* V219 : juste après « Commander », si le client a choisi Telegram sans identifiant, une fenêtre s'ouvre d'elle-même :
     un seul appui ouvre le bot de la boutique, qui relie la commande à son Telegram. (L'iPhone n'autorise pas
     l'ouverture d'une autre application sans appui : c'est donc l'appui le plus court possible.) Proposée une fois par commande. */
  function proposerTelegram(c) {
    /* V220 : « Dernière étape » propose le meilleur moyen d'être prévenu :
       - notifications de ce téléphone (Android, ou boutique installée sur iPhone) : un appui ;
       - téléphone déjà autorisé lors d'une commande précédente : relié tout seul, sans rien demander ;
       - Telegram si le client l'a choisi sans identifiant. */
    var lienTg = lienActivationTelegram(c);
    var slug = (window.CORNER69_TENANT && window.CORNER69_TENANT.slug) || "";
    var pushOk = !!(window.STVPush && slug && pushSuiviPossible(c, 0, 5));
    var deja = lire("stv.tg.propose", []); if (!Array.isArray(deja)) deja = [];
    if (deja.indexOf(c.ref) >= 0 || document.getElementById("tgFeuille")) return;
    var noterPush = function () { var l = refsPush().filter(function (r) { return r !== c.ref; }); l.unshift(c.ref); ecrire("stv.push.refs", l.slice(0, 20)); };
    (pushOk ? window.STVPush.etat() : Promise.resolve("indisponible")).then(function (etat) {
      if (etat === "actif") {
        // Autorisation déjà donnée sur ce téléphone : la nouvelle commande est suivie sans rien demander.
        window.STVPush.activerClient(slug, c.ref, c.jeton).then(function () { noterPush(); dire("🔔 Vous serez prévenu sur ce téléphone à chaque étape.", "ok"); }).catch(function () {});
        if (!lienTg) return;
      }
      var boutonPush = etat === "inactif";
      if (!boutonPush && !lienTg) return;
      ecrire("stv.tg.propose", [c.ref].concat(deja).slice(0, 20));
      var z = document.createElement("div");
      /* V226 : fenêtre repensée — logo (ou emoji choisi par le commerçant), commande reçue, frise des étapes,
         un seul gros bouton, Telegram en second choix, « Plus tard » discret. */
      z.className = "accueil-invite accueil-invite--v220 tg-feuille tg-feuille--v226" + (boutonPush ? " tg-feuille--push" : ""); z.id = "tgFeuille";
      z.setAttribute("role", "dialog"); z.setAttribute("aria-modal", "true"); z.setAttribute("aria-labelledby", "tgFeuilleTitre");
      var acc = (ETAT.reglages && ETAT.reglages.accueil) || {};
      var emoji = typeof acc.emoji_suivi === "string" ? acc.emoji_suivi.trim().slice(0, 8) : "";
      var logo = logoBoutique();
      var tuile = emoji ? '<div class="ai-logo ai-logo--txt tg-emoji" aria-hidden="true">' + esc(emoji) + '</div>'
        : logo ? '<img class="ai-logo" src="' + esc(logo) + '" alt="" referrerpolicy="no-referrer">'
        : '<div class="ai-logo ai-logo--txt tg-emoji" aria-hidden="true" data-ico-perso="' + (boutonPush ? "cloche" : "telegram") + '">' + (boutonPush ? "🔔" : "✈️") + '</div>';
      /* Icônes personnelles possibles : docs/icones/cloche.png et docs/icones/telegram.png (voir icones/LISEZMOI.md). */
      var icoCloche = '<i class="tg-ico" data-ico-perso="cloche" aria-hidden="true">🔔</i>';
      var icoTg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.9 4.6 18.7 19.7c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.4-.1-.6-.6-.2L6.5 13.5l-4.7-1.5c-1-.3-1-1 .2-1.5L20.5 3.4c.9-.3 1.6.2 1.4 1.2z"/></svg>';
      var etapesSuivi = [["✓", "Reçue"], ["👍", "Confirmée"], ["📦", "Prête"], ["🛵", "En route"], ["🎯", "Livrée"]];
      z.innerHTML =
        '<div class="accueil-invite__boite">' +
          '<button class="accueil-invite__fermer" type="button" data-tg-plus-tard aria-label="Fermer">×</button>' +
          '<div class="ai-tete">' + tuile +
            '<div><p class="ai-nom">' + esc(nomBoutique()) + '</p><p class="ai-sous tg-recue">✅ Commande <b>' + esc(c.ref) + '</b> reçue</p></div>' +
          '</div>' +
          '<p class="tg-eyebrow">Dernière étape</p>' +
          '<p class="accueil-invite__titre" id="tgFeuilleTitre">' + (boutonPush ? "Suivez votre commande en direct" : "Suivez votre commande sur Telegram") + '</p>' +
          '<ol class="tg-frise" aria-label="Étapes de votre commande">' + etapesSuivi.map(function (e, i) {
            return '<li class="' + (i === 0 ? "fait" : "") + '"><span>' + e[0] + '</span><small>' + e[1] + '</small></li>'; }).join("") + '</ol>' +
          '<p class="accueil-invite__txt tg-txt">' + (boutonPush
            ? "Une notification à chaque étape, directement sur ce téléphone. Rien à installer."
            : "Telegram s’ouvre sur le bot de la boutique : touchez <b>Démarrer</b>, c’est tout. Vous recevez chaque étape en message.") + '</p>' +
          '<div class="ai-actions">' +
            (boutonPush ? '<button class="btn btn--accent accueil-invite__ok" type="button" data-push-feuille>' + icoCloche + '<span>Activer les notifications</span></button>' : '') +
            (lienTg ? '<a class="btn ' + (boutonPush ? "btn--fantome tg-feuille__second" : "btn--accent accueil-invite__ok tg-ok-tg") + '" data-activer-tg data-tg-feuille-ok target="_blank" rel="noopener noreferrer" href="' + esc(lienTg) + '"><i class="tg-ico" data-ico-perso="telegram" aria-hidden="true">' + icoTg + '</i><span>' + (boutonPush ? "Plutôt sur Telegram" : "Ouvrir Telegram") + '</span></a>' : '') +
            '<button class="tg-plus-tard" type="button" data-tg-plus-tard>Plus tard</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(z);
      var fermer = function () { z.classList.remove("ouverte"); setTimeout(function () { z.remove(); }, 260); };
      z.addEventListener("click", function (ev) {
        if (ev.target === z || ev.target.closest("[data-tg-plus-tard]")) { ev.preventDefault(); fermer(); return; }
        if (ev.target.closest("[data-tg-feuille-ok]")) { setTimeout(fermer, 400); return; }
        var bp = ev.target.closest("[data-push-feuille]");
        if (bp) {
          bp.disabled = true; bp.textContent = "Activation…";
          window.STVPush.activerClient(slug, c.ref, c.jeton).then(function () {
            noterPush(); fermer(); dire("🔔 C’est activé : vous serez prévenu sur ce téléphone à chaque étape.", "ok");
          }).catch(function (e) {
            bp.disabled = false; bp.innerHTML = icoCloche + "<span>Activer les notifications</span>";
            dire((e && e.message) || "Activation impossible pour l’instant.", "ko");
          });
        }
      });
      requestAnimationFrame(function () { z.classList.add("ouverte"); });
    });
  }

  /* V213 : lien « Activer le suivi Telegram » d'une commande dont le client a choisi Telegram sans donner d'identifiant. */
  function lienActivationTelegram(c) {
    var T = window.CORNER69_TENANT || {}, bot = String(T.telegram_bot || "").replace(/^@/, ""), slug = String(T.slug || "");
    if (!c || c.contact_canal !== "telegram" || c.contact_valeur || !/^[A-Z0-9]{6,12}$/.test(String(c.ref || ""))) return "";
    return /^[A-Za-z0-9_]{5,64}$/.test(bot) && /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) ? "https://t.me/" + bot + "?start=s_" + c.ref + "_" + slug : "";
  }
  function lienBotBoutique() {
    var T = window.CORNER69_TENANT || {}, bot = String(T.telegram_bot || "").replace(/^@/, ""), slug = String(T.slug || "");
    if (!/^[A-Za-z0-9_]{5,64}$/.test(bot)) return "";
    return "https://t.me/" + bot + "?start=id" + (/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) ? "_" + slug : "");
  }
  function utilisateurTelegram() {
    if (!tg || !tg.initDataUnsafe || !tg.initDataUnsafe.user) return null;
    var u = tg.initDataUnsafe.user;
    return {
      id: String(u.id || ""),
      prenom: u.first_name || u.username || "Client",
      nom: u.last_name || "",
      pseudo: u.username ? "@" + u.username : "",
      photo: u.photo_url || "",
      langue: u.language_code || "fr"
    };
  }

  /* Le code du client : fabriqué par la base à sa première
     commande, puis affiché ici pour qu'il le partage. */
  function blocMonCode() {
    var r = (ETAT.reglages && ETAT.reglages.parrainage) || {};
    if (!r.actif) return "";
    if (!ETAT.monCode) {
      demanderMonCode();
      return '<div class="code-parrain"><span><span class="code-parrain__lbl">Mon code parrainage</span>' +
        '<span class="code-parrain__val">…</span></span></div>';
    }
    if (ETAT.monCode.attente) {
      return '<h2 class="titre--sec" style="margin:18px 0 10px">Parrainage</h2>' +
        '<div class="code-parrain"><span><span class="code-parrain__lbl">Mon code parrainage</span>' +
        '<span class="code-parrain__val">à venir</span></span></div>' +
        '<p class="code-parrain__aide">Votre code personnel se crée à votre première commande. ' +
        'Partagez-le ensuite : votre filleul gagne une remise, et vous aussi.</p>';
    }
    return '<h2 class="titre--sec" style="margin:18px 0 10px">Parrainage</h2>' +
      '<div class="code-parrain">' +
        '<span><span class="code-parrain__lbl">Mon code parrainage</span>' +
        '<span class="code-parrain__val">' + esc(ETAT.monCode.code) + '</span></span>' +
        '<button class="btn btn--accent btn--mini" type="button" data-copie="' +
          esc(ETAT.monCode.code) + '">Copier</button>' +
      '</div>' +
      '<p class="code-parrain__aide">Partagez-le : votre filleul gagne une remise sur sa première ' +
        'commande, et vous aussi. ' + (Number(ETAT.monCode.filleuls) > 0
          ? 'Filleuls parrainés : ' + ETAT.monCode.filleuls + '.'
          : 'Vous n\'avez encore parrainé personne.') + '</p>' +
      (Number(ETAT.monCode.avoir) > 0
        ? '<p class="code-parrain__aide"><b>Avoir disponible : ' + euros(ETAT.monCode.avoir) +
          '</b> — déduit automatiquement de votre prochaine commande.' + expirationAvoir(ETAT.monCode) + '</p>' : '');
  }

  /* V159 : l'avoir peut expirer (durée choisie par la boutique). On
     prévient le client du montant concerné et de la date limite. */
  function expirationAvoir(m) {
    var d = m && m.avoir_expire_le ? new Date(m.avoir_expire_le) : null;
    if (!d || isNaN(d.getTime())) return "";
    var jour = d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    var part = Number(m.avoir_expirant) > 0 && Number(m.avoir_expirant) < Number(m.avoir)
      ? euros(m.avoir_expirant) + " à utiliser avant le " : "À utiliser avant le ";
    return ' <span class="code-parrain__expire">' + esc(part + jour) + '.</span>';
  }

  /* Un code parrainage, fabriqué sur place quand il n'y a pas de
     base : en démonstration, la fonction Supabase ne peut rien
     renvoyer, et le client ne voyait jamais son code. */
  function codeLocal(telephone, telegram) {
    var graine = String(telephone || telegram || "client");
    var h = 0;
    for (var i = 0; i < graine.length; i++) {
      h = ((h << 5) - h) + graine.charCodeAt(i);
      h = h & h;
    }
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var s2 = "";
    var v = Math.abs(h) || 1234567;
    for (var j = 0; j < 5; j++) {
      s2 += alphabet.charAt(v % alphabet.length);
      v = Math.floor(v / alphabet.length) + 17;
    }
    return "STV-" + s2;
  }

  function demanderMonCode() {
    if (ETAT.monCodeEnCours) return;
    ETAT.monCodeEnCours = true;
    var u = utilisateurTelegram();
    var p = ETAT.profil || {};

    if (!API.enLigne) {
      /* Hors ligne : pas d'identité stable tant que le client n'a pas
         commandé. On n'affiche le code qu'après une première commande. */
      var refs = ETAT.mesRefs || [];
      if (!refs.length) {
        ETAT.monCodeEnCours = false;
        ETAT.monCode = { code: "À VENIR", filleuls: 0, gains: 0, attente: true };
        if (ETAT.vue === "compte") rendreCompte();
        return;
      }
      var local = lire("corner69.parrains.demo", {}) || {};
      var cle = p.telephone || (u ? u.id : "") || refs[0];
      if (!local[cle]) {
        local[cle] = { code: codeLocal(cle), filleuls: 0, gains: 0 };
        ecrire("corner69.parrains.demo", local);
      }
      ETAT.monCode = local[cle];
      ETAT.monCodeEnCours = false;
      if (ETAT.vue === "compte") rendreCompte();
      return;
    }

    API.monCodeParrain(u ? u.id : "", p.telephone || "", p.nom || "").then(function (r) {
      ETAT.monCodeEnCours = false;
      if (r && r.ok) { ETAT.monCode = r; if (ETAT.vue === "compte") rendreCompte(); }
    }).catch(function () { ETAT.monCodeEnCours = false; });
  }

  function rendreCompte() {
    var u = utilisateurTelegram();
    var p = ETAT.profil || {};
    var nom = u ? (u.prenom + (u.nom ? " " + u.nom : "")) : (p.nom || "Invité");
    var initiale = nom.trim().charAt(0).toUpperCase() || "?";
    $("#compteContenu").innerHTML =
      '<div class="carte-profil">' +
        '<span class="avatar"' + (u && u.photo ? ' style="background-image:url(' + esc(u.photo) + ')"' : '') + '>' + (u && u.photo ? "" : esc(initiale)) + '</span>' +
        '<span><p class="carte-profil__nom">' + esc(nom) + '</p>' +
        '<span class="carte-profil__id">' + esc(u ? (u.pseudo || "id " + u.id) : "Session navigateur") + '</span></span>' +
      '</div>' +
      '<div class="bandeau">' + (u
        ? "Connecté via Telegram : " + esc(u.prenom) + ". Vos commandes sont rattachées à ce compte."
        : "Ouvert dans un navigateur : les commandes restent dans ce navigateur. Dans Telegram, le prénom et le suivi se synchronisent.") + '</div>' +
      '<h2 class="titre--sec" style="margin:18px 0 10px">Mes commandes</h2>' +
      (ETAT.mesRefs.length
        ? '<div class="liste">' + ETAT.mesRefs.map(function (r) {
            return '<button class="liste__item" type="button" data-voir-ref="' + esc(r) + '">' +
              '<span>' + esc(r) + '</span><b>Voir le suivi →</b></button>';
          }).join("") + '</div>'
        : '<div class="bandeau">Aucune commande enregistrée pour l\'instant.</div>') +
      blocMonCode() +
      '<h2 class="titre--sec" style="margin:18px 0 10px">Mes coordonnées</h2>' +
      '<div class="liste">' +
        '<div class="liste__item"><span>Téléphone</span><b>' + esc(p.telephone || "—") + '</b></div>' +
        '<div class="liste__item"><span>Adresse</span><b>' + esc(p.adresse || "—") + '</b></div>' +
        '<div class="liste__item"><span>Ville</span><b>' + esc((p.codePostal || "") + " " + (p.ville || "")) + '</b></div>' +
      '</div>' +
      '<button class="btn btn--fantome" style="margin-top:18px" type="button" data-vider-panier>Vider le panier</button>';
  }

  /* =======================================================
     NAVIGATION
     ======================================================= */
  var VUES = ["boutique", "panier", "commander", "paiement", "suivi", "avis", "infos", "fiche", "compte", "rdv", "legal"];

  function aller(vue) {
    if (VUES.indexOf(vue) === -1) vue = "boutique";
    ETAT.vue = vue;
    if (vue !== "fiche") ETAT.ficheId = ETAT.ficheId;
    majLiensLegaux();
    afficher();
    var racine = window.location.href.split("#")[0];
    try { history.replaceState(null, "", racine + (vue === "boutique" ? "" : "#/" + vue)); } catch (e) {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* V291 : un mot trop long pour la largeur de l'écran dans le grand titre (ex. « COMMENCE » en très gros sur le modèle
     Néon) sortait de l'écran, coupé. On réduit sa taille juste ce qu'il faut ; un titre qui tient ne change pas. */
  function ajusterAccentTitre() {
    var em = document.querySelector("#herosTitre em"); if (!em) return;
    em.style.fontSize = "";
    var cs = getComputedStyle(em), taille = parseFloat(cs.fontSize), mini = 36, garde = 0;
    if (!em.clientWidth || !(taille > mini)) return;
    var largeurMot = function () {
      var max = 0;
      var mots = em.textContent.split(/\s+/).filter(Boolean);
      var mesure = document.createElement("span"); mesure.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit;text-transform:inherit";
      em.appendChild(mesure);
      mots.forEach(function (m) { mesure.textContent = m; max = Math.max(max, mesure.getBoundingClientRect().width); });
      em.removeChild(mesure); return max;
    };
    /* 10 % de marge : le texte penché (Néon, Streetwear) déborde un peu à droite. Calcul direct (la largeur d'un mot
       est proportionnelle à la taille), puis un dernier contrôle. */
    var cible = em.clientWidth * 0.9, large = largeurMot();
    if (large <= cible) return;
    taille = Math.max(mini, Math.floor(taille * cible / large));
    em.style.fontSize = taille + "px";
    while (taille > mini && largeurMot() > cible && garde++ < 10) { taille -= 2; em.style.fontSize = taille + "px"; }
  }
  window.addEventListener("resize", function () { clearTimeout(ajusterAccentTitre.t); ajusterAccentTitre.t = setTimeout(ajusterAccentTitre, 150); });
  /* La police du titre arrive parfois après le premier calcul : on recalcule quand elle est chargée. */
  if (document.fonts) {
    if (document.fonts.ready) document.fonts.ready.then(function () { ajusterAccentTitre(); });
    if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", function () { ajusterAccentTitre(); });
  }
  var ficheSonJouee = null;
  function afficher() {
    /* V311 : vue affichée, pour les éléments propres à une vue (barre panier flottante du modèle Appli). */
    document.documentElement.setAttribute("data-vue-active", ETAT.vue || "boutique");
    $$(".vue").forEach(function (v) {
      var etaitActive = v.classList.contains("actif");
      v.classList.toggle("actif", v.getAttribute("data-vue") === ETAT.vue);
      if (etaitActive && !v.classList.contains("actif")) couperVideos(v); /* V228 : on quitte cette page */
    });
    majLiensLegaux();
    var onglet = ETAT.vue === "fiche" ? "boutique" : ETAT.vue;
    $$(".onglet").forEach(function (a) {
      a.classList.toggle("actif", a.getAttribute("data-aller") === onglet);
    });
    if (ETAT.vue === "boutique") rendreBoutique();
    if (ETAT.vue === "fiche") rendreFiche();
    /* V289 : son « ouverture d'une fiche produit » — une fois par fiche ouverte, pas à chaque rafraîchissement. */
    if (ETAT.vue === "fiche" && ETAT.ficheId !== ficheSonJouee) { ficheSonJouee = ETAT.ficheId; if (window.STVSonBoutique) window.STVSonBoutique.declencher("fiche"); }
    if (ETAT.vue !== "fiche") ficheSonJouee = null;
    if (ETAT.vue === "panier") rendrePanier();
    if (ETAT.vue === "commander") { rendreCommander(); brancherAdresse(); }
    if (ETAT.vue === "paiement") rendrePaiement();
    if (ETAT.vue === "suivi") rendreSuivi();
    if (ETAT.vue === "avis") { rendreAvis(); majEtoiles(); }
    if (ETAT.vue === "infos") rendreInfos();
    if (ETAT.vue === "legal") rendreLegal();
    if (ETAT.vue === "compte") rendreCompte();
    if (ETAT.vue === "rdv") rendreRdv();
    var lienRdv = document.getElementById("lienMesRdv");
    if (lienRdv) lienRdv.hidden = !(window.STVRendezVous && window.STVRendezVous.mes().length);
  }

  /* =======================================================
     ÉVÉNEMENTS (délégation : un seul écouteur par document)
     ======================================================= */
  function brancher() {
    /* V230 : dépôt de la pièce d'identité et du selfie depuis la page de la commande. */
    document.addEventListener("change", function (e) { var i = e.target && e.target.closest && e.target.closest("[data-verif-fichier]"); if (i) envoyerVerif(i); });
    /* V298 : au moment d'ouvrir la caméra, écouteur posé directement sur le champ : le choix arrive même si la page a été
       redessinée entre-temps ; et pas de rechargement automatique pendant ce temps. */
    document.addEventListener("click", function (e) {
      var i = e.target && e.target.closest && e.target.closest("[data-verif-fichier]");
      if (!i) return;
      occuper(10 * 60 * 1000);
      if (!i.__stvEcoute) { i.__stvEcoute = true; i.addEventListener("change", function () { envoyerVerif(i); }); }
    }, true);
    document.addEventListener("click", function (e) {
      var t = e.target;

      var aller_ = t.closest("[data-aller]");
      if (aller_) {
        e.preventDefault();
        if (aller_.hasAttribute("data-legal")) ETAT.legal = aller_.getAttribute("data-legal");
        if (aller_.getAttribute("data-aller") === "legal" && ETAT.vue === "legal") { rendreLegal(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
        aller(aller_.getAttribute("data-aller")); return;
      }

      /* Le « + » est DANS la carte cliquable : il doit être testé avant,
         sinon un clic sur « + » ouvrirait la fiche au lieu d'ajouter. */
      /* V171 : rendez-vous */
      var resa = t.closest("[data-reserver]");
      if (resa) { e.preventDefault(); e.stopPropagation(); ouvrirRdv(resa.getAttribute("data-reserver")); return; }
      var rj = t.closest("[data-rdv-jour]");
      if (rj && !rj.disabled) { capturerRdv(); ETAT.rdv.jour = rj.getAttribute("data-rdv-jour"); ETAT.rdv.heure = ""; chargerCreneaux(); return; }
      var rh = t.closest("[data-rdv-heure]");
      if (rh) { capturerRdv(); ETAT.rdv.heure = rh.getAttribute("data-rdv-heure"); rendreRdv(); var fz = document.getElementById("rdvForm"); if (fz && fz.scrollIntoView) fz.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
      if (t.closest("[data-rdv-confirmer]")) { confirmerRdv(); return; }
      var ra2 = t.closest("[data-rdv-annuler]");
      if (ra2) { annulerRdv(ra2.getAttribute("data-rdv-annuler")); return; }
      if (t.closest("[data-rdv-autre]")) { ETAT.rdv = { prestationId: "" }; rendreRdv(); return; }

      var choisir = t.closest("[data-choisir]");
      if (choisir) {
        e.preventDefault(); e.stopPropagation();
        ETAT.ficheId = choisir.getAttribute("data-choisir");
        ETAT.quantite = 1; ETAT.option = null; ETAT.photoIndex = 0;
        aller("fiche"); return;
      }
      var plus = t.closest("[data-ajout]");
      if (plus) { e.preventDefault(); e.stopPropagation(); ajouter(plus.getAttribute("data-ajout"), null, 1); return; }

      var ouvrir = t.closest("[data-ouvrir]");
      if (ouvrir) {
        ETAT.ficheId = ouvrir.getAttribute("data-ouvrir");
        ETAT.quantite = 1;
        ETAT.option = null; ETAT.photoIndex = 0;
        aller("fiche");
        return;
      }
      var filtre = t.closest("[data-filtre]");
      if (filtre) { ETAT.filtre = filtre.getAttribute("data-filtre"); rendreBoutique(); return; }

      var opt = t.closest("[data-option]");
      if (opt) {
        ETAT.option = opt.getAttribute("data-option");
        /* V239 : choisir une couleur montre sa photo. */
        var ipChoix = indexPhotoDe(articleDe(ETAT.ficheId), ETAT.option);
        if (ipChoix >= 0) ETAT.photoIndex = ipChoix;
        rendreFiche(); return;
      }

      if (t.closest("[data-plus]")) { ETAT.quantite = Math.min(20, ETAT.quantite + 1); rendreFiche(); return; }
      if (t.closest("[data-moins]")) { ETAT.quantite = Math.max(1, ETAT.quantite - 1); rendreFiche(); return; }
      if (t.closest("[data-ajouter-fiche]")) { ajouter(ETAT.ficheId, ETAT.option, ETAT.quantite); aller("panier"); return; }

      var qm = t.closest("[data-qte-moins]");
      if (qm) {
        var i1 = Number(qm.getAttribute("data-qte-moins"));
        ETAT.panier[i1].qte -= 1;
        if (ETAT.panier[i1].qte < 1) ETAT.panier.splice(i1, 1);
        enregistrerPanier(); rendrePanier(); return;
      }
      var qp = t.closest("[data-qte-plus]");
      if (qp) {
        var i2 = Number(qp.getAttribute("data-qte-plus"));
        ETAT.panier[i2].qte = Math.min(99, ETAT.panier[i2].qte + 1);
        enregistrerPanier(); rendrePanier(); return;
      }
      var ret = t.closest("[data-ligne-retirer]");
      if (ret) { ETAT.panier.splice(Number(ret.getAttribute("data-ligne-retirer")), 1); enregistrerPanier(); rendrePanier(); return; }

      var trouverTelegram = t.closest("[data-telegram-find]");
      if (trouverTelegram) {
        var compteTelegram = utilisateurTelegram();
        /* V210 : le bouton ouvre le bot de CETTE boutique (bot propre du commerçant ou bot de la plateforme).
           Le bot répond avec l'identifiant et un bouton « Copier » ; surtout, le client a démarré le bot,
           donc le bot a le droit de lui écrire : il recevra bien les étapes de sa commande. */
        var botBoutique = lienBotBoutique();
        if (compteTelegram && compteTelegram.id) {
          ETAT.idTelegram = String(compteTelegram.id);
          capturerSaisie();
          rendreCommander();
          if (botBoutique && tg && typeof tg.openTelegramLink === "function") tg.openTelegramLink(botBoutique);
          dire(botBoutique ? "ID détecté. Touchez « Démarrer » dans le bot pour recevoir les étapes de votre commande." : "Votre ID Telegram a été détecté automatiquement.", "ok");
        } else {
          var aideTelegram = botBoutique || "https://t.me/userinfobot";
          if (tg && typeof tg.openTelegramLink === "function") tg.openTelegramLink(aideTelegram);
          else window.open(aideTelegram, "_blank", "noopener");
          dire(botBoutique ? "Dans Telegram, touchez « Démarrer » : le bot vous envoie votre ID. Copiez-le et revenez le coller ici."
            : "Récupérez votre ID numérique dans Telegram, puis revenez le saisir ici.", "");
        }
        return;
      }

      if (t.closest("[data-envoyer-commande]")) {
        /* V283 : une erreur imprévue ne doit jamais laisser le bouton muet. */
        try { envoyerCommande(); } catch (errCmd) {
          try { console.error(errCmd); } catch (e2) {}
          var bC = $("[data-envoyer-commande]"); if (bC) { bC.disabled = false; bC.textContent = "Confirmer la commande"; }
          dire("La commande n'a pas pu partir. Réessayez ; si cela continue, contactez la boutique.", "ko");
        }
        return;
      }

      var galerie = t.closest("[data-carrousel-go], [data-carrousel-prev], [data-carrousel-next]");
      if (galerie) {
        var car = document.getElementById("ficheCarrousel");
        var produitCourant = articleDe(ETAT.ficheId);
        var mediasCourants = produitCourant ? mediasFiche(produitCourant) : [];
        if (!car || !mediasCourants.length) return;
        var zoneActive = car.querySelector("[data-carrousel-index]");
        var actuel = Number(zoneActive ? zoneActive.getAttribute("data-carrousel-index") : 0);
        var suivant = galerie.hasAttribute("data-carrousel-prev") ? (actuel - 1 + mediasCourants.length) % mediasCourants.length
          : (galerie.hasAttribute("data-carrousel-next") ? (actuel + 1) % mediasCourants.length : Number(galerie.getAttribute("data-carrousel-go")));
        suivant = Math.max(0, Math.min(mediasCourants.length - 1, suivant));
        ETAT.photoIndex = suivant;
        /* V239 : passer sur la photo d'une couleur sélectionne cette variante (si elle est disponible). */
        var optionDePhoto = produitCourant && produitCourant.mediasOption ? produitCourant.mediasOption[suivant] : "";
        if (optionDePhoto && optionDePhoto !== ETAT.option && !enRupture(produitCourant, optionDePhoto)) {
          ETAT.option = optionDePhoto; rendreFiche(); return;
        }
        zoneActive.outerHTML = contenuMediaFiche(mediasCourants[suivant], suivant, mediasCourants.length);
        car.querySelectorAll("[data-carrousel-go]").forEach(function (b, i) { b.setAttribute("aria-pressed", i === suivant ? "true" : "false"); });
        return;
      }

      var sug = t.closest("[data-rue]");
      if (sug) {
        var rue = sug.getAttribute("data-rue") || "";
        var cp = sug.getAttribute("data-cp") || "";
        var ville = sug.getAttribute("data-ville") || "";
        var a1 = document.getElementById("cAdr");
        var a2 = document.getElementById("cCp");
        var a3 = document.getElementById("cVille");
        if (a1) a1.value = rue;
        if (a2) a2.value = cp;
        if (a3) a3.value = ville;
        capturerSaisie();
        proposerAdresses([]);
        return;
      }

      var wa = t.closest("[data-whatsapp]");
      if (wa && Date.now() < (ETAT.verrouClic || 0)) { return; }
      if (wa && ETAT.suivi && window.Corner69Paiement) {
        ouvrirWhatsApp(ETAT.suivi, messageVendeur(ETAT.suivi));
        return;
      }

      var mo2 = t.closest("[data-mode]");
      if (mo2) {
        ETAT.mode = mo2.getAttribute("data-mode");
        /* Le moyen de paiement et la remise se recalculent : ils
           dépendent du mode choisi. */
        var dispo = moyensPaiement();
        if (dispo.indexOf(ETAT.paiement) === -1) ETAT.paiement = dispo[0];
        ETAT.remise = 0;
        ETAT.remiseInfo = null;
        rendreCommander(); brancherAdresse();
        return;
      }

      var cc = t.closest("[data-contact]");
      if (cc) {
        ETAT.contactClient = cc.getAttribute("data-contact");
        if (ETAT.vue === "rdv") { capturerRdv(); rendreRdv(); return; }
        rendreCommander(); brancherAdresse();
        return;
      }

      var mo = t.closest("[data-moyen]");
      if (mo) {
        ETAT.paiement = mo.getAttribute("data-moyen");
        rendreCommander(); brancherAdresse();
        return;
      }

      if (t.closest("[data-accueil-ok]") || t.closest("[data-accueil-non]")) {
        var ar = accueilReglages(), fr = ar.frequence || "once";
        if (fr === "once") ecrire(CLE_ACCUEIL_VU, true);
        if (fr === "session") { try { sessionStorage.setItem("corner69.accueil.session", "1"); } catch (x) {} }
        if (fr === "day") { try { localStorage.setItem("corner69.accueil.jour", new Date().toISOString().slice(0,10)); } catch (x) {} }
        var z0 = document.getElementById("accueilInvite");
        if (z0) { z0.classList.remove("ouverte"); setTimeout(function () { z0.remove(); }, 260); }
        return;
      }

      var cp = t.closest("[data-copie]");
      if (cp) {
        var texte = cp.getAttribute("data-copie");
        copierTexte(texte);
        return;
      }

      var etoile = t.closest("#etoiles .etoile");
      if (etoile) { ETAT.avisEnCours = Number(etoile.getAttribute("data-note")); majEtoiles(); return; }
      if (t.closest("[data-envoyer-avis]")) { envoyerAvis(); return; }

      if (t.closest("[data-coords-modifier]")) {
        ETAT.coordsOuvert = true;
        var cf = document.getElementById("coordsForm"), ch = document.querySelector(".carte-habitue");
        if (cf) cf.hidden = false; if (ch) ch.remove();
        var cn = document.getElementById("cNom"); if (cn) cn.focus();
        return;
      }
      if (t.closest("[data-coords-pasmoi]")) {
        /* Téléphone partagé : on efface les coordonnées gardées sur ce téléphone, et on repart d'un formulaire vide. */
        ETAT.profil = { nom: "", telephone: "", adresse: "", codePostal: "", ville: "" };
        ecrire(CLE.profil, ETAT.profil);
        ETAT.contactClient = ""; ETAT.idTelegram = ""; ETAT.coordsOuvert = true;
        ["cNom", "cTel", "cAdr", "cCp", "cVille", "cNote", "cTelegram"].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ""; });
        rendreCommander();
        dire("Coordonnées effacées de ce téléphone.", "ok");
        return;
      }
      var vr = t.closest("[data-voir-ref]");
      if (vr) {
        ETAT.mesRefs = [vr.getAttribute("data-voir-ref")].concat(ETAT.mesRefs.filter(function (r) { return r !== vr.getAttribute("data-voir-ref"); }));
        ecrire(CLE.mesRefs, ETAT.mesRefs);
        aller("suivi"); return;
      }
      var th = t.closest("[data-theme]:not(html)");
      if (th) {
        var nom = th.getAttribute("data-theme");
        window.Corner69Theme.appliquer(nom);
        ecrire("corner69.theme", nom);
        /* Le changement est visible : pas besoin de l'annoncer. */
        rendreCompte();
        return;
      }
      if (t.closest("[data-vider-panier]")) {
        ETAT.panier = []; enregistrerPanier(); rendreCompte(); return;
      }

      if (t.closest("[data-fermer-panier]")) { fermerTiroir(); return; }
    });

    document.addEventListener("change", function (e) {
      if (e.target && e.target.id === "mOffrir") {
        ETAT.metier.offrir = !!e.target.checked;
        var z = document.getElementById("mOffrirChamps"); if (z) z.hidden = !e.target.checked;
      }
    });
    document.addEventListener("input", function (e) {
      if (e.target.id === "recherche") {
        ETAT.recherche = e.target.value;
        var l = listeFiltree();
        $("#grille").innerHTML = l.length ? l.map(carteHTML).join("")
          : '<div class="vide" style="grid-column:1/-1"><p class="vide__ico">🔍</p><p>Aucun produit ne correspond.</p></div>';
        $("#compteProduits").textContent = l.length + " référence" + (l.length > 1 ? "s" : "");
      }
    });

    document.addEventListener("submit", function (e) {
      var f = e.target.closest("[data-declarer]");
      if (f) { e.preventDefault(); declarerPaiement(f.getAttribute("data-declarer")); }
    });

    /* On quitte le champ code : on vérifie tout de suite. */
    document.addEventListener("blur", function (e) {
      if (e.target && e.target.id === "cParrain") verifierCode();
    }, true);

    document.addEventListener("change", function (e) {
      if (e.target.id === "tri") { ETAT.tri = e.target.value; rendreBoutique(); }
      /* Le code est lié au contact : changer le numéro oblige à
         revérifier, sinon un client pourrait emprunter le code
         d'un autre en changeant son téléphone après coup. */
      if (e.target.id === "cTel" && ETAT.codeParrain) verifierCode();
    });

    var bp = $("#btnPanier");
    if (bp) bp.addEventListener("click", function () { aller("panier"); });
    var bs = $("#btnRecherche");
    if (bs) bs.addEventListener("click", function () {
      var z = $("#zoneRecherche");
      z.hidden = !z.hidden;
      if (!z.hidden) $("#recherche").focus();
    });
  }

  function fermerTiroir() { var t = $("#drawer"); if (t) t.classList.remove("ouvert"); }

  /* =======================================================
     DÉMARRAGE
     ======================================================= */
  /* Version ordinateur (V173) : sur un grand écran, la barre d'onglets passe
     dans l'en-tête. Les clics restent délégués par data-aller : rien d'autre
     ne change. Sur téléphone, la barre reste en bas, à sa place d'origine. */
  function placerNavigation() {
    var nav = document.querySelector("nav.onglets");
    var tete = document.querySelector("header.tete");
    if (!nav || !tete || !window.matchMedia) return;
    var mq = window.matchMedia("(min-width:1024px)");
    var repere = document.createComment("place-onglets");
    nav.parentNode.insertBefore(repere, nav);
    function appliquer() {
      if (mq.matches) {
        var outils = tete.querySelector(".tete__outils");
        if (nav.parentNode !== tete) tete.insertBefore(nav, outils || null);
        document.documentElement.setAttribute("data-ecran", "ordinateur");
      } else {
        if (nav.parentNode === tete) repere.parentNode.insertBefore(nav, repere.nextSibling);
        document.documentElement.removeAttribute("data-ecran");
      }
    }
    appliquer();
    if (mq.addEventListener) mq.addEventListener("change", appliquer);
    else if (mq.addListener) mq.addListener(appliquer);
  }

  function demarrer() {
    placerNavigation();
    var secteurInitial = (CFG.identite && CFG.identite.infos && CFG.identite.infos.secteur) || "cafe";
    var profilInitial = window.Corner69Theme.secteurs[secteurInitial] || window.Corner69Theme.secteurs.cafe;
    /* Boutique centrale : ne jamais appliquer le thème générique cafe/nuit-cafe
       avant le retour des réglages du tenant. Le vrai thème est appliqué dans
       charger() dès que API.reglages() a répondu, pendant que le préchargeur
       couvre encore l'écran. En local, conserver le comportement historique. */
    if (!API.central) {
      var theme = lire("corner69.theme", null) || (CFG.identite && CFG.identite.theme) || profilInitial.palette || "nuit-cafe";
      window.Corner69Theme.appliquer(theme);
    }
    document.documentElement.setAttribute("data-sector", secteurInitial);

    if (tg) {
      tg.ready();
      try { tg.expand(); } catch (e) {}
      /* V256 : plein écran dans Telegram (Bot API 8.0+, téléphones seulement). Le CSS décale alors l'en-tête et la barre du bas
         sous les boutons de Telegram grâce aux marges de sécurité qu'il fournit (--tg-safe-area-inset-*). */
      var versionTg = function (v) { try { return !!(tg.isVersionAtLeast && tg.isVersionAtLeast(v)); } catch (e) { return false; } };
      var marquerPlein = function () { try { document.documentElement.toggleAttribute("data-tg-plein", tg.isFullscreen === true); } catch (e) {} };
      try {
        if (tg.onEvent) { tg.onEvent("fullscreenChanged", marquerPlein); tg.onEvent("fullscreenFailed", marquerPlein); }
        if (versionTg("8.0") && /^(ios|android)/i.test(String(tg.platform || "")) && typeof tg.requestFullscreen === "function" && tg.isFullscreen !== true) tg.requestFullscreen();
        marquerPlein();
      } catch (e) {}
      /* Barres de Telegram aux couleurs de la boutique (fond de la palette), et à jour si la palette change. */
      var couleursTelegram = function () {
        var f = ""; try { f = getComputedStyle(document.documentElement).getPropertyValue("--c-fond").trim(); } catch (e) {}
        if (!/^#[0-9a-f]{6}$/i.test(f)) return;
        try { if (versionTg("6.9") && tg.setHeaderColor) tg.setHeaderColor(f); } catch (e) {}
        try { if (versionTg("6.1") && tg.setBackgroundColor) tg.setBackgroundColor(f); } catch (e) {}
        try { if (versionTg("7.10") && tg.setBottomBarColor) tg.setBottomBarColor(f); } catch (e) {}
      };
      couleursTelegram();
      try {
        var minuterieTg = 0;
        new MutationObserver(function () { clearTimeout(minuterieTg); minuterieTg = setTimeout(couleursTelegram, 120); })
          .observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme"] });
      } catch (e) {}
      if (tg.disableVerticalSwipes) { try { tg.disableVerticalSwipes(); } catch (e) {} }
    }

    brancher();
    /* V228 : onglet changé, téléphone verrouillé ou application en arrière-plan → plus de son. */
    document.addEventListener("visibilitychange", function () { if (document.hidden) couperVideos(document); });
    window.addEventListener("pagehide", function () { couperVideos(document); });
    var route = (window.location.hash || "").replace(/^#\/?/, "");
    if (route && VUES.indexOf(route) !== -1) ETAT.vue = route;
    /* V114 : un lien interne (#infos, #suivi…) ouvert dans la page déjà chargée était ignoré. */
    window.addEventListener("hashchange", function () {
      /* V174 : revenir en arrière jusqu'à l'adresse de la boutique (sans #/vue)
         ramène sur la boutique au lieu de rester sur la page en cours. */
      var r2 = (window.location.hash || "").replace(/^#\/?/, "") || "boutique";
      if (VUES.indexOf(r2) !== -1 && r2 !== ETAT.vue) aller(r2);
    });

    charger().then(function () {
      var r = ETAT.reglages || {};
      $("#marqueNom").innerHTML = marqueHTML(nomEnTete());
      $("#marqueTag").textContent = r.slogan || "";
      document.title = nomEnTete() + (r.slogan ? " — " + r.slogan : "");
      /* V283 : le nom de la boutique est retenu pour la prochaine visite, puis l'en-tête s'affiche (plus de « ShopTavitrine » au démarrage). */
      try { if (window.STVMarqueAttente && window.STVMarqueAttente.cle) localStorage.setItem(window.STVMarqueAttente.cle, nomEnTete()); } catch (e) {}
      document.documentElement.removeAttribute("data-marque-attente");
      /* V283 : boutique ouverte directement sur une autre page (mentions légales, commande…) : on prépare quand même
         les sections de l'accueil, pour que le menu du haut ne montre que les liens qui mènent quelque part. */
      if (ETAT.vue !== "boutique") { try { rendreAccueilMode(); } catch (eAcc) {} }
      /* V185 : nom de la boutique pour l'application installée (manifeste propre à la boutique). */
      try { document.dispatchEvent(new CustomEvent("corner69:boutique", { detail: { nom: nomEnTete(), icone: logoBoutique() } })); } catch (e) {}
      try { var at = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (at) at.setAttribute("content", nomEnTete()); } catch (e) {}
      var descriptionMeta = document.querySelector('meta[name="description"]');
      var profilMeta = (r.infos && window.Corner69Theme.secteurs[r.infos.secteur || "cafe"]) || window.Corner69Theme.secteurs.cafe;
      if (descriptionMeta) descriptionMeta.setAttribute("content", (r.nom || nomEnregistre() || "La boutique") + " — " + (profilMeta.description || "Découvrez la sélection de la boutique."));
      /* V134 : une vraie boutique n'affiche jamais « Démo » à ses clients. */
      if (API.central) { $("#bandeau").innerHTML = ""; $("#bandeau").hidden = true; }
      else $("#bandeau").innerHTML = '<b>Démo</b><span>' +
        (API.enLigne
          ? "Boutique en ligne : les commandes sont transmises à la boutique."
          : "Mode démonstration : tout s'exploite ici, commandes comprises.") +
        (API.enLigne ? "" : ' <a href="gestion.html" style="color:inherit;text-decoration:underline">Espace commerçant</a>') +
        '</span>';
      var u = utilisateurTelegram();
      if (u && !$("#avisQui").dataset.rempli) {
        var opt = document.createElement("option");
        opt.value = "moi"; opt.textContent = "Signer " + u.prenom;
        $("#avisQui").appendChild(opt);
        $("#avisQui").dataset.rempli = "1";
        opt.selected = true;
      }
      majPastille();
      afficher();
      proposerAccueil();
      var ce = $("#chargeEcran");
      if (ce && window.STVPrechargeur) window.STVPrechargeur.masquer(ce);
      else if (ce) { ce.classList.add("fini"); setTimeout(function () { ce.remove(); }, 320); }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
