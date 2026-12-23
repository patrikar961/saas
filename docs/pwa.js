/* SHOPTAVITRINE V185 — application installable (PWA, étape 1).
   - Vitrine d'une boutique (index.html?boutique=…) : manifeste propre à la boutique, pour que l'icône
     installée rouvre CETTE boutique (nom de la boutique, adresse avec ?boutique=…).
   - Autres pages (présentation, espace commerçant, livreur) : manifeste de la plateforme (manifest.webmanifest).
   - Service worker prudent (sw.js) : pages toujours relues sur le réseau, seuls les fichiers versionnés
     (?v=…) sont gardés en cache. Rien n'est mis en cache côté serveur de données.
   Les notifications push (étape 2) demanderont une clé serveur : rien n'est activé ici. */
(function () {
  "use strict";
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  var slug = String(params.get("boutique") || "").trim().toLowerCase();
  var page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var estVitrine = page === "index.html" || page === "";
  var slugValide = /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug);
  var estGestion = page === "gestion.html";
  /* V187.1 : sur iPhone / iPad, AUCUN manifeste. Safari installe alors exactement la page ouverte
     (avec ?boutique=…), son titre (apple-mobile-web-app-title) et son icône (apple-touch-icon).
     Un manifeste généré à la volée faisait échouer « Sur l'écran d'accueil » sur certains iPhone. */
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function nomBoutique() {
    try {
      var mem = JSON.parse(localStorage.getItem("stv.prechargeur." + slug) || "null");
      if (mem && mem.nom) return String(mem.nom).slice(0, 60);
    } catch (e) {}
    return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : "Ma boutique";
  }
  /* V220 : icône de l'application = logo de la boutique (image du préchargeur), pas celui de ShopTavitrine.
     Gardée en mémoire pour être en place dès le chargement suivant (Safari lit l'icône au moment de « Ajouter »). */
  function iconeValide(u) { return typeof u === "string" && /^https:\/\/[a-z0-9.-]+\/[^\s"'<>]{1,400}$/i.test(u); }
  function iconeMemo() { try { var u = localStorage.getItem("stv.icone." + slug) || ""; return iconeValide(u) ? u : ""; } catch (e) { return ""; } }
  function poserIconeApple(u) {
    if (!iconeValide(u)) return;
    var l = document.querySelectorAll('link[rel="apple-touch-icon"]');
    if (!l.length) { var n = document.createElement("link"); n.rel = "apple-touch-icon"; (document.head || document.documentElement).appendChild(n); l = [n]; }
    for (var i = 0; i < l.length; i++) { l[i].href = u; l[i].removeAttribute("sizes"); }
  }
  function retenirIcone(u) {
    if (typeof u !== "string") return; // événement sans information d'icône : on garde la mémoire
    try { if (iconeValide(u)) localStorage.setItem("stv.icone." + slug, u); else localStorage.removeItem("stv.icone." + slug); } catch (e) {}
  }
  function retirerManifeste() {
    var l = document.querySelectorAll('link[rel="manifest"]');
    for (var i = 0; i < l.length; i++) l[i].parentNode.removeChild(l[i]);
  }
  function poserManifeste(href) {
    var l = document.querySelector('link[rel="manifest"]');
    if (!l) { l = document.createElement("link"); l.rel = "manifest"; (document.head || document.documentElement).appendChild(l); }
    l.href = href;
  }
  function manifesteBoutique(nom, icone) {
    if (ios) return;
    icone = iconeValide(icone) ? icone : iconeMemo();
    var base = location.origin + location.pathname.replace(/[^/]*$/, "");
    var depart = base + (estGestion ? "gestion.html" : "index.html") + "?boutique=" + encodeURIComponent(slug) + (params.get("mode") === "local" ? "&mode=local" : "");
    if (estGestion) nom = (nom + " — gestion").slice(0, 60);
    var m = {
      id: depart, name: nom, short_name: (estGestion ? "Gestion" : nom).slice(0, 12), lang: "fr", dir: "ltr",
      start_url: depart, scope: base, display: "standalone", orientation: "portrait",
      background_color: "#0b0908", theme_color: "#0b0908",
      icons: (icone ? [{ src: icone, sizes: "512x512" }, { src: icone, sizes: "192x192" }] : []).concat([
        { src: base + "logo/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: base + "logo/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: base + "logo/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
      ])
    };
    poserManifeste("data:application/manifest+json;charset=utf-8," + encodeURIComponent(JSON.stringify(m)));
  }

  if (ios) {
    retirerManifeste();
    if (slugValide && (estVitrine || estGestion)) {
      poserIconeApple(iconeMemo());
      document.addEventListener("corner69:boutique", function (e) {
        var u = e && e.detail && e.detail.icone; retenirIcone(u); if (iconeValide(u)) poserIconeApple(u);
      });
    }
    if (estVitrine && slugValide) {
      try { localStorage.setItem("stv.derniere-boutique", slug); } catch (e) {}
      var t = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (t) t.setAttribute("content", nomBoutique());
      document.addEventListener("corner69:boutique", function (e) {
        var n = e && e.detail && e.detail.nom; if (n && t) t.setAttribute("content", String(n).slice(0, 60));
      });
    }
  } else if (estGestion && slugValide) {
    manifesteBoutique(nomBoutique());
    document.addEventListener("corner69:boutique", function (e) {
      var u = e && e.detail && e.detail.icone; retenirIcone(u); if (iconeValide(u)) manifesteBoutique(nomBoutique(), u);
    });
  } else if (estVitrine && slugValide) {
    manifesteBoutique(nomBoutique());
    /* Le nom réel arrive avec la boutique : on met le manifeste à jour (sans effet sur une icône déjà installée). */
    document.addEventListener("corner69:boutique", function (e) {
      var n = e && e.detail && e.detail.nom, u = e && e.detail && e.detail.icone; retenirIcone(u);
      if (n || iconeValide(u)) manifesteBoutique(String(n || nomBoutique()).slice(0, 60), u);
    });
    try { localStorage.setItem("stv.derniere-boutique", slug); } catch (e) {}
    var titre = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (titre) titre.setAttribute("content", nomBoutique());
  } else if (!document.querySelector('link[rel="manifest"]')) {
    poserManifeste("manifest.webmanifest");
  }

  /* Service worker : pas pendant les tests automatisés (il masquerait les requêtes simulées). */
  if ("serviceWorker" in navigator && location.protocol === "https:" && !navigator.webdriver) {
    /* V210 : mise à jour automatique de l'application installée.
       - sw.js est toujours relu sur le réseau (updateViaCache « none ») ;
       - à chaque retour sur l'application (icône rouverte, onglet revenu au premier plan), on vérifie s'il existe une nouvelle version ;
       - quand la nouvelle version prend la main : rechargement immédiat si on vient de revenir sur l'application,
         sinon au prochain retour sur l'application (V218 : plus de bandeau). */
    var avaitControleur = !!navigator.serviceWorker.controller, reprise = 0, recharge = false, enreg = null;
    function verifierMaj() {
      if (!enreg) return;
      reprise = Date.now();
      try { enreg.update().catch(function () {}); } catch (e) {}
    }
    /* V217 : rechargement automatique UNIQUEMENT dans l'application installée, visible, juste après sa réouverture.
       Jamais dans un onglet du navigateur, jamais en arrière-plan : sur iPhone, « Sur l'écran d'accueil » met la page
       en arrière-plan pendant l'installation, et un rechargement à ce moment-là bloquait l'installation. */
    function appliInstallee() {
      try { return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; } catch (e) { return false; }
    }
    /* V218 : plus aucun bandeau. La nouvelle version s'installe toute seule, au premier moment sûr :
       - application installée rouverte (visible, moins de 15 s) : rechargement immédiat ;
       - application en cours d'utilisation : rechargement au prochain retour sur l'application
         (jamais pendant une saisie, jamais en arrière-plan) ;
       - onglet du navigateur : rien à faire, la page suivante est déjà la nouvelle version (pages relues sur le réseau). */
    var enAttente = false;
    /* V298 : jamais de rechargement pendant qu'un client prend / envoie une photo ou une vidéo (caméra ouverte, envoi en cours).
       Tout champ « fichier » touché compte ; l'envoi de la vérification prolonge ou libère ce délai. */
    function occupe() { try { return Date.now() < (window.STV_OCCUPE_JUSQUA || 0); } catch (e) { return false; } }
    document.addEventListener("click", function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('input[type="file"]')) { var j = Date.now() + 10 * 60 * 1000; if (!(window.STV_OCCUPE_JUSQUA > j)) window.STV_OCCUPE_JUSQUA = j; }
    }, true);
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!avaitControleur || recharge) { avaitControleur = true; return; }
      if (!appliInstallee()) return;
      if (document.visibilityState === "visible" && Date.now() - reprise < 15000 && !occupe()) { recharge = true; location.reload(); }
      else enAttente = true;
    });
    // Vérification au retour seulement dans l'application installée (dans un onglet, la page est déjà relue à chaque visite).
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible" || !appliInstallee()) return;
      if (enAttente && !recharge) { if (occupe()) return; recharge = true; location.reload(); return; }
      verifierMaj();
    });
    window.addEventListener("pageshow", function (e) { if (e.persisted) verifierMaj(); });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { scope: "./", updateViaCache: "none" }).then(function (r) {
        enreg = r; reprise = Date.now();
        // Une version déjà téléchargée qui attend : on la fait passer tout de suite.
        if (r.waiting) r.waiting.postMessage("activer");
      }).catch(function () {});
    });
  }

  /* Bouton « Installer l'application » : disponible quand le navigateur le propose (Android, Chrome, Edge).
     Sur iPhone, l'installation passe par Partager → Sur l'écran d'accueil (le navigateur ne propose pas de bouton). */
  var invite = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); invite = e;
    document.documentElement.setAttribute("data-installable", "1");
    document.dispatchEvent(new CustomEvent("stv:installable"));
  });
  window.addEventListener("appinstalled", function () {
    invite = null; document.documentElement.removeAttribute("data-installable");
    document.documentElement.setAttribute("data-installee", "1");
  });
  window.STVPwa = {
    peutInstaller: function () { return !!invite; },
    installer: function () {
      if (!invite) return Promise.resolve("indisponible");
      var i = invite; invite = null;
      i.prompt();
      return i.userChoice.then(function (r) { return r && r.outcome === "accepted" ? "installee" : "refusee"; }).catch(function () { return "refusee"; });
    },
    estInstallee: function () {
      try { return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; } catch (e) { return false; }
    },
    estIOS: function () { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  };
}());
