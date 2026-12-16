/* =========================================================
   SHOPTAVITRINE V50 — CLIENT API LIVREUR (mode central)
   Parle uniquement à l'Edge Function tenant-courier-api.
   - Aucun secret Supabase : seulement la clé publishable.
   - Le livreur n'a pas de compte Supabase : il s'identifie avec
     son code / mot de passe / lien, puis reçoit un jeton de session.
   - L'identité du livreur n'est JAMAIS envoyée par le navigateur :
     le serveur la déduit du jeton.
   - Chargement, erreurs réseau et nouvelles tentatives : request()
     retente 2 fois (réseau / 5xx), jamais sur un refus (401/403/4xx).
   ========================================================= */
(function () {
  "use strict";
  var T = window.CORNER69_TENANT;
  var cfg = window.CORNER69_TENANT_CONFIG || {};
  var base = String(window.URL_BASE || cfg.centralUrl || "").replace(/\/+$/, "");
  var cle = String(window.CLE_PUBLIQUE || cfg.centralPublishableKey || "");
  var central = !!(T && !T.localDemo && T.slug && base && cle);
  var CLE_SESSION = "corner69.livreur.session";
  /* V225 : la session (jeton serveur, jamais le code) reste sur le téléphone du livreur, même après avoir
     fermé l'onglet ou l'application : il n'a plus à retaper son code à chaque ouverture. Elle expire
     côté serveur (12 h) et le commerçant peut la couper à tout moment (désactiver / nouvel accès). */
  var CLE_LOCALE = CLE_SESSION + "." + String((T && T.slug) || "");
  function session() {
    try { return localStorage.getItem(CLE_LOCALE) || sessionStorage.getItem(CLE_SESSION) || ""; } catch (e) { return ""; }
  }
  function garder(v) {
    try { sessionStorage.removeItem(CLE_SESSION); } catch (e) {}
    try { v ? localStorage.setItem(CLE_LOCALE, v) : localStorage.removeItem(CLE_LOCALE); } catch (e) {}
  }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function request(action, extra, opts) {
    opts = opts || {};
    var corps = { slug: T.slug, scope: opts.scope || "courier", action: action };
    Object.keys(extra || {}).forEach(function (k) { corps[k] = extra[k]; });
    var essais = 0;
    function tenter() {
      var stop = window.AbortController ? new AbortController() : null;
      var minuteur = stop ? setTimeout(function () { stop.abort(); }, 20000) : null;
      var h = { "Content-Type": "application/json", apikey: cle };
      var s = session();
      if (s && action !== "login") h.Authorization = "Bearer " + s;
      return fetch(base + "/functions/v1/tenant-courier-api", {
        method: "POST", headers: h, body: JSON.stringify(corps), signal: stop ? stop.signal : undefined
      }).then(function (r) {
        if (minuteur) clearTimeout(minuteur);
        return r.text().then(function (t) {
          var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {}
          if (r.status >= 500 && essais < 2) { essais++; return pause(700 * essais).then(tenter); }
          if (r.status === 401 && action !== "login") garder("");
          if (!r.ok || !d || d.ok === false) {
            var err = new Error((d && d.error) || ("Erreur " + r.status));
            err.statut = r.status;
            throw err;
          }
          return d;
        });
      }, function () {
        if (minuteur) clearTimeout(minuteur);
        if (essais < 2) { essais++; return pause(700 * essais).then(tenter); }
        var e = new Error("Connexion impossible. Vérifiez votre réseau puis réessayez.");
        e.reseau = true;
        throw e;
      });
    }
    return tenter();
  }

  window.Corner69CourierAPI = {
    central: central,
    session: session,
    /* Remplace le « code » par un jeton de session serveur. */
    login: function (secret) {
      return request("login", { secret: secret }).then(function (d) { garder(d.session); return d; });
    },
    stopGeo: function () { return session() ? request("geo-stop", {}) : Promise.resolve({ ok: true }); },
    quitter: function () {
      var pending = session() ? request("geo-stop", {}) : Promise.resolve();
      garder("");
      return pending.catch(function () {});
    },
    tournee: function () { return request("tour"); },
    marquer: function (ref, etape) { return request("mark", { ref: ref, etape: etape }); },
    note: function (ref, texte) { return request("note", { ref: ref, texte: texte }); },
    geo: function (ref, lat, lng, hash) { return request("geo", { ref: ref, lat: lat, lng: lng, adresse_hash: hash }); },
    /* Position GPS du livreur : endpoint séparé du cache de géocodage. */
    geoLive: function (ref, lat, lng, precision) { return request("geo-live", { ref: ref, lat: lat, lng: lng, precision_m: precision }); },
    /* Suivi client : notes du livreur, lues avec le jeton de suivi. */
    notesSuivi: function (ref, token) { return request("tracking-notes", { ref: ref, token: token }, { scope: "public" }); },
    positionSuivi: function (ref, token) { return request("tracking-gps", { ref: ref, token: token }, { scope: "public" }); }
  };
})();
