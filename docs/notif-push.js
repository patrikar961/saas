/* SHOPTAVITRINE V186 — notifications sur ce téléphone, même application fermée.
   window.STVPush :
     etat()                         → "indisponible" | "ios-installer" | "refuse" | "actif" | "inactif"
     activerClient(slug, ref, jeton) → suivre SA commande (le serveur vérifie la référence et le jeton de suivi)
     activerCommercant(slug, jeton)  → recevoir les nouvelles commandes (session du commerçant)
     activerAdmin(jeton), testerAdmin(jeton) → V281 : administrateur prévenu des inscriptions
     desactiver()
   Rien n'est envoyé tant que la personne n'a pas appuyé sur le bouton et accepté la demande du téléphone. */
(function () {
  "use strict";
  var cfg = window.CORNER69_TENANT_CONFIG || {};
  var base = String(cfg.centralUrl || "").replace(/\/$/, "");
  var cle = cfg.centralPublishableKey || "";
  var enLigne = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) && !!cle && !/VOTRE|YOUR_|CHANGE_ME|PLACEHOLDER/i.test(cle);

  function supporte() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext;
  }
  function estIOS() { return window.STVPwa && window.STVPwa.estIOS ? window.STVPwa.estIOS() : /iphone|ipad|ipod/i.test(navigator.userAgent); }
  function estInstallee() { return window.STVPwa && window.STVPwa.estInstallee ? window.STVPwa.estInstallee() : false; }

  function appel(corps, jetonSession) {
    var h = { "Content-Type": "application/json", apikey: cle, Authorization: "Bearer " + (jetonSession || cle) };
    return fetch(base + "/functions/v1/push-api", { method: "POST", headers: h, body: JSON.stringify(corps) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.ok) throw new Error(d.error || "Service momentanément indisponible.");
        return d;
      }); });
  }
  function versOctets(b64) {
    var t = b64.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "=";
    var s = atob(t), o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o;
  }
  function inscription() {
    return navigator.serviceWorker.getRegistration().then(function (r) {
      return r || navigator.serviceWorker.register("sw.js", { scope: "./" });
    }).then(function () { return navigator.serviceWorker.ready; });
  }
  /* Demande l'autorisation puis crée (ou reprend) l'abonnement du téléphone. */
  function abonnement() {
    if (!enLigne) return Promise.reject(new Error("Les notifications fonctionnent sur la boutique en ligne."));
    if (!supporte()) return Promise.reject(new Error(estIOS() && !estInstallee()
      ? "Sur iPhone, ajoutez d'abord la boutique à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-la depuis l'icône."
      : "Ce navigateur ne permet pas les notifications."));
    return Notification.requestPermission().then(function (p) {
      if (p !== "granted") throw new Error("Notifications refusées. Vous pouvez les autoriser dans les réglages du téléphone.");
      return Promise.all([inscription(), appel({ action: "cle" })]);
    }).then(function (t) {
      var reg = t[0], clePublique = t[1].cle;
      return reg.pushManager.getSubscription().then(function (ancien) {
        // Abonnement créé avec une autre clé serveur : on le remplace.
        if (ancien && ancien.options && ancien.options.applicationServerKey) {
          var a = new Uint8Array(ancien.options.applicationServerKey), b = versOctets(clePublique);
          var pareil = a.length === b.length && a.every(function (x, i) { return x === b[i]; });
          if (pareil) return ancien;
          return ancien.unsubscribe().then(function () { return null; });
        }
        return ancien;
      }).then(function (sub) {
        return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(clePublique) });
      });
    });
  }

  window.STVPush = {
    enLigne: enLigne,
    etat: function () {
      if (!enLigne) return Promise.resolve("indisponible");
      if (!supporte()) return Promise.resolve(estIOS() && !estInstallee() ? "ios-installer" : "indisponible");
      if (Notification.permission === "denied") return Promise.resolve("refuse");
      return navigator.serviceWorker.getRegistration().then(function (r) {
        return r ? r.pushManager.getSubscription() : null;
      }).then(function (s) { return s && Notification.permission === "granted" ? "actif" : "inactif"; })
        .catch(function () { return "inactif"; });
    },
    activerClient: function (slug, ref, jeton) {
      return abonnement().then(function (sub) {
        return appel({ action: "abonner-client", slug: slug, ref: ref, token: jeton, abonnement: sub.toJSON() });
      });
    },
    activerCommercant: function (slug, jetonSession) {
      if (!jetonSession) return Promise.reject(new Error("Reconnectez-vous puis réessayez."));
      return abonnement().then(function (sub) {
        return appel({ action: "abonner-commercant", slug: slug, abonnement: sub.toJSON() }, jetonSession);
      });
    },
    /* V281 : téléphone de l'administrateur ShopTavitrine (prévenu à chaque inscription). */
    activerAdmin: function (jetonSession) {
      if (!jetonSession) return Promise.reject(new Error("Reconnectez-vous puis réessayez."));
      return abonnement().then(function (sub) { return appel({ action: "abonner-admin", abonnement: sub.toJSON() }, jetonSession); });
    },
    testerAdmin: function (jetonSession) { return appel({ action: "tester-admin" }, jetonSession); },
    desactiver: function () {
      if (!supporte()) return Promise.resolve();
      return navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager.getSubscription(); })
        .then(function (s) {
          if (!s) return;
          var ep = s.endpoint;
          return s.unsubscribe().then(function () { return appel({ action: "desabonner", endpoint: ep }).catch(function () {}); });
        });
    }
  };
}());
