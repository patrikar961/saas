/* =========================================================
   SHOPTAVITRINE — ESPACE LIVREUR
   Ce que voit la personne qui livre : sa tournée du jour, les
   commandes à emporter, les adresses, et un bouton par étape.

   Différence avec la gestion : le livreur n'a PAS le mot de
   passe de la boutique. Il a le sien, et il ne peut faire
   qu'une chose : marquer les commandes « en route » ou
   « livrée ». Il ne voit ni les chiffres, ni les clients des
   autres jours, ni les prix d'achat.

   Deux modes :
   - en ligne  : les commandes arrivent de Supabase, et chaque
     étape part en base (le client est prévenu sur Telegram).
   - démo      : les commandes passées dans ce navigateur
     apparaissent, l'avancement reste local.
   ========================================================= */
(function () {
  "use strict";

  var CJ = window.Corner69CourierAPI;
  var CENTRAL = !!(CJ && CJ.central);
  /* Mode central : API livreur dédiée (jeton de session serveur, aucun compte
     Supabase). Sinon : API historique (RPC) ou démonstration locale. */
  var API = CENTRAL ? {
    enLigne: true, central: true,
    livreurVerifier: function (v) { return CJ.login(v).then(function () { return { ok: true }; }); },
    livreurTournee: function () {
      return CJ.tournee().then(function (r) { return { ok: true, livreur: r.livreur, commandes: r.commandes, suivi_gps_client: r.suivi_gps_client === true }; });
    },
    livreurMarquer: function (_m, ref, etape) {
      return CJ.marquer(ref, etape).then(function (r) { return { ok: true, etape: r.etape, statut: r.statut }; });
    },
    livreurNote: function (ref, texte) { return CJ.note(ref, texte); },
    livreurGeo: function (ref, lat, lng, h) { return CJ.geo(ref, lat, lng, h); },
    livreurGeoLive: function (ref, lat, lng, precision) { return CJ.geoLive(ref, lat, lng, precision); },
    livreurStopGeo: function () { return CJ.stopGeo(); }
  } : (window.Corner69API || { enLigne: false });
  var CLE_MDP = "corner69.livreur.mdp";
  var CLE_DEMO = "corner69.commandes.demo";
  var DEMO_CODE = "1234";
  var ETAT = { commandes: [], onglet: "tournee", finies: 0, serveur: false, livreur: "", brouillons: {}, maj: "", hors: false, sig: "", suiviGpsClient: false };
  /* Sérialise les envois GPS et place la purge après le dernier envoi engagé.
     Cela évite qu'une requête geo-live lente recrée une position après l'arrêt manuel. */
  var fileEnvoisGps = Promise.resolve();
  function transmettreGpsPourCommandes(lat, lng, precision) {
    var carteL = window.Corner69LivreurMap;
    var temoin = function (ok, t) { if (carteL && carteL.etatEnvoi) carteL.etatEnvoi(ok, t); };
    var refs = ETAT.commandes.filter(function (c) { return Number(c.etape) === 3 || c.statut === "expediee"; })
      .map(function (c) { return c.ref; });
    /* V155 : le livreur voit si sa position part vraiment. */
    if (!refs.length) {
      temoin(null, "⏸ Position prête, mais aucune livraison en route : touchez « Partir » sur la commande pour que le client vous voie.");
      return fileEnvoisGps;
    }
    refs.forEach(function (ref) {
      fileEnvoisGps = fileEnvoisGps.catch(function () {}).then(function () {
        if (!ETAT.suiviGpsClient || !API.livreurGeoLive) { temoin(false, "Le suivi GPS client n’est pas activé par la boutique."); return; }
        return API.livreurGeoLive(ref, lat, lng, precision).then(function (resultat) {
          if (resultat && resultat.active === false) {
            temoin(false, "⚠️ Position refusée : le suivi client est coupé ou la livraison " + ref + " n’est plus à votre nom.");
            ETAT.suiviGpsClient = false;
            if (window.Corner69LivreurMap && window.Corner69LivreurMap.desactiverSuiviGps) {
              window.Corner69LivreurMap.desactiverSuiviGps();
            }
            return;
          }
          var h = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
          temoin(true, "🟢 Position partagée avec le client (" + ref + ") · dernier envoi à " + h + ". Gardez cette page ouverte : si vous la quittez, le client voit votre dernière position (10 min au plus).");
        }, function (e) {
          temoin(false, "⚠️ Envoi impossible : " + ((e && e.message) || "réseau indisponible") + ". Nouvel essai dans 15 s.");
        });
      });
    });
    return fileEnvoisGps;
  }

  function arreterGpsApresEnvois() {
    return fileEnvoisGps.catch(function () {}).then(function () {
      return API.livreurStopGeo ? API.livreurStopGeo() : null;
    }).catch(function () {});
  }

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
    try { return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return ""; }
  }
  function chiffres(s) { return String(s || "").replace(/\D/g, ""); }
  function mdp() {
    if (CENTRAL) return CJ.session() ? "session" : "";
    try { return sessionStorage.getItem(CLE_MDP) || ""; } catch (e) { return ""; }
  }
  function garderMdp(v) {
    if (CENTRAL) { if (!v) CJ.quitter(); return; } /* la session est gérée par courier-api.js */
    try { v ? sessionStorage.setItem(CLE_MDP, v) : sessionStorage.removeItem(CLE_MDP); } catch (e) {}
  }
  function lire(cle, defaut) {
    try {
      var v = localStorage.getItem(cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (e) { return defaut; }
  }

  function dire(txt, genre) {
    var zone = $("#messagesLivreur");
    var m = document.createElement("div");
    m.className = "msg" + (genre ? " msg--" + genre : "");
    m.textContent = txt;
    zone.appendChild(m);
    setTimeout(function () {
      m.style.transition = "opacity .25s ease";
      m.style.opacity = "0";
      setTimeout(function () { m.remove(); }, 2800);
    }, 2600);
  }

  /* =======================================================
     DONNÉES
     ======================================================= */

  /* --- Mode démo : les commandes de ce navigateur ---------- */
  /* Isolation stricte : aucune commande n'est visible tant
     qu'elle n'a pas été explicitement affectée à ce code livreur. */
  function mesCommandes(liste, monCode) {
    var a = {};
    try { a = JSON.parse(localStorage.getItem("corner69.assignations")) || {}; } catch (e) {}
    return liste.filter(function (c) { return !!a[c.ref] && a[c.ref] === monCode; });
  }

  /* Démonstration : même contrat que le serveur — un champ interdit n'est pas
     seulement caché, il est retiré de l'objet avant tout affichage. */
  function appliquerVisibiliteDemo(liste, code) {
    var roster = lire("corner69.livreurs.perso", null) || [];
    var l = roster.filter(function (x) { return x && String(x.code) === String(code); })[0] || {};
    return liste.map(function (c) {
      var o = {}; Object.keys(c).forEach(function (k) { o[k] = c[k]; });
      if (l.voir_montants !== true) {
        delete o.total; delete o.sous_total; delete o.remise_parrainage; delete o.paiement; o.montant_masque = true;
      }
      if (l.voir_articles !== true) { delete o.articles; o.articles_masques = true; }
      return o;
    });
  }

  function commandesDemo() {
    var loc = lire(CLE_DEMO, {}) || {};
    return Object.keys(loc).map(function (ref) {
      var e = loc[ref] || {};
      /* La tournée ne concerne que les livraisons : un retrait
         (meet-up) ou un envoi de colis ne se livre pas. */
      if (e.mode && e.mode !== "livraison") return null;
      /* Une commande de démonstration est écrite en entier par la
         boutique : le livreur y retrouve le client, l'adresse et
         les articles, exactement comme en base. */
      return {
        ref: ref,
        client_nom: e.client_nom || "",
        client_tel: e.client_tel || "",
        contact_canal: e.contact_canal || e.contact || "",
        contact_valeur: e.contact_valeur || "",
        code_postal: e.code_postal || "",
        ville: e.ville || "",
        creneau: e.creneau || "",
        note: e.note || "",
        destinataire: e.metier && e.metier.offrir ? e.metier.offrir.destinataire || "" : "",
        destinataire_tel: e.metier && e.metier.offrir ? e.metier.offrir.tel || "" : "",
        date_souhaitee: e.metier && e.metier.date ? e.metier.date : "",
        sous_total: e.sous_total,
        remise_parrainage: e.remise_parrainage,
        articles: e.articles || [],
        paiement: e.paiement || "especes",
        maj_le: e.maj_le || e.cree_le,
        etape: Number(e.etape || 0),
        statut: Number(e.etape || 0) >= 4 ? "livree" : "en_cours",
        adresse: e.adresse || "",
        total: Number(e.total || 0),
        cree_le: e.cree_le,
        demo: true
      };
    }).filter(function (x) { return x !== null; })
      .sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
  }

  /* L'ordre de la tournée est celui du commerçant, pas celui des
     dates : il range ses courses comme il veut. */
  function ordonner(liste) {
    /* Connecté : l'ordre vient du serveur (tournee_position), pas du navigateur. */
    if (ETAT.serveur) {
      return liste.slice().sort(function (a, b) {
        var pa = Number(a.tournee_position) || 0, pb = Number(b.tournee_position) || 0;
        if (pa && pb) return pa - pb;
        if (pa) return -1;
        if (pb) return 1;
        return String(a.cree_le).localeCompare(String(b.cree_le));
      });
    }
    var ordre = {};
    try { ordre = JSON.parse(localStorage.getItem("corner69.ordre.tournee")) || {}; } catch (e) {}
    return liste.slice().sort(function (a, b) {
      var ia = ordre[a.ref];
      var ib = ordre[b.ref];
      if (ia === undefined && ib === undefined) return 0;
      if (ia === undefined) return 1;
      if (ib === undefined) return -1;
      return ia - ib;
    });
  }

  function commandesEnLigne() {
    return API.livreurTournee(mdp()).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Accès refusé.");
      /* V115 : suivi_gps_client était perdu ici, donc le partage GPS restait « non activé » à la
         connexion même quand le commerçant l'avait autorisé (il n'apparaissait qu'après un rafraîchissement). */
      return { livreur: r.livreur || "", commandes: r.commandes || [], suivi_gps_client: r.suivi_gps_client === true };
    });
  }

  /* =======================================================
     CONNEXION
     ======================================================= */
  function rendreConnexion() {
    if (window.Corner69LivreurMap && window.Corner69LivreurMap.detruire) window.Corner69LivreurMap.detruire();
    $("#pileLivreur").innerHTML =
      '<div class="g-connexion">' +
        logoHtml() +
        '<h1 class="titre" style="font-size:20px">Espace livreur</h1>' +
        '<p class="plomb">Votre tournée du jour, les adresses et les étapes à valider.</p>' +
        (API.enLigne ? '' :
          '<div class="bandeau bandeau--accent"><b>Mode démonstration.</b> Votre tournée affiche ' +
          'les commandes passées dans ce navigateur. Marquez-les « parti » puis « livrée » : ' +
          'le client le verra dans son suivi.</div>') +
        '<div class="bloc-champ"><label class="etiquette" for="lMdp">' + (CENTRAL ? 'Code ou mot de passe livreur' : 'Code livreur') + '</label>' +
          '<input class="champ" id="lMdp" type="password" ' + (CENTRAL ? 'autocapitalize="off" ' : 'inputmode="numeric" ') +
            'autocomplete="off" placeholder="••••"></div>' +
        '<button class="btn btn--accent btn--large" id="lEntrer" type="button">Entrer</button>' +
        (CENTRAL ? '<p class="plomb lv-astuce">Plus simple : touchez le lien reçu de la boutique (WhatsApp, SMS ou Telegram), vous arrivez directement sur votre tournée.</p>' : '') +
        (API.enLigne ? '' :
          '<p class="plomb" style="margin-top:12px;font-size:12px;text-align:center">' +
          'Démonstration : <code>1234</code>.</p>') +
      '</div>';

    var b = $("#lEntrer");
    var c = $("#lMdp");
    if (c) c.addEventListener("keydown", function (e) { if (e.key === "Enter") entrer(); });
    if (b) b.addEventListener("click", entrer);
  }

  function entrer() {
    var v = ($("#lMdp") && $("#lMdp").value) || "";
    if (!API.enLigne) {
      var code = String(v).trim();
      var roster = lire("corner69.livreurs.perso", null) || [
        { code: DEMO_CODE, nom: "Livreur", actif: true }
      ];
      var livreur = roster.filter(function (x) { return x && String(x.code) === code && x.actif !== false; })[0];
      if (!livreur) { dire("Code livreur refusé ou désactivé.", "ko"); return; }
      garderMdp(code);
      charger(true);
      return;
    }
    if (!v) { dire("Entrez votre code.", "ko"); return; }
    var b = $("#lEntrer");
    if (b) { b.disabled = true; b.textContent = "Vérification…"; }
    API.livreurVerifier(v).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Code refusé.");
      garderMdp(CENTRAL ? "session" : v);
      charger(false);
    }).catch(function (e) {
      if (b) { b.disabled = false; b.textContent = "Entrer"; }
      dire(e.message, "ko");
    });
  }

  /* =======================================================
     ÉCRAN
     ======================================================= */
  function charger(demoForce) {
    $("#pileLivreur").innerHTML =
      '<div class="g-tete">' +
        '<div>' + logoHtml() +
        '<span class="g-sous">Tournée</span></div>' +
        '<button class="btn btn--fantome btn--mini" id="lQuitter" type="button">Quitter</button>' +
      '</div>' +
      '<div class="g-onglets">' +
        '<button class="g-onglet actif" data-onglet="tournee" type="button">À livrer</button>' +
        '<button class="g-onglet" data-onglet="finies" type="button">Livrées</button>' +
      '</div>' +
      '<div id="gCorpsLivreur"><div class="squelette" style="height:140px"></div></div>';

    $("#lQuitter").addEventListener("click", function () {
      /* V111 : la purge GPS passe après les envois déjà engagés et AVANT la
         fermeture de session. Sans cela, un geo-live en vol pouvait recréer
         une position après le geo-stop immédiat de CJ.quitter(). Plafond de
         3 s : un réseau lent ne doit jamais empêcher de quitter. */
      var fini = false;
      function sortir() { if (fini) return; fini = true; garderMdp(""); rendreConnexion(); }
      ETAT.suiviGpsClient = false; /* annule les envois encore en file */
      if (window.Corner69LivreurMap && window.Corner69LivreurMap.desactiverSuiviGps) {
        window.Corner69LivreurMap.desactiverSuiviGps();
      }
      Promise.race([
        arreterGpsApresEnvois(),
        new Promise(function (ok) { setTimeout(ok, 3000); })
      ]).then(sortir, sortir);
    });

    if (!API.enLigne || demoForce) {
      /* Démonstration uniquement : filtrage local par affectation. */
      ETAT.serveur = false;
      ETAT.commandes = appliquerVisibiliteDemo(mesCommandes(commandesDemo(), mdp()), mdp());
      rendre();
      return;
    }
    /* Mode connecté : le serveur authentifie le livreur, filtre ses
       commandes, applique l'ordre de tournée et retire les champs
       interdits. Aucun second filtre local : il ferait disparaître
       des commandes correctement affectées. */
    ETAT.serveur = true;
    commandesEnLigne().then(function (r) {
      ETAT.livreur = r.livreur || "";
      ETAT.suiviGpsClient = r.suivi_gps_client === true;
      ETAT.commandes = r.commandes;
      ETAT.sig = JSON.stringify(r.commandes);
      ETAT.maj = new Date().toISOString(); ETAT.hors = false;
      rendre();
    }).catch(function (e) {
      if (/mot de passe|code/i.test(e.message)) { garderMdp(""); rendreConnexion(); }
      dire(e.message, "ko");
      ETAT.commandes = [];
      rendre();
    });
  }

  function rendre() {
    var enCours = ordonner(ETAT.commandes.filter(function (c) { return Number(c.etape) < 4; }));
    var finies = ETAT.commandes.filter(function (c) { return Number(c.etape) >= 4; });
    ETAT.finies = finies.length;

    $$(".g-onglet").forEach(function (b) {
      b.classList.toggle("actif", b.getAttribute("data-onglet") === ETAT.onglet);
      if (b.getAttribute("data-onglet") === "tournee") b.textContent = "À livrer (" + enCours.length + ")";
      if (b.getAttribute("data-onglet") === "finies") b.textContent = "Livrées (" + finies.length + ")";
    });

    var liste = ETAT.onglet === "tournee" ? enCours : finies;
    ETAT.visibles = enCours;

    $("#gCorpsLivreur").innerHTML =
      /* Le livreur voit d'abord sa consigne du jour : vehicule et
         nombre d'arrets, comme le commercant les a ranges. */
      (API.enLigne ? '<div class="lv-maj-ligne"><span id="lvStatutMaj" class="lv-maj" role="status"></span>' +
        '<button class="btn btn--fantome btn--mini" type="button" data-rafraichir>↻ Actualiser</button></div>' : "") +
      bandeauTournee(enCours) +
      aideTournee(enCours) +
      (liste.length
        ? (ETAT.onglet === "tournee" && liste.length > 1
            /* V182 : un arrêt par écran, on passe au suivant d'un glissement, dans l'ordre de la tournée. */
            ? '<div class="lv-pager" role="group" aria-label="Arrêts de la tournée">' +
                '<button class="lv-pager__btn" type="button" data-arret-pas="-1" aria-label="Arrêt précédent">‹</button>' +
                '<div class="lv-pager__centre"><span class="lv-pager__txt">Arrêt <b id="lvArretNum">1</b> sur ' + liste.length + '</span>' +
                '<span class="lv-pager__points">' + liste.map(function (c, i) { return '<i data-arret-point="' + i + '"></i>'; }).join("") + '</span></div>' +
                '<button class="lv-pager__btn" type="button" data-arret-pas="1" aria-label="Arrêt suivant">›</button></div>' +
              '<div class="lv-stops" id="lvStops">' + liste.map(function (c, i) { return carte(c, i); }).join("") + '</div>'
            : liste.map(function (c, i) { return carte(c, ETAT.onglet === "tournee" ? i : undefined); }).join(""))
        : '<div class="vide"><p class="vide__ico">' + (ETAT.onglet === "tournee" ? "🛵" : "✅") + '</p>' +
          '<p>' + (ETAT.onglet === "tournee" ? "Rien à livrer pour l'instant." : "Aucune livraison terminée.") + '</p></div>') +
      /* V201 : la carte et l'itinéraire complet passent sous les arrêts. */
      (ETAT.onglet === "tournee" && enCours.length && window.Corner69Nav
        ? window.Corner69Nav.tournee(enCours.map(function (c) {
            return [c.adresse, c.code_postal, c.ville].filter(Boolean).join(" ");
          }))
        : "") +
      bandeauGpsHorsCarte(enCours) +
      (ETAT.onglet === "tournee" && enCours.length ? '<div id="lvCarteSlot"></div>' : "");
    majStatut();
    monterCarte(enCours);
    brancherArrets();
    retouchesErgonomie(enCours);
  }

  /* V273 : mode d'emploi en trois gestes, ouvert à la première visite puis replié. */
  function aideTournee(enCours) {
    if (ETAT.onglet !== "tournee" || !enCours.length) return "";
    var vu = false; try { vu = localStorage.getItem("corner69.livreur.aide.vue") === "1"; } catch (e) {}
    return '<details class="lv-aide" id="lvAide"' + (vu ? "" : " open") + '><summary>❓ Comment ça marche ?</summary>' +
      '<ol><li><b>Partir vers ce client</b> : touchez le bouton quand vous quittez la boutique avec la commande.</li>' +
      '<li><b>Y aller</b> : touchez Google Maps ou Waze, l’adresse du client est déjà remplie.</li>' +
      '<li><b>Livrée</b> : une fois la commande remise (et payée si c’est en espèces), touchez « Livrée ». Le client est prévenu et l’arrêt suivant s’affiche.</li></ol>' +
      '<p>Besoin de prévenir le client ? Les boutons « J’arrive » et « Je suis devant » préparent le message pour vous.</p></details>';
  }
  /* V273 : écran maintenu allumé pendant la tournée + libellé clair sur les boutons de navigation. */
  var verrouEcran = null;
  function garderEcranAllume(actif) {
    try {
      if (!actif) { if (verrouEcran) { verrouEcran.release(); verrouEcran = null; } return; }
      if (verrouEcran || !navigator.wakeLock || document.hidden) return;
      navigator.wakeLock.request("screen").then(function (v) {
        verrouEcran = v; v.addEventListener("release", function () { if (verrouEcran === v) verrouEcran = null; });
      }).catch(function () {});
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && ETAT.visibles && ETAT.visibles.length) garderEcranAllume(true); });
  function retouchesErgonomie(enCours) {
    $$(".nav-apps:not(.nav-apps--tournee) .nav-apps__titre").forEach(function (t) { t.textContent = "🧭 Y aller avec"; });
    /* Le mode d'emploi s'ouvre une seule fois ; ensuite il reste replié (le livreur peut le rouvrir). */
    if ($("#lvAide") && $("#lvAide").open) { try { localStorage.setItem("corner69.livreur.aide.vue", "1"); } catch (e) {} }
    garderEcranAllume(ETAT.onglet === "tournee" && !!(enCours && enCours.length));
  }

  /* V182 : défilement des arrêts — position gardée entre deux actualisations, points et compteur à jour. */
  function brancherArrets() {
    var piste = $("#lvStops");
    if (!piste) return;
    var cartes = $$(".g-cmd", piste);
    function indexCourant() {
      var x = piste.scrollLeft, meilleur = 0, ecart = Infinity;
      cartes.forEach(function (el, i) { var d = Math.abs(el.offsetLeft - piste.offsetLeft - x); if (d < ecart) { ecart = d; meilleur = i; } });
      return meilleur;
    }
    function marquerArret(i) {
      var num = $("#lvArretNum"); if (num) num.textContent = String(i + 1);
      $$("[data-arret-point]").forEach(function (p) { p.classList.toggle("on", Number(p.getAttribute("data-arret-point")) === i); });
      var prec = document.querySelector('[data-arret-pas="-1"]'), suiv = document.querySelector('[data-arret-pas="1"]');
      if (prec) prec.disabled = i <= 0;
      if (suiv) suiv.disabled = i >= cartes.length - 1;
      if (cartes[i]) ETAT.arretRef = cartes[i].getAttribute("data-ref");
      ajusterHauteur(i);
    }
    /* V278 : la piste prend la hauteur de l'arrêt affiché (plus de grand vide sous un arrêt court). */
    var suivi = null;
    function ajusterHauteur(i) {
      var el = cartes[i]; if (!el) return;
      piste.style.height = el.offsetHeight + "px";
      if (window.ResizeObserver) {
        if (suivi) suivi.disconnect();
        suivi = new ResizeObserver(function () { piste.style.height = el.offsetHeight + "px"; });
        suivi.observe(el);
      }
    }
    var depart = 0;
    if (ETAT.arretRef) cartes.forEach(function (el, i) { if (el.getAttribute("data-ref") === ETAT.arretRef) depart = i; });
    if (depart && cartes[depart]) piste.scrollLeft = cartes[depart].offsetLeft - piste.offsetLeft;
    marquerArret(depart);
    var minuterie = null;
    piste.addEventListener("scroll", function () {
      clearTimeout(minuterie);
      minuterie = setTimeout(function () { marquerArret(indexCourant()); }, 60);
    }, { passive: true });
  }
  function allerArret(i, doux) {
    var piste = $("#lvStops"); if (!piste) return false;
    var cartes = $$(".g-cmd", piste); if (!cartes.length) return false;
    i = Math.max(0, Math.min(cartes.length - 1, i));
    ETAT.arretRef = cartes[i].getAttribute("data-ref");
    piste.scrollTo({ left: cartes[i].offsetLeft - piste.offsetLeft, behavior: doux === false ? "auto" : "smooth" });
    return true;
  }

  /* V112 : sur l'onglet « Livrées » la carte n'est pas montée, mais le partage GPS peut
     continuer. Le livreur doit toujours pouvoir l'arrêter depuis cet onglet. */
  function bandeauGpsHorsCarte(enCours) {
    var M = window.Corner69LivreurMap;
    if (ETAT.onglet === "tournee" || !enCours.length || !M || !M.suiviActif || !M.suiviActif()) return "";
    return '<div class="lv-maj-ligne" role="status"><span class="lv-maj">📍 Partage GPS actif pendant votre tournée.</span>' +
      '<button class="btn btn--fantome btn--mini" type="button" data-arreter-gps>Arrêter le partage</button></div>';
  }

  /* La carte est un module à part : s'il manque ou échoue, la liste, les
     adresses et les liens Google Maps / Waze continuent de fonctionner. */
  function monterCarte(enCours) {
    var slot = $("#lvCarteSlot");
    if (!window.Corner69LivreurMap) return;
    /* Quand la tournée active devient vide (dernière livraison terminée,
       commandes réaffectées ou retirées), la carte n'est plus montée dans
       le DOM. Arrêter aussi le watch local et purger le partage serveur :
       ne pas laisser le GPS tourner en arrière-plan sans arrêt à livrer. */
    if (!enCours || !enCours.length) {
      if (window.Corner69LivreurMap.desactiverSuiviGps) {
        /* V113 : tournée vide = pause ; l'accord du livreur est gardé pour la prochaine tournée. */
        window.Corner69LivreurMap.desactiverSuiviGps({ garderConsentement: true });
      }
      return;
    }
    if (!slot) return;
    window.Corner69LivreurMap.monter(slot, enCours, {
      onSelect: function (ref) {
        $$(".g-cmd").forEach(function (el) { el.classList.toggle("g-cmd--choisie", el.getAttribute("data-ref") === ref); });
        var el = document.querySelector('.g-cmd[data-ref="' + (window.CSS && CSS.escape ? CSS.escape(ref) : ref) + '"]');
        if (el && el.parentNode && el.parentNode.id === "lvStops") { allerArret($$(".g-cmd", el.parentNode).indexOf(el)); el.parentNode.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
        else if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      },
      enregistrerGeo: API.livreurGeo ? function (ref, lat, lng, h) { API.livreurGeo(ref, lat, lng, h).catch(function () {}); } : null,
      suiviGpsAutorise: ETAT.serveur && ETAT.suiviGpsClient,
      transmettrePosition: API.livreurGeoLive ? transmettreGpsPourCommandes : null,
      arreterPartage: API.livreurStopGeo ? arreterGpsApresEnvois : null
    });
  }

  /* Le bandeau de tete : vehicule, nombre d'arrets, ordre du jour. */
  function bandeauTournee(enCours) {
    if (ETAT.onglet !== "tournee" || !enCours.length) return "";
    var premier = enCours[0], veh = "";
    try {
      var v = JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {};
      veh = v[premier.ref] || "";
    } catch (e) {}
    return '<section class="lv-resume" aria-label="Résumé de la tournée">' +
      '<div class="lv-resume__intro"><span class="lv-resume__eyebrow">VOTRE TOURNÉE</span><strong>' +
        enCours.length + ' arrêt' + (enCours.length > 1 ? 's' : '') + ' à effectuer</strong>' +
        (veh ? '<small>Véhicule : ' + esc(veh) + '</small>' : '<small>Suivez les étapes dans l’ordre prévu.</small>') +
      '</div><div class="lv-resume__stats"><div><b>' + enCours.length + '</b><span>À livrer</span></div>' +
        '<div><b>' + ETAT.finies + '</b><span>Livrées</span></div></div>' +
      /* V272 : avancement de la tournée (affichage seulement). */
      (function () {
        var total = enCours.length + (ETAT.finies || 0), pct = total ? Math.round((ETAT.finies || 0) * 100 / total) : 0;
        return '<div class="lv-resume__avance"><div class="lv-resume__bar" role="progressbar" aria-label="Avancement de la tournée" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
          '<small>' + (ETAT.finies || 0) + ' livrée' + ((ETAT.finies || 0) > 1 ? 's' : '') + ' sur ' + total + '</small></div>';
      })() +
      '</section>';
  }

  /* Canal de contact choisi par le client à la commande.
     Le livreur ne choisit pas un autre canal à sa place. */
  function canalContact(c) {
    return String(c.contact_canal || c.contact || "").toLowerCase();
  }
  function valeurContact(c) {
    return String(c.contact_valeur || (canalContact(c) === "phone" ? c.client_tel : "") || "").trim();
  }
  function lienMessage(c, texte) {
    var canal = canalContact(c), cible = valeurContact(c);
    var msg = encodeURIComponent(texte);
    var numero = cible.replace(/[^\d+]/g, "");
    if (!cible) return "";
    if (canal === "whatsapp" && numero.replace(/\D/g, "").length >= 8) return "https://wa.me/" + numero.replace(/\D/g, "") + "?text=" + msg;
    if (canal === "sms" && numero.replace(/\D/g, "").length >= 8) return "sms:" + numero + "?&body=" + msg;
    if (canal === "phone" && numero.replace(/\D/g, "").length >= 8) return "tel:" + numero;
    if (canal === "telegram" && /^@?[a-zA-Z0-9_]{5,32}$/.test(cible)) return "https://t.me/" + cible.replace(/^@/, "") + "?text=" + msg;
    return "";
  }
  function nomCanal(c) {
    return ({ whatsapp: "WhatsApp", sms: "SMS", phone: "Téléphone", telegram: "Telegram" })[canalContact(c)] || "canal choisi";
  }
  function icoContact(c) {
    var n = ({ whatsapp: "whatsapp", sms: "sms", phone: "phone", telegram: "telegram" })[canalContact(c)];
    return n && window.STVIcones ? window.STVIcones.pastille(n) : "";
  }
  function actionCanal(c) {
    return canalContact(c) === "phone" ? "Appeler le client" : "Ouvrir " + nomCanal(c);
  }

  /* Notes envoyées par le livreur au client — mode démo local.
     Elles sont partagées entre les pages du même navigateur/origine. */
  var CLE_NOTES_CLIENT = "corner69.notes.client";
  function lireNotesClient(ref) {
    var toutes = lire(CLE_NOTES_CLIENT, {}) || {};
    return Array.isArray(toutes[ref]) ? toutes[ref] : [];
  }
  function notesDe(c) {
    if (API.enLigne) return Array.isArray(c.notes_livreur) ? c.notes_livreur : [];
    return lireNotesClient(c.ref).map(function (n) { return { texte: n.texte, date: n.date }; });
  }
  function envoyerNoteClient(ref, texte, bouton) {
    texte = String(texte || "").trim().slice(0, 400);
    if (!texte) { dire("Écrivez un message avant de l'envoyer.", "ko"); return; }
    if (API.enLigne) {
      /* Connecté : la note est écrite dans la base centrale, rattachée à la
         commande et au livreur de la SESSION (jamais à un identifiant du navigateur). */
      if (!API.livreurNote) { dire("L'envoi de notes n'est pas disponible sur ce serveur.", "ko"); return; }
      if (bouton) { bouton.disabled = true; bouton.textContent = "Envoi…"; }
      API.livreurNote(ref, texte).then(function (r) {
        var c = ETAT.commandes.filter(function (x) { return x.ref === ref; })[0];
        if (c) { c.notes_livreur = (c.notes_livreur || []).concat([{ texte: texte, date: (r && r.date) || new Date().toISOString() }]); }
        ETAT.brouillons[ref] = "";
        dire("Message ajouté au suivi du client.", "ok");
        rendre();
      }).catch(function (e) {
        if (bouton) { bouton.disabled = false; bouton.textContent = "Envoyer au suivi client"; }
        dire(e.message + " Votre texte est conservé : réessayez.", "ko");
      });
      return;
    }
    var toutes = lire(CLE_NOTES_CLIENT, {}) || {};
    var liste = Array.isArray(toutes[ref]) ? toutes[ref] : [];
    liste.push({ texte: texte, livreur: "Livreur", date: new Date().toISOString() });
    toutes[ref] = liste.slice(-30);
    try {
      localStorage.setItem(CLE_NOTES_CLIENT, JSON.stringify(toutes));
      dire("Message ajouté au suivi client.", "ok");
      rendre();
    } catch (e) {
      dire("Impossible d'enregistrer le message sur cet appareil.", "ko");
    }
  }

  /* V201 : carte d'arrêt pensée pour le livreur pressé — le client et l'adresse d'abord, puis l'action
     principale en grand (Partir / Livrée), Appeler et l'itinéraire, et seulement ensuite le message au client. */
  /* V273 : feuille de confirmation avant de valider une livraison (évite le faux appui) ; rappelle d'encaisser en espèces. */
  function fermerConfirmation() {
    var d = document.getElementById("lvConfirm");
    if (d && d.parentNode) d.parentNode.removeChild(d);
    document.documentElement.classList.remove("lv-confirm-ouverte");
  }
  function confirmerLivraison(ref) {
    var c = ETAT.commandes.filter(function (x) { return x.ref === ref; })[0];
    if (!c) return;
    fermerConfirmation();
    var adresse = [c.adresse, c.code_postal, c.ville].filter(Boolean).join(", ");
    var cash = c.paiement === "especes" && !c.montant_masque && c.total !== undefined && c.total !== null;
    var d = document.createElement("div");
    d.id = "lvConfirm"; d.className = "lv-confirm"; d.setAttribute("data-ref", ref);
    d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "lvConfirmTitre");
    d.innerHTML = '<div class="lv-confirm__fond" data-confirm-non></div>' +
      '<div class="lv-confirm__feuille">' +
        '<h2 id="lvConfirmTitre">Confirmer la livraison ?</h2>' +
        '<p class="lv-confirm__qui"><b>' + esc(c.client_nom) + '</b><br>' + esc(adresse) + '</p>' +
        (cash ? '<p class="lv-confirm__cash">💶 Encaissez <b>' + euros(c.total) + '</b> avant de confirmer.</p>' : '') +
        '<p class="lv-confirm__aide">Le client sera prévenu que sa commande est livrée.</p>' +
        '<button class="btn btn--accent lv-action" type="button" data-confirm-oui>✓ Oui, c’est livré</button>' +
        '<button class="btn btn--fantome lv-duo" type="button" data-confirm-non>Pas encore</button>' +
      '</div>';
    document.body.appendChild(d);
    document.documentElement.classList.add("lv-confirm-ouverte");
    var oui = d.querySelector("[data-confirm-oui]"); if (oui) oui.focus();
  }
  /* V273 : messages tout faits pour prévenir le client d'un geste. */
  var MESSAGES_RAPIDES = [
    ["🛵 J’arrive", "Bonjour, je suis votre livreur, j’arrive dans quelques minutes."],
    ["📍 Je suis devant", "Bonjour, je suis devant chez vous avec votre commande."],
    ["📞 Rappelez-moi", "Bonjour, je n’arrive pas à vous joindre. Pouvez-vous me rappeler ?"]
  ];
  function actionPrincipale(c, i) {
    if (i < 2) return '<p class="lv-attente">⏳ En attente de préparation par la boutique</p>';
    if (i === 2) return '<button class="btn btn--accent lv-action" type="button" data-livre="' + esc(c.ref) + '" data-etape="3">🛵 Partir vers ce client</button>';
    if (i === 3) return '<button class="btn btn--accent lv-action" type="button" data-livre="' + esc(c.ref) + '" data-etape="4">✓ Livrée</button>';
    return '<p class="lv-fini">✓ Livrée</p>';
  }
  function carte(c, rang) {
    var i = Number(c.etape || 0);
    var adresse = [c.adresse, c.code_postal, c.ville].filter(Boolean).join(", ");
    var tel = chiffres(c.client_tel).length >= 9 ? c.client_tel : "";
    return '<article class="g-cmd lv-arret' + (i >= 4 ? " g-cmd--finie" : "") + '" data-ref="' + esc(c.ref) + '">' +
      '<div class="lv-arret__tete">' +
        (typeof rang === "number" ? '<b class="g-rang">' + (rang + 1) + '</b>' : "") +
        '<b class="lv-arret__nom">' + esc(c.client_nom) + '</b>' +
        (c.total !== undefined && c.total !== null && !c.montant_masque ? '<b class="g-cmd__total">' + euros(c.total) + '</b>' : "") +
      '</div>' +
      '<p class="lv-arret__adr">' + esc(adresse) + '</p>' +
      (c.note ? '<p class="lv-arret__note">« ' + esc(c.note) + ' »</p>' : "") +
      '<div class="g-cmd__etat"><b class="g-cmd__ref">' + esc(c.ref) + '</b><span class="g-cmd__heure">' + heure(c.cree_le) + '</span>' +
        '<span class="g-cmd__puce">' + esc(pastille(i)) + '</span>' +
        /* V115 : en espèces, le livreur doit savoir qu'il encaisse à la remise (montant visible seulement si autorisé). */
        (c.paiement === "especes" && !c.montant_masque ? '<span class="g-cmd__puce lv-especes">' + (i >= 4 ? "💶 Encaissé" : "💶 À encaisser à la remise") + '</span>' : "") +
        (c.creneau ? '<span class="g-cmd__puce">🕒 ' + esc(c.creneau) + '</span>' : "") + '</div>' +
      /* Parcours par métier : commande à offrir, la remise se fait au destinataire. */
      (c.destinataire
        ? '<div class="g-consigne">🎁 <b>À remettre à : ' + esc(c.destinataire) + '</b>' +
            (chiffres(c.destinataire_tel).length >= 9 ? ' · <a href="tel:' + esc(c.destinataire_tel) + '">' + esc(c.destinataire_tel) + '</a>' : "") +
          '</div>'
        : "") +
      (c.date_souhaitee ? '<div class="g-consigne">📅 Souhaitée le ' + esc(window.STVParcours ? window.STVParcours.dateLisible(c.date_souhaitee) : c.date_souhaitee) + '</div>' : "") +
      (motDe(c.ref) || vehiculeDe(c.ref)
        ? '<div class="g-consigne">' +
            (vehiculeDe(c.ref) ? '<b>🚗 ' + esc(vehiculeDe(c.ref)) + '</b>' : "") +
            (motDe(c.ref) ? (vehiculeDe(c.ref) ? '<br>' : "") + '📝 ' + esc(motDe(c.ref)) : "") +
          '</div>'
        : "") +
      (!c.articles_masques && (c.articles || []).length
        ? '<div class="g-cmd__articles">' + c.articles.map(function (a) {
            return esc(a.qte) + " × " + esc(a.nom);
          }).join("<br>") + '</div>'
        : "") +
      '<div class="lv-actions">' + actionPrincipale(c, i) +
        (tel || c.adresse || c.ville ? '<div class="lv-actions__duo">' +
          (tel ? '<a class="btn btn--fantome lv-duo" href="tel:' + esc(tel) + '">📞 Appeler</a>' : "") +
          (c.adresse || c.ville ? '<button class="btn btn--fantome lv-duo" type="button" data-carte-ref="' + esc(c.ref) + '">🗺️ Sur la carte</button>' : "") +
        '</div>' : "") +
      '</div>' +
      (window.Corner69Nav ? window.Corner69Nav.boutons(c) : "") +
      '<div class="bloc-champ" style="margin-top:11px">' +
        '<label class="etiquette" for="noteClient-' + esc(c.ref) + '">Prévenir le client · ' + esc(nomCanal(c)) + '</label>' +
        '<div class="lv-rapides" role="group" aria-label="Messages rapides">' + MESSAGES_RAPIDES.map(function (m, k) {
          return '<button class="lv-rapide" type="button" data-msg-rapide="' + k + '" data-ref-msg="' + esc(c.ref) + '">' + esc(m[0]) + '</button>';
        }).join("") + '</div>' +
        '<textarea class="champ" id="noteClient-' + esc(c.ref) + '" rows="2" maxlength="400" ' +
          'placeholder="Bonjour, je suis votre livreur…">' + esc(ETAT.brouillons[c.ref] || "") + '</textarea>' +
        ((notesDe(c)).length ? '<div class="g-notes">' + notesDe(c).slice(-5).map(function (n) {
          return '<div class="g-note"><span>' + esc(heure(n.date)) + '</span> ' + esc(n.texte) + '</div>';
        }).join("") + '</div>' : '') +
        '<div class="g-cmd__actions">' +
          '<button class="btn btn--fantome btn--mini btn-canal" type="button" data-contact-client="' + esc(c.ref) + '">' + icoContact(c) + '<span>' + esc(actionCanal(c)) + '</span></button>' +
          ((!API.enLigne || API.livreurNote) ? '<button class="btn btn--fantome btn--mini" type="button" data-note-client="' + esc(c.ref) + '">' + (API.enLigne ? 'Envoyer au suivi client' : 'Ajouter au suivi démo') + '</button>' : '') +
        '</div>' +
        '<small class="r-aide">Touchez un message tout prêt, puis envoyez-le. Vous le validez dans votre messagerie.</small>' +
      '</div>' +
    '</article>';
  }

  /* Le mot du commerçant et le véhicule, posés depuis la gestion.
     Ils restent dans le navigateur en démonstration, et viendront
     de la base une fois Supabase branché. */
  function motDe(ref) {
    try {
      var m = JSON.parse(localStorage.getItem("corner69.messages.livreur")) || {};
      return m[ref] || "";
    } catch (e) { return ""; }
  }
  function vehiculeDe(ref) {
    try {
      var v = JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {};
      return v[ref] || "";
    } catch (e) { return ""; }
  }

  function pastille(i) {
    var e = ["🧾 Reçue", "📦 En préparation", "🛍️ Prête à partir", "🎯 En route", "✅ Livrée"]; /* V278 : « Prête à partir » au lieu de « En tournée » (le bouton dit « Partir vers ce client »). */
    return e[Math.max(0, Math.min(4, i))];
  }

  /* =======================================================
     ACTIONS
     ======================================================= */
  /* V273 : après « Livrée », on reste sur la tournée tant qu'il reste des arrêts (au lieu de sauter sur « Livrées »). */
  function ongletApresLivraison() {
    return ETAT.commandes.some(function (x) { return Number(x.etape) < 4; }) ? "tournee" : "finies";
  }
  function apresMarquage(etape) {
    if (Number(etape) >= 4) { try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); } }
  }
  function messageApresMarquage(ref, etape) {
    if (Number(etape) < 4) return ref + " en route";
    return ETAT.onglet === "tournee" ? ref + " livrée ✓ — voici l’arrêt suivant." : ref + " livrée ✓ — tournée terminée, bravo !";
  }
  function marquer(ref, etape) {
    var c = null;
    for (var i = 0; i < ETAT.commandes.length; i++) if (ETAT.commandes[i].ref === ref) c = ETAT.commandes[i];
    if (!c) return;
    if (Number(etape) > Number(c.etape || 0) + 1) {
      dire("Cette étape n'est pas encore disponible.", "ko");
      return;
    }
    if (Number(c.etape || 0) < 2 && Number(etape) === 3) {
      dire("La boutique doit d'abord préparer la commande.", "ko");
      return;
    }

    if (c.demo || !API.enLigne) {
      var loc = lire(CLE_DEMO, {}) || {};
      if (loc[ref]) { loc[ref].etape = etape; }
      else { loc[ref] = { etape: etape, cree_le: c.cree_le }; }
      try { localStorage.setItem(CLE_DEMO, JSON.stringify(loc)); } catch (e) {}
      c.etape = etape;
      if (etape >= 4) ETAT.onglet = ongletApresLivraison();
      rendre();
      apresMarquage(etape);
      dire(messageApresMarquage(ref, etape), "ok");
      return;
    }

    API.livreurMarquer(mdp(), ref, etape).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Refusé.");
      c.etape = Number(r.etape);
      c.statut = r.statut;
      if (c.etape >= 4) ETAT.onglet = ongletApresLivraison();
      rendre();
      apresMarquage(c.etape);
      dire(messageApresMarquage(ref, c.etape), "ok");
      /* V152 : au départ, la position part tout de suite ; si le partage n'est pas activé, on le rappelle. */
      if (c.etape === 3 && ETAT.suiviGpsClient) {
        var carteL = window.Corner69LivreurMap;
        if (carteL && carteL.suiviActif && carteL.suiviActif()) { setTimeout(function () { carteL.envoyerMaintenant && carteL.envoyerMaintenant(); }, 300); }
        else dire(ref + " en route. Touchez « 📍 Partager ma position avec les clients » sur la carte pour que votre client vous suive.", "ok");
      }
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  /* =======================================================
     ÉVÉNEMENTS + DÉMARRAGE
     ======================================================= */
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-arreter-gps]")) {
      if (window.Corner69LivreurMap && window.Corner69LivreurMap.desactiverSuiviGps) window.Corner69LivreurMap.desactiverSuiviGps();
      rendre(); return;
    }
    var pas = e.target.closest("[data-arret-pas]");
    if (pas) {
      var cartesP = $$("#lvStops .g-cmd"), courant = 0;
      cartesP.forEach(function (el, i) { if (el.getAttribute("data-ref") === ETAT.arretRef) courant = i; });
      allerArret(courant + Number(pas.getAttribute("data-arret-pas"))); return;
    }
    var point = e.target.closest("[data-arret-point]");
    if (point) { allerArret(Number(point.getAttribute("data-arret-point"))); return; }
    var ong = e.target.closest("[data-onglet]");
    if (ong) { ETAT.onglet = ong.getAttribute("data-onglet"); rendre(); return; }
    var contactBtn = e.target.closest("[data-contact-client]");
    if (contactBtn) {
      var refContact = contactBtn.getAttribute("data-contact-client");
      var commandeContact = ETAT.commandes.filter(function (x) { return x.ref === refContact; })[0];
      var carteContact = contactBtn.closest(".g-cmd");
      var champContact = carteContact && carteContact.querySelector("textarea");
      var texteContact = champContact ? champContact.value.trim() : "";
      if (!commandeContact) { dire("Commande introuvable.", "ko"); return; }
      if (!texteContact) texteContact = "Bonjour, je suis votre livreur pour la commande " + refContact + ". Je vous contacte au sujet de votre livraison.";
      var urlContact = lienMessage(commandeContact, texteContact);
      if (!urlContact) {
        dire(canalContact(commandeContact) === "telegram"
          ? "Le client a choisi Telegram, mais son identifiant ne permet pas d’ouvrir une conversation directe. Un envoi via le bot connecté doit être configuré."
          : "Aucune coordonnée valide n’est enregistrée pour le canal choisi par le client.", "ko");
        return;
      }
      window.location.href = urlContact;
      return;
    }
    var noteBtn = e.target.closest("[data-note-client]");
    if (noteBtn) {
      var refNote = noteBtn.getAttribute("data-note-client");
      var carteNote = noteBtn.closest(".g-cmd");
      var champNote = carteNote && carteNote.querySelector("textarea");
      envoyerNoteClient(refNote, champNote ? champNote.value : "", noteBtn);
      return;
    }
    var carteBtn = e.target.closest("[data-carte-ref]");
    if (carteBtn) {
      var refCarte = carteBtn.getAttribute("data-carte-ref");
      var slot = $("#lvCarteSlot");
      if (window.Corner69LivreurMap) window.Corner69LivreurMap.choisir(refCarte);
      if (slot && slot.scrollIntoView) slot.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var rafr = e.target.closest("[data-rafraichir]");
    if (rafr) {
      e.preventDefault();
      rafr.disabled = true; rafr.classList.add("tourne");
      setTimeout(function () { rafr.disabled = false; rafr.classList.remove("tourne"); }, 8000);
      ETAT.enCours = false;
      rafraichir(true);
      return;
    }
    var oui = e.target.closest("[data-confirm-oui]");
    if (oui) {
      var dConf = document.getElementById("lvConfirm"), refConf = dConf && dConf.getAttribute("data-ref");
      fermerConfirmation();
      if (refConf) marquer(refConf, 4);
      return;
    }
    if (e.target.closest("[data-confirm-non]")) { fermerConfirmation(); return; }
    var rapide = e.target.closest("[data-msg-rapide]");
    if (rapide) {
      var m = MESSAGES_RAPIDES[Number(rapide.getAttribute("data-msg-rapide"))], refR = rapide.getAttribute("data-ref-msg");
      var zoneR = rapide.closest(".g-cmd"), champR = zoneR && zoneR.querySelector("textarea");
      if (m && champR) { champR.value = m[1]; ETAT.brouillons[refR] = m[1]; try { champR.focus({ preventScroll: true }); } catch (e2) {} }
      /* V278 : le message est prêt → le bouton d'envoi s'allume pour montrer l'étape suivante. */
      if (zoneR) {
        $$(".lv-rapide", zoneR).forEach(function (x) { x.classList.toggle("on", x === rapide); });
        var envoyer = zoneR.querySelector("[data-contact-client]");
        if (envoyer) { envoyer.classList.add("lv-pret"); try { envoyer.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e3) {} }
      }
      return;
    }
    var lv = e.target.closest("[data-livre]");
    if (lv) {
      var etapeLv = Number(lv.getAttribute("data-etape"));
      if (etapeLv >= 4) confirmerLivraison(lv.getAttribute("data-livre"));
      else marquer(lv.getAttribute("data-livre"), etapeLv);
      return;
    }
  });

  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermerConfirmation(); });

  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t && t.tagName === "TEXTAREA" && /^noteClient-/.test(t.id || "")) ETAT.brouillons[t.id.replace(/^noteClient-/, "")] = t.value;
  });

  /* =======================================================
     ACTUALISATION (connecté) — nouvelles données sans rechargement
     Interroge le serveur toutes les 30 s tant que la page est visible,
     et au retour sur l'onglet. Ce n'est PAS du push temps réel : la page
     le dit (« Actualisé à … »). Pas de rafraîchissement pendant la saisie
     d'un message, pour ne jamais effacer un texte en cours.
     ======================================================= */
  var minuteurMaj = null;
  function enSaisie() {
    var a = document.activeElement;
    return !!(a && a.tagName === "TEXTAREA");
  }
  function rafraichir(manuel) {
    if (!API.enLigne || !mdp() || ETAT.enCours) return;
    if (!manuel && (document.hidden || enSaisie())) return;
    ETAT.enCours = true;
    commandesEnLigne().then(function (r) {
      ETAT.enCours = false;
      var sig = JSON.stringify(r.commandes);
      var gpsChanged = ETAT.suiviGpsClient !== (r.suivi_gps_client === true);
      ETAT.suiviGpsClient = r.suivi_gps_client === true;
      ETAT.hors = false;
      ETAT.maj = new Date().toISOString();
      var nouveau = sig !== ETAT.sig;
      if (nouveau || gpsChanged) { ETAT.sig = sig; ETAT.commandes = r.commandes; rendre(); }
      else majStatut();
      if (manuel) {
        var nb = (r.commandes || []).filter(function (c) { return Number(c.etape) < 4; }).length;
        dire(nouveau ? "Tournée mise à jour : " + nb + " livraison" + (nb > 1 ? "s" : "") + " à faire." : (nb ? "À jour : " + nb + " livraison" + (nb > 1 ? "s" : "") + " à faire." : "À jour : aucune livraison ne vous est affectée pour l’instant."), "ok");
      }
      var bt = document.querySelector("[data-rafraichir]"); if (bt) { bt.disabled = false; bt.classList.remove("tourne"); }
    }).catch(function (e) {
      ETAT.enCours = false;
      if (/session|expir|refus|désactiv/i.test(e.message) && e.statut !== undefined && (e.statut === 401 || e.statut === 403)) {
        ETAT.suiviGpsClient = false; /* V112 : plus aucun envoi en file avec une session morte */
        garderMdp(""); rendreConnexion(); dire("Session terminée. Reconnectez-vous.", "ko"); return;
      }
      ETAT.hors = true; majStatut();
      var bt2 = document.querySelector("[data-rafraichir]"); if (bt2) { bt2.disabled = false; bt2.classList.remove("tourne"); }
      if (manuel) dire(e.message, "ko");
    });
  }
  function majStatut() {
    var z = $("#lvStatutMaj");
    if (!z) return;
    z.textContent = ETAT.hors
      ? "⚠️ Hors connexion — dernière mise à jour à " + (heure(ETAT.maj) || "—") + ". Nouvelle tentative automatique."
      : "Actualisé à " + (heure(ETAT.maj) || "—");
    z.className = "lv-maj" + (ETAT.hors ? " lv-maj--ko" : "");
  }
  function lancerActualisation() {
    if (minuteurMaj || !API.enLigne) return;
    minuteurMaj = setInterval(function () { rafraichir(false); }, 30000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) rafraichir(false); });
    window.addEventListener("online", function () { rafraichir(false); });
  }

  /* Lien personnel temporaire : #acces=… (fragment, jamais envoyé dans les journaux
     du serveur web). Échangé une seule fois, puis retiré de l'adresse. */
  /* V225 : lien de connexion directe #cle=… (code ou mot de passe du livreur) : un geste, aucune saisie.
     Réutilisable tant que la boutique ne change pas l'accès ; jamais conservé dans le navigateur. */
  function accesParLien() {
    if (!CENTRAL) return false;
    var m = /(?:^|[#&])(acces|cle)=([A-Za-z0-9]{4,80})/.exec(location.hash || "");
    if (!m || (m[1] === "acces" && m[2].length < 20)) return false;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    $("#pileLivreur").innerHTML = '<div class="g-connexion">' + logoHtml() + '<p class="plomb">Connexion à votre tournée…</p></div>';
    API.livreurVerifier(m[2]).then(function () { charger(false); }).catch(function (e) {
      rendreConnexion();
      dire(/réseau/i.test(e.message) ? e.message : m[1] === "cle"
        ? "Ce lien n'est plus valable : la boutique a changé votre accès. Demandez-lui le nouveau lien."
        : "Ce lien n'est plus valable (déjà utilisé ou expiré). Demandez-en un nouveau à la boutique.", "ko");
    });
    return true;
  }

  /* V154 : la page livreur reprend la palette de la boutique (réglage public de la vitrine).
     La dernière palette connue est appliquée tout de suite, puis rafraîchie. */
  function themeBoutique() {
    var T = window.CORNER69_TENANT, cfg = window.CORNER69_TENANT_CONFIG || {};
    if (!T || T.localDemo || !T.slug || !window.Corner69Theme || !window.fetch) return false;
    var cleT = "corner69.livreur.theme." + T.slug;
    try { var connu = localStorage.getItem(cleT); if (connu) window.Corner69Theme.appliquer(connu); } catch (e) {}
    var base = String(window.URL_BASE || cfg.centralUrl || "").replace(/\/+$/, ""), cle = String(window.CLE_PUBLIQUE || cfg.centralPublishableKey || "");
    if (!base || !cle) return false;
    fetch(base + "/functions/v1/tenant-storefront-api", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: cle },
      body: JSON.stringify({ slug: T.slug, action: "catalogue" })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var th = d && d.reglages && typeof d.reglages.theme === "string" ? d.reglages.theme : "";
      if (th && window.Corner69Theme.palettes && window.Corner69Theme.palettes[th]) {
        window.Corner69Theme.appliquer(th);
        try { localStorage.setItem(cleT, th); } catch (e) {}
      }
    }).catch(function () {});
    return true;
  }
  /* V154 : sur une vraie boutique, le livreur voit le nom de la boutique (pas la marque de la plateforme). */
  function logoHtml() {
    var T = window.CORNER69_TENANT;
    if (T && !T.localDemo && T.slug) {
      var nom = (T.nom || (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.nom) || "").trim();
      if (nom) return '<p class="g-logo">' + esc(nom) + '</p>';
    }
    return '<p class="g-logo">Shop<b>Tavitrine</b></p>';
  }
  function masquerLiensDemo() {
    var T = window.CORNER69_TENANT;
    if (T && !T.localDemo && T.slug) { var l = document.querySelector("p.liens"); if (l) l.style.display = "none"; }
  }
  function demarrer() {
    masquerLiensDemo();
    if (themeBoutique()) {
      /* palette appliquée depuis la boutique */
    } else if (window.Corner69StoreConfig) {
      window.Corner69StoreConfig.apply();
    } else {
      var theme = (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.theme) || "nuit-cafe";
      if (window.Corner69Theme) window.Corner69Theme.appliquer(theme);
    }
    lancerActualisation();
    if (accesParLien()) return;
    if (API.enLigne && mdp()) charger(false);
    else rendreConnexion();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
