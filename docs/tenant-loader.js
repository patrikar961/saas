/* SHOPTAVITRINE V47 — résolution de boutique avec repli local-first.
   - ?mode=local force une boutique fictive, même si Supabase est configuré.
   - Sans configuration centrale valide, la démo fonctionne en local.
   - Avec configuration centrale valide + ?boutique=slug, résolution distante.
   Les données locales sont isolées par slug dans le même navigateur.
*/
(function () {
  "use strict";
  var cfg = window.CORNER69_TENANT_CONFIG || {};
  var params = new URLSearchParams(location.search);
  var requestedSlug = (params.get("boutique") || "").trim();
  var forceLocal = params.get("mode") === "local" || params.get("local") === "1";
  var host = String(location.hostname || "").toLowerCase();
  var base = String(cfg.platformBaseDomain || "").toLowerCase();
  var isLocalHost = /^(localhost|127\.0\.0\.1)$/.test(host);
  var isRootHost = !!base && (host === base || host === "www." + base);
  var centralConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.centralUrl || "") &&
    !!cfg.centralPublishableKey &&
    !/VOTRE|YOUR_|CHANGE_ME|PLACEHOLDER/i.test(String(cfg.centralPublishableKey));
  var pagePath = location.pathname.toLowerCase();
  var common = ["catalog.js?v=226", "config.js?v=226", "supabase.js?v=226", "theme.js?v=237",
    "template-design.js?v=226", "store-config.js?v=226", "parcours-metier.js?v=226", "icones-canaux.js?v=270", "palettes-modeles.js?v=301"];
  var pages = {
    /* Audit synchro démo : la démo utilise la VRAIE console du produit, branchée sur un serveur simulé local. */
    "gestion.html": ["storefront-templates.js?v=311", "prechargeur.js?v=236", "contacts.js?v=271", "legal.js?v=226", "demo-serveur.js?v=295", "tenant-central-gestion.js?v=309", "demo-mode.js?v=226"],
    "livreur.html": ["nav.js?v=226", "courier-api.js?v=226", "livreur-map.js?v=278", "livreur.js?v=278", "demo-mode.js?v=226"],
    "reglages.html": ["storefront-templates.js?v=311", "reglages.js?v=237", "demo-mode.js?v=226"],
    "index.html": ["storefront-templates.js?v=311", "notif-push.js?v=281", "contacts.js?v=271", "paiement.js?v=226", "courier-api.js?v=226", "rendez-vous.js?v=226", "legal.js?v=226", "logo-theme.js?v=307", "protection-images.js?v=253", "son-boutique.js?v=289", "app.js?v=311", "demo-mode.js?v=226"]
  };
  var page = Object.keys(pages).find(function (name) {
    return pagePath.endsWith("/" + name) || pagePath === name;
  }) || "index.html";

  function slugify(value) {
    var s = String(value || "prospect-demo").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
    return s || "prospect-demo";
  }

  /* Isole toutes les clés utilisées par les anciens modules sans devoir
     réécrire leurs appels localStorage historiques. Le navigateur conserve
     physiquement les données sous un préfixe propre à chaque boutique. */
  function namespaceLocalStorage(slug) {
    if (window.__C69_STORAGE_NAMESPACE__) return;
    var prefix = "corner69.local." + slug + ".";
    var proto = Storage.prototype;
    var original = {
      getItem: proto.getItem,
      setItem: proto.setItem,
      removeItem: proto.removeItem,
      clear: proto.clear,
      key: proto.key,
      length: Object.getOwnPropertyDescriptor(proto, "length")
    };
    function isLocal(storage) { return storage === window.localStorage; }
    proto.getItem = function (key) {
      return original.getItem.call(this, isLocal(this) ? prefix + String(key) : key);
    };
    proto.setItem = function (key, value) {
      return original.setItem.call(this, isLocal(this) ? prefix + String(key) : key, value);
    };
    proto.removeItem = function (key) {
      return original.removeItem.call(this, isLocal(this) ? prefix + String(key) : key);
    };
    proto.clear = function () {
      if (!isLocal(this)) return original.clear.call(this);
      for (var i = original.length.get.call(this) - 1; i >= 0; i--) {
        var key = original.key.call(this, i);
        if (key && key.indexOf(prefix) === 0) original.removeItem.call(this, key);
      }
    };
    proto.key = function (index) {
      if (!isLocal(this)) return original.key.call(this, index);
      var found = [];
      for (var i = 0, n = original.length.get.call(this); i < n; i++) {
        var key = original.key.call(this, i);
        if (key && key.indexOf(prefix) === 0) found.push(key.slice(prefix.length));
      }
      return found[index] === undefined ? null : found[index];
    };
    if (original.length && original.length.configurable) {
      Object.defineProperty(proto, "length", {
        configurable: true,
        enumerable: original.length.enumerable,
        get: function () {
          if (!isLocal(this)) return original.length.get.call(this);
          var count = 0;
          for (var i = 0, n = original.length.get.call(this); i < n; i++) {
            var key = original.key.call(this, i);
            if (key && key.indexOf(prefix) === 0) count++;
          }
          return count;
        }
      });
    }
    window.__C69_STORAGE_NAMESPACE__ = slug;
  }

  /* V183 : les fichiers se téléchargent tous en même temps (plus vite sur téléphone)
     mais s'exécutent toujours dans l'ordre de la liste (async = false). */
  function charger(urls) {
    /* V236 : theme.js est déjà chargé dans <head> de la vitrine (thème posé avant le premier affichage). */
    urls = urls.filter(function (u) { return !(/^theme\.js(\?|$)/.test(u) && window.Corner69Theme); });
    return new Promise(function (resolve, reject) {
      if (!urls.length) { resolve(); return; }
      var restants = urls.length, echec = false;
      urls.forEach(function (src) {
        var script = document.createElement("script");
        script.src = src;
        script.async = false;
        script.onload = function () { if (!echec && --restants === 0) resolve(); };
        script.onerror = function () { if (!echec) { echec = true; reject(new Error("Impossible de charger " + src)); } };
        document.body.appendChild(script);
      });
    });
  }

  function liberer() { if (window.STVAmorce) window.STVAmorce.liberer(); }

  function afficherErreur(message, titre) {
    liberer();
    document.body.innerHTML = '<main style="max-width:620px;margin:12vh auto;padding:24px;font:16px system-ui;color:#f5f5f5;background:#171717;border-radius:16px"><h1>' +
      String(titre || "Boutique indisponible").replace(/[&<>"]/g, "") +
      '</h1><p>' + String(message).replace(/[&<>"]/g, "") + '</p></main>';
  }

  function demarrerLocal() {
    liberer();
    var slug = slugify(requestedSlug || params.get("nom") || "prospect-demo");
    namespaceLocalStorage(slug);
    /* Les liens historiques entre espaces ne connaissent pas le mode local.
       On leur transmet le même slug pour conserver le contexte de la boutique. */
    document.addEventListener("click", function (event) {
      var target = event.target;
      var anchor = target && target.closest ? target.closest("a[href]") : null;
      if (!anchor) return;
      var raw = anchor.getAttribute("href") || "";
      if (!/^(index|gestion|livreur|reglages)\.html(?:[?#]|$)/i.test(raw)) return;
      var next = new URL(raw, location.href);
      next.searchParams.set("mode", "local");
      next.searchParams.set("boutique", slug);
      anchor.href = next.pathname + next.search + next.hash;
    }, true);
    window.CORNER69_TENANT = {
      localDemo: true,
      slug: slug,
      nom: params.get("nom") || ("Boutique démo — " + slug),
      secteur: params.get("secteur") || "cafe",
      template_id: ""
    };
    document.documentElement.setAttribute("data-corner69-store", slug);
    document.documentElement.setAttribute("data-corner69-mode", "local");
    /* Comme pour une vraie boutique : les Réglages sont l'onglet Réglages de la console. */
    if (page === "reglages.html") { location.replace("gestion.html" + location.search + "#reglages"); return; }
    charger(common.concat(pages[page])).catch(function (error) {
      afficherErreur(error.message, "Démo locale indisponible");
    });
  }

  if (forceLocal || !centralConfigured) {
    demarrerLocal();
    return;
  }

  /* V181 : adresse de la plateforme sans boutique précisée (lien du site, bouton « Espace commerçant »).
     Ce n'est pas l'adresse d'une boutique : la vitrine renvoie vers la présentation, la gestion vers
     la connexion commerçant qui retrouve la boutique depuis le compte. */
  var isPreviewHost = /^shoptavitrine-ux-preview(?:-|\.).*\.vercel\.app$/.test(host) || host === "shoptavitrine-ux-preview.vercel.app";
  var isPlatformHost = isRootHost || isPreviewHost || /\.github\.io$/.test(host);
  if (!requestedSlug && isPlatformHost) {
    if ("index.html" === page) {
      /* V185 : application installée ouverte sans adresse de boutique → la dernière boutique visitée. */
      var derniere = "";
      try {
        var installee = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
        if (installee) derniere = String(localStorage.getItem("stv.derniere-boutique") || "");
      } catch (e) {}
      if (/^[a-z0-9][a-z0-9-]{1,48}$/.test(derniere)) { location.replace("index.html?boutique=" + encodeURIComponent(derniere)); return; }
      location.replace("lancer.html"); return;
    }
    if (page === "gestion.html" || page === "reglages.html") {
      if (page === "reglages.html") { location.replace("gestion.html" + location.hash); return; }
      charger(["connexion-commercant.js?v=226"]).catch(function (error) { afficherErreur(error.message); });
      return;
    }
    if (page === "livreur.html") {
      afficherErreur("Ouvrez le lien de connexion envoyé par votre commerçant : il contient l’adresse de votre boutique.", "Espace livreur");
      return;
    }
  }

  var shouldResolve = !!requestedSlug || (!isLocalHost && !isRootHost);
  if (!shouldResolve) {
    liberer();
    window.CORNER69_TENANT = null;
    charger(common.concat(pages[page])).catch(function (error) {
      afficherErreur(error.message);
    });
    return;
  }

  var fn = cfg.resolveFunction || "boutique-resolve";
  var query = requestedSlug ? "slug=" + encodeURIComponent(requestedSlug) :
    "host=" + encodeURIComponent(host);
  fetch(String(cfg.centralUrl).replace(/\/$/, "") + "/functions/v1/" + fn + "?" + query, {
    headers: {
      apikey: cfg.centralPublishableKey,
      Authorization: "Bearer " + cfg.centralPublishableKey
    }
  }).then(function (response) {
    return response.json().then(function (data) {
      if (!response.ok) {
        var error = new Error(data.error || "Boutique introuvable.");
        error.code = data.code;
        throw error;
      }
      return data;
    });
  }).then(function (data) {
    if (!data.boutique || data.runtime_ready !== true) {
      throw new Error("Cette boutique n'est pas encore ouverte.");
    }
    window.CORNER69_TENANT = data.boutique;
    /* V287 : aperçu d'un autre modèle sur une boutique d'exemple (sélecteur « Exemples » de la page d'accueil),
       ex. index.html?boutique=exemple-mode&modele=c69-61. Seulement pour les boutiques d'exemple : une vraie
       boutique s'affiche toujours avec le modèle choisi par son commerçant. Rien n'est enregistré. */
    var modeleApercu = params.get("modele") || "";
    if (data.boutique.exemple === true && /^c69-(0[1-9]|[1-9][0-9]|1[0-6][0-9]|170)$/.test(modeleApercu)) {
      data.boutique.template_id = modeleApercu;
      window.STV_APERCU_MODELE = modeleApercu;
    }
    /* V236 : thème publié par le commerçant, appliqué dès la réponse du résolveur (avant les scripts et les réglages).
       Identique à celui déjà affiché (mémoire de la visite précédente) : on ne touche à rien. */
    if (page === "index.html" && window.Corner69Theme && typeof data.boutique.theme === "string" &&
        window.Corner69Theme.palettes[data.boutique.theme] && document.documentElement.getAttribute("data-theme") !== data.boutique.theme) {
      try { window.Corner69Theme.appliquer(data.boutique.theme); } catch (e) {}
    }
    /* Réponse du résolveur reçue : le thème publié (s'il existe) est déjà posé ci-dessus, le préchargeur du
       commerçant va s'afficher avec ses couleurs. L'affichage, retenu jusque-là sur une toute première visite,
       peut commencer. Un résolveur ancien (sans thème publié) retombe sur l'ancien comportement jusqu'à son redéploiement. */
    liberer();
    /* Préchargeur personnalisé du commerçant (logo, style, tailles) dès que la boutique est connue. */
    if (window.STVPrechargeur) { try { window.STVPrechargeur.depuisBoutique(data.boutique); } catch (e) {} }
    /* V220 : icône de l'application installée = logo de la boutique (image du préchargeur). */
    try {
      var pl = data.boutique.prechargeur, ic = pl && pl.image && typeof pl.image.url === "string" ? pl.image.url : "";
      data.boutique.icone = /^https:\/\//i.test(ic) ? ic : "";
      document.dispatchEvent(new CustomEvent("corner69:boutique", { detail: { nom: data.boutique.nom, icone: data.boutique.icone } }));
    } catch (e) {}
    window.URL_BASE = String(cfg.centralUrl).replace(/\/$/, "");
    window.CLE_PUBLIQUE = cfg.centralPublishableKey;
    document.documentElement.setAttribute("data-corner69-store", data.boutique.slug);
    document.title = page === "gestion.html" ? data.boutique.nom + " — Espace commerçant" : data.boutique.nom;

    /* V118 — checkout central tenant-aware.
       Le garde-fou V58 est levé : la vitrine ne parle plus aux RPC/tables historiques
       mais uniquement à tenant-storefront-api (catalogue, prix, frais et stock relus et
       recalculés côté serveur, commande idempotente, suivi par jeton haché). Le module
       tenant-central-storefront.js remplace Corner69API AVANT app.js. */
    if (page === "index.html") {
      return charger(common.concat(["tenant-central-storefront.js?v=267"], pages["index.html"])).then(function () {
        /* Le résolveur connaît le tenant avant de charger prechargeur.js :
           l'appel initial était donc perdu (STVPrechargeur n'existait pas encore).
           Rejouer l'application après chargement du module pour éviter le flash
           de fond par défaut lors de la première visite, sans cache local. */
        if (window.STVPrechargeur) {
          try { window.STVPrechargeur.depuisBoutique(data.boutique); } catch (e) {}
        }
      });
    }

    /* V113 : les réglages historiques (mot de passe + RPC globales) n'existent pas sur le
       moteur central. La page Réglages d'une boutique centrale est l'onglet Réglages de la
       gestion, qui utilise la session propriétaire et enregistre par boutique. */
    if (page === "reglages.html") {
      location.replace("gestion.html" + location.search + "#reglages");
      return;
    }

    var centralPageScripts = page === "gestion.html"
      ? ["storefront-templates.js?v=311", "prechargeur.js?v=236", "contacts.js?v=271", "notif-push.js?v=281", "tenant-central-gestion.js?v=309"]
      : pages[page];
    return charger(common.concat(centralPageScripts));
  }).catch(function (error) {
    afficherErreur(error.code === "TENANT_RUNTIME_NOT_READY" ? "Cette boutique ouvre bientôt. Revenez dans quelques instants." : (error.message || "Impossible de charger cette boutique."),
      error.code === "TENANT_RUNTIME_NOT_READY" ? "Boutique en préparation" : "Boutique indisponible");
  });
}());
