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
  function retirerManifeste() {
    var l = document.querySelectorAll('link[rel="manifest"]');
    for (var i = 0; i < l.length; i++) l[i].parentNode.removeChild(l[i]);
  }
  function poserManifeste(href) {
    var l = document.querySelector('link[rel="manifest"]');
    if (!l) { l = document.createElement("link"); l.rel = "manifest"; (document.head || document.documentElement).appendChild(l); }
    l.href = href;
  }
  function manifesteBoutique(nom) {
    if (ios) return;
    var base = location.origin + location.pathname.replace(/[^/]*$/, "");
    var depart = base + (estGestion ? "gestion.html" : "index.html") + "?boutique=" + encodeURIComponent(slug) + (params.get("mode") === "local" ? "&mode=local" : "");
    if (estGestion) nom = (nom + " — gestion").slice(0, 60);
    var m = {
      id: depart, name: nom, short_name: (estGestion ? "Gestion" : nom).slice(0, 12), lang: "fr", dir: "ltr",
      start_url: depart, scope: base, display: "standalone", orientation: "portrait",
      background_color: "#0b0908", theme_color: "#0b0908",
      icons: [
        { src: base + "logo/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: base + "logo/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: base + "logo/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
      ]
    };
    poserManifeste("data:application/manifest+json;charset=utf-8," + encodeURIComponent(JSON.stringify(m)));
  }

  if (ios) {
    retirerManifeste();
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
  } else if (estVitrine && slugValide) {
    manifesteBoutique(nomBoutique());
    /* Le nom réel arrive avec la boutique : on met le manifeste à jour (sans effet sur une icône déjà installée). */
    document.addEventListener("corner69:boutique", function (e) {
      var n = e && e.detail && e.detail.nom; if (n) manifesteBoutique(String(n).slice(0, 60));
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
         sinon un petit bandeau « Nouvelle version · Actualiser » (pour ne jamais effacer une saisie en cours). */
    var avaitControleur = !!navigator.serviceWorker.controller, reprise = 0, recharge = false, enreg = null;
    function verifierMaj() {
      if (!enreg) return;
      reprise = Date.now();
      try { enreg.update().catch(function () {}); } catch (e) {}
    }
    function bandeauMaj() {
      if (document.getElementById("stvMaj")) return;
      var d = document.createElement("div");
      d.id = "stvMaj"; d.setAttribute("role", "status");
      d.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9998;" +
        "display:flex;align-items:center;gap:12px;padding:10px 12px 10px 16px;border-radius:999px;background:#111522;color:#f4f6fb;" +
        "border:1px solid #2a3243;box-shadow:0 14px 34px rgba(0,0,0,.45);font:600 14px/1.2 system-ui,-apple-system,sans-serif;max-width:calc(100vw - 24px)";
      d.innerHTML = '<span>Nouvelle version disponible</span><button type="button" style="border:0;border-radius:999px;padding:8px 14px;background:#b8ff45;color:#10150a;font:800 14px system-ui,sans-serif;cursor:pointer">Actualiser</button>';
      d.querySelector("button").addEventListener("click", function () { location.reload(); });
      document.body.appendChild(d);
    }
    /* V217 : rechargement automatique UNIQUEMENT dans l'application installée, visible, juste après sa réouverture.
       Jamais dans un onglet du navigateur, jamais en arrière-plan : sur iPhone, « Sur l'écran d'accueil » met la page
       en arrière-plan pendant l'installation, et un rechargement à ce moment-là bloquait l'installation. */
    function appliInstallee() {
      try { return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; } catch (e) { return false; }
    }
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!avaitControleur || recharge) { avaitControleur = true; return; }
      if (appliInstallee() && document.visibilityState === "visible" && Date.now() - reprise < 15000) { recharge = true; location.reload(); }
      else bandeauMaj();
    });
    // Vérification au retour seulement dans l'application installée (dans un onglet, la page est déjà relue à chaque visite).
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && appliInstallee()) verifierMaj(); });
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
