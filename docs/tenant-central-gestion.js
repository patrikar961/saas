/* SHOPTAVITRINE V47 — console commerçant centrale.
   Utilisée uniquement pour une boutique résolue sur le runtime central.
   Authentification Supabase Auth (mot de passe), puis Edge Function métier.
   Aucun accès direct aux tables tenant_* depuis le navigateur.
*/
(function () {
  "use strict";

  var cfg = window.CORNER69_TENANT_CONFIG || {};
  var tenant = window.CORNER69_TENANT || {};
  var root = document.getElementById("gCorpsGestion");
  var SESSION_KEY = "corner69.central.owner.session";
  var state = {
    token: "",
    user: null,
    tab: location.hash === "#reglages" ? "settings" : "home",
    homeFilter: "todo",
    accOpen: {},
    products: [],
    editingProductId: "",
    pendingProductMedia: {},
    categories: [],
    orders: [],
    selectedOrderId: "",
    pcsCodes: {},
    telegram: undefined,
    tgCode: null,
    settings: {},
    businessResource: "reviews",
    couriers: [],
    tour: {},
    tourOrders: [],
    secretReveal: null,
    businessItems: [],
    busy: false
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  var minuterieToast = null;
  function message(text, type) {
    var node = document.getElementById("c46-message");
    if (node) { node.textContent = text || ""; node.setAttribute("data-type", type || "info"); }
    /* V153 : bulle flottante, visible même quand on est en bas de la page. */
    if (!text || text === "Données à jour." || text === "Chargement…") return;
    var t = document.getElementById("c46-toast");
    if (!t) { t = document.createElement("div"); t.id = "c46-toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
    t.textContent = (type === "error" ? "⚠️ " : type === "success" ? "✅ " : "") + text;
    t.setAttribute("data-type", type || "info");
    t.classList.add("on");
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(function () { t.classList.remove("on"); }, type === "error" ? 6000 : 3200);
  }
  function readSession() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (saved && saved.access_token && saved.user) {
        state.token = saved.access_token;
        state.user = saved.user;
      }
    } catch (_) {}
  }
  function saveSession(data) {
    state.token = data.access_token;
    state.user = data.user;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      access_token: data.access_token,
      user: data.user
    }));
  }
  function clearSession() {
    state.token = "";
    state.user = null;
    sessionStorage.removeItem(SESSION_KEY);
  }
  function apiBase() {
    return String(cfg.centralUrl || "").replace(/\/+$/, "");
  }
  function headers(extra) {
    var h = Object.assign({
      "apikey": cfg.centralPublishableKey || "",
      "Content-Type": "application/json"
    }, extra || {});
    if (state.token) h.Authorization = "Bearer " + state.token;
    return h;
  }
  /* Messages d'authentification toujours affichés en français. */
  function authMessageFr(data, status) {
    var code = String((data && (data.error_code || data.code)) || "").toLowerCase();
    var raw = String((data && (data.msg || data.message || data.error_description)) || "").toLowerCase();
    if (code === "invalid_credentials" || raw.indexOf("invalid login") >= 0) return "E-mail ou mot de passe incorrect. Si vous n’avez pas encore créé votre mot de passe, utilisez « Mot de passe oublié ».";
    if (code === "email_not_confirmed" || raw.indexOf("not confirmed") >= 0) return "Votre adresse e-mail n’est pas encore confirmée. Ouvrez le message de confirmation reçu par e-mail.";
    if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || status === 429 || raw.indexOf("rate limit") >= 0 || raw.indexOf("seconds") >= 0) return "Trop de tentatives. Patientez une minute avant de réessayer.";
    if (code === "weak_password" || raw.indexOf("password should") >= 0) return "Mot de passe trop faible : 8 caractères minimum, avec lettres et chiffres.";
    if (code === "same_password" || raw.indexOf("different from the old") >= 0) return "Choisissez un mot de passe différent de l’ancien.";
    if (code === "user_not_found") return "Aucun compte ne correspond à cette adresse.";
    if (code === "session_expired" || code === "bad_jwt" || raw.indexOf("jwt") >= 0 || raw.indexOf("expired") >= 0) return "Ce lien a expiré. Demandez un nouveau lien depuis « Mot de passe oublié ».";
    return "Opération refusée. Vérifiez vos informations et réessayez.";
  }
  function sendRecovery(email) {
    var back = location.origin + location.pathname + (tenant && tenant.slug ? "?boutique=" + encodeURIComponent(tenant.slug) : "");
    return fetch(apiBase() + "/auth/v1/recover?redirect_to=" + encodeURIComponent(back), {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email: email })
    }).then(function (response) {
      if (response.ok) return true;
      return response.json().catch(function () { return {}; }).then(function (data) { throw new Error(authMessageFr(data, response.status)); });
    });
  }
  function updatePassword(token, password) {
    return fetch(apiBase() + "/auth/v1/user", {
      method: "PUT",
      headers: { "apikey": cfg.centralPublishableKey || "", "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: JSON.stringify({ password: password })
    }).then(function (response) {
      if (response.ok) return true;
      return response.json().catch(function () { return {}; }).then(function (data) { throw new Error(authMessageFr(data, response.status)); });
    });
  }
  function authRequest(email, password) {
    return fetch(apiBase() + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email: email, password: password })
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(authMessageFr(data, response.status));
        if (!data.access_token || !data.user) throw new Error("Réponse d'authentification incomplète.");
        saveSession(data);
        return data;
      });
    });
  }
  function acceptPendingInvitations() {
    return fetch(apiBase() + "/functions/v1/tenant-owner-accept", {
      method: "POST",
      headers: headers()
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.error || "Activation du compte impossible.");
        return data;
      });
    });
  }
  function call(resource, action, extra) {
    var payload = Object.assign({
      slug: tenant.slug,
      resource: resource,
      action: action
    }, extra || {});
    return fetch(apiBase() + "/functions/v1/tenant-business-api", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(payload)
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          if (response.status === 401) {
            clearSession();
            renderLogin("Votre session a expiré. Reconnectez-vous.");
          }
          throw new Error(data.error || "Opération impossible (" + response.status + ").");
        }
        return data;
      });
    });
  }
  /* Livreurs, affectations et tournées : Edge Function dédiée, droits « owner »
     vérifiés côté serveur. Rien n'est écrit dans le navigateur. */
  function courierCall(action, extra) {
    var payload = Object.assign({ slug: tenant.slug, scope: "owner", action: action }, extra || {});
    function essai(n) {
      return fetch(apiBase() + "/functions/v1/tenant-courier-api", {
        method: "POST", headers: headers(), body: JSON.stringify(payload)
      }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (response.status >= 500 && n < 2) return new Promise(function (r) { setTimeout(r, 700 * (n + 1)); }).then(function () { return essai(n + 1); });
          if (!response.ok || data.ok === false) {
            if (response.status === 401) { clearSession(); renderLogin("Votre session a expiré. Reconnectez-vous."); }
            throw new Error(data.error || "Opération impossible (" + response.status + ").");
          }
          return data;
        });
      }, function () {
        if (n < 2) return new Promise(function (r) { setTimeout(r, 700 * (n + 1)); }).then(function () { return essai(n + 1); });
        throw new Error("Connexion impossible. Vérifiez votre réseau puis réessayez.");
      });
    }
    return essai(0);
  }
  function loadCouriers() {
    return Promise.all([courierCall("couriers-list"), courierCall("tour-list"), call("orders", "list")]).then(function (r) {
      state.couriers = r[0].livreurs || [];
      state.tour = {};
      (r[1].affectations || []).forEach(function (a) { state.tour[a.ref] = { courier_id: a.courier_id, position: a.position }; });
      state.orders = r[2].items || [];
      state.tourOrders = state.orders.filter(function (o) {
        return ((o.client && o.client.mode) || "livraison") === "livraison" &&
          ["annulee", "archivee", "livree"].indexOf(o.statut) === -1;
      });
    });
  }
  var MODES_ACCES = { code: "Lien direct + code (conseillé)", password: "Lien direct + mot de passe", link: "Lien à usage unique (24 h)" };
  /* V225 : chaque accès part avec un lien de connexion directe : le livreur touche le lien et arrive
     sur sa tournée, sans rien taper. Code / mot de passe : lien réutilisable (#cle=) ; lien unique : #acces=. */
  function accessLink(secret, mode) {
    var u = new URL("livreur.html", location.href);
    u.search = "?boutique=" + encodeURIComponent(tenant.slug);
    u.hash = (mode === "link" ? "acces=" : "cle=") + secret;
    return u.href;
  }
  /* V154 : deux livreurs du même nom sont distingués (« Leo », « Leo (2) »). */
  function nomLivreur(c) {
    var memes = state.couriers.filter(function (x) { return String(x.nom).trim().toLowerCase() === String(c.nom).trim().toLowerCase(); });
    if (memes.length < 2) return c.nom;
    return c.nom + " (" + (memes.indexOf(c) + 1) + ")";
  }
  function couriersView() {
    var rev = state.secretReveal;
    var lienLivreur = rev ? accessLink(rev.secret, rev.mode) : "";
    var valeurAcces = rev ? (rev.mode === "link" ? lienLivreur : rev.secret) : "";
    var nomBoutique = tenant.nom || (state.settings && state.settings.nom) || "la boutique";
    var msgAcces = !rev ? "" : rev.mode === "link"
      ? "Bonjour " + rev.nom + ", voici ton lien livreur pour " + nomBoutique + " (valable 24 h, une seule fois) : " + lienLivreur
      : "Bonjour " + rev.nom + " 👋 Voici ton accès livreur pour " + nomBoutique + ".\nTouche ce lien, tu arrives directement sur ta tournée (garde ce message) :\n" + lienLivreur +
        "\n" + (rev.mode === "password" ? "Mot de passe" : "Code") + " de secours : " + valeurAcces;
    var texteTg = !rev ? "" : rev.mode === "link" ? "Bonjour " + rev.nom + ", voici ton lien livreur pour " + nomBoutique + " (valable 24 h, une seule fois)."
      : "Bonjour " + rev.nom + " 👋 Ton accès livreur pour " + nomBoutique + " : touche le lien, tu arrives directement sur ta tournée. " + (rev.mode === "password" ? "Mot de passe" : "Code") + " de secours : " + valeurAcces;
    var reveal = rev ? '<div class="c46-card c46-reveal"><div class="c46-reveal-ico">🛵</div><h2>Envoyez son accès à ' + escapeHtml(rev.nom) + '</h2>' +
      '<p class="c46-muted">' + (rev.mode === "link" ? "Lien valable 24 h, utilisable une seule fois." : "Il touche le lien et arrive directement sur sa tournée, sans rien taper. Le lien reste valable tant que vous ne changez pas son accès.") +
      ' Affiché <b>une seule fois</b> : envoyez-le maintenant.</p>' +
      '<label for="c46-share-tel">Numéro du livreur (facultatif)</label><input id="c46-share-tel" type="tel" inputmode="tel" autocomplete="off" placeholder="ex. 06 12 34 56 78" data-msg="' + escapeHtml(msgAcces) + '">' +
      '<p class="c46-muted" style="margin:4px 0 10px">Avec son numéro, WhatsApp et SMS s’ouvrent directement sur sa conversation.</p><div class="c46-share">' +
      '<a class="c46-share-btn wa" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=' + encodeURIComponent(msgAcces) + '">' + icoCanal("whatsapp") + '<span>WhatsApp</span></a>' +
      '<a class="c46-share-btn tg" target="_blank" rel="noopener noreferrer" href="https://t.me/share/url?url=' + encodeURIComponent(lienLivreur) + '&text=' + encodeURIComponent(texteTg) + '">' + icoCanal("telegram") + '<span>Telegram</span></a>' +
      '<a class="c46-share-btn sms" href="sms:?&body=' + encodeURIComponent(msgAcces) + '">' + icoCanal("sms") + '<span>SMS</span></a></div>' +
      '<label style="margin-top:14px">' + (rev.mode === "link" ? "Lien à usage unique" : (rev.mode === "password" ? "Mot de passe" : "Code") + " de secours (s’il ouvre la page sans le lien)") + '</label>' +
      '<input readonly class="c46-secret' + (rev.mode === "link" ? "" : " big") + '" value="' + escapeHtml(valeurAcces) + '" onclick="this.select()">' +
      '<div class="c46-actions"><button data-c46="copy-secret" data-copie="' + escapeHtml(msgAcces) + '">📋 Copier le message</button>' +
      '<button class="c46-primary" data-c46="hide-secret">C’est envoyé</button></div>' +
      '</div>' : "";
    var cartes = state.couriers.slice().sort(function (a, b) { return (b.actif === true) - (a.actif === true); }).map(function (c) {
      var n = Object.keys(state.tour).filter(function (r) { return state.tour[r].courier_id === c.id; }).length;
      var cle = "Livreur " + c.id;
      return '<div class="c46-courier' + (c.actif ? "" : " off") + '"><div class="c46-courier-top"><span class="c46-avatar">' + escapeHtml(String(c.nom || "?").charAt(0).toUpperCase()) + '</span>' +
        '<div class="c46-courier-nom"><b>' + escapeHtml(nomLivreur(c)) + '</b><small>' + (c.actif ? "🟢 Actif" : "⚪ Désactivé") + ' · ' + n + ' course' + (n > 1 ? "s" : "") + '</small></div></div>' +
        '<label class="c46-switch"><input type="checkbox" data-vis="voir_montants" data-id="' + escapeHtml(c.id) + '"' + (c.voir_montants ? " checked" : "") + '><span>Voit les montants</span></label>' +
        '<label class="c46-switch"><input type="checkbox" data-vis="voir_articles" data-id="' + escapeHtml(c.id) + '"' + (c.voir_articles ? " checked" : "") + '><span>Voit les articles</span></label>' +
        '<details class="c46-acc c46-sub" data-acc="' + escapeHtml(cle) + '"' + (state.accOpen[cle] ? " open" : "") + '><summary>Accès et options</summary><div class="c46-acc-body">' +
        '<p class="c46-muted">Accès actuel : ' + escapeHtml(MODES_ACCES[c.mode_acces] || c.mode_acces) + (c.mode_acces === "link" ? (c.lien_utilise_le ? " · lien déjà utilisé" : " · lien en attente") : "") + '</p>' +
        '<label>Type d’accès</label><select data-newmode="' + escapeHtml(c.id) + '">' + Object.keys(MODES_ACCES).map(function (m) {
          return '<option value="' + m + '"' + (m === c.mode_acces ? " selected" : "") + '>' + escapeHtml(MODES_ACCES[m]) + '</option>'; }).join("") + '</select>' +
        '<div class="c46-actions"><button data-c46="courier-secret" data-id="' + escapeHtml(c.id) + '">📤 Renvoyer son accès</button>' +
        '<button data-c46="courier-toggle" data-id="' + escapeHtml(c.id) + '" data-active="' + (!c.actif) + '">' + (c.actif ? "Désactiver" : "Réactiver") + '</button>' +
        '<button data-c46="courier-delete" data-id="' + escapeHtml(c.id) + '">🗑️ Supprimer</button></div></div></details></div>';
    }).join("");
    var actifs = state.couriers.filter(function (c) { return c.actif; });
    function selectAffect(o, t) {
      return '<select data-assign="' + escapeHtml(o.ref) + '"><option value="">— À affecter —</option>' + actifs.map(function (c) {
        return '<option value="' + escapeHtml(c.id) + '"' + (t.courier_id === c.id ? " selected" : "") + '>' + escapeHtml(nomLivreur(c)) + '</option>'; }).join("") + '</select>';
    }
    function adresseDe(o) { var cl = o.client || {}; return [cl.adresse, cl.code_postal, cl.ville].filter(Boolean).join(" "); }
    function arret(o, t, num) {
      var cl = o.client || {}, adr = adresseDe(o);
      return '<div class="c46-stop">' + (num ? '<span class="c46-stop-num">' + num + '</span>' : '<span class="c46-stop-num c46-libre">?</span>') +
        '<div class="c46-stop-body"><b>' + escapeHtml(o.ref) + ' · ' + escapeHtml(cl.nom || "Client") + '</b><small>' + escapeHtml(adr || "Adresse non renseignée") + (cl.creneau ? " · 🕘 " + escapeHtml(cl.creneau) : "") + '</small>' +
        selectAffect(o, t) + '</div>' +
        (num ? '<div class="c46-stop-move"><button data-c46="tour-up" data-ref="' + escapeHtml(o.ref) + '" aria-label="Monter">▲</button><button data-c46="tour-down" data-ref="' + escapeHtml(o.ref) + '" aria-label="Descendre">▼</button></div>' : '') + '</div>';
    }
    var tournees = actifs.concat(state.couriers.filter(function (c) { return !c.actif; })).map(function (c) {
      var arrets = state.tourOrders.filter(function (o) { return state.tour[o.ref] && state.tour[o.ref].courier_id === c.id; })
        .sort(function (x, y) { return (state.tour[x.ref].position || 0) - (state.tour[y.ref].position || 0); });
      if (!arrets.length) return "";
      var adrs = arrets.map(adresseDe).filter(Boolean);
      var maps = adrs.length ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(adrs[adrs.length - 1]) + (adrs.length > 1 ? "&waypoints=" + encodeURIComponent(adrs.slice(0, -1).join("|")) : "") + "&travelmode=driving" : "";
      return '<div class="c46-tour"><div class="c46-titre-ligne"><h3>🛵 ' + escapeHtml(nomLivreur(c)) + ' <small>(' + arrets.length + ' arrêt' + (arrets.length > 1 ? "s" : "") + ')</small></h3>' +
        (maps ? '<a class="c46-obtn" target="_blank" rel="noopener noreferrer" href="' + escapeHtml(maps) + '">🧭 Voir l’itinéraire</a>' : '') + '</div>' +
        arrets.map(function (o, i) { return arret(o, state.tour[o.ref], i + 1); }).join("") + '</div>';
    }).join("");
    var libres = state.tourOrders.filter(function (o) { return !(state.tour[o.ref] && state.tour[o.ref].courier_id); });
    var aAffecter = libres.length ? '<div class="c46-tour libre"><h3>📍 À affecter <small>(' + libres.length + ')</small></h3>' + libres.map(function (o) { return arret(o, {}, 0); }).join("") + '</div>' : "";
    var cleForm = "Ajouter un livreur", ouvertForm = state.accOpen[cleForm] !== undefined ? state.accOpen[cleForm] : !state.couriers.length;
    return reveal +
      '<div class="c46-card"><div class="c46-titre-ligne"><h2>Organiser les livraisons</h2></div><p class="c46-muted">En 3 étapes : 1. Ajoutez vos livreurs. 2. Affectez chaque commande. 3. Ajustez l’ordre des arrêts. Le livreur retrouve sa tournée sur son téléphone.</p>' +
      ((tournees + aAffecter) || '<div class="c46-empty">Aucune livraison en cours. 🎉</div>') + '</div>' +
      '<div class="c46-card"><h2>Mes livreurs <small>(' + state.couriers.length + ')</small></h2>' +
      '<p class="c46-muted">Chaque livreur dispose de son propre accès. Vous pouvez choisir les informations visibles et désactiver son accès à tout moment.</p>' +
      (cartes ? '<div class="c46-couriers">' + cartes + '</div>' : '<div class="c46-empty">Aucun livreur pour l’instant. Ajoutez votre premier livreur ci-dessous pour lui attribuer des commandes.</div>') +
      '<details class="c46-acc" data-acc="' + cleForm + '"' + (ouvertForm ? " open" : "") + '><summary><span>➕</span> Ajouter un livreur</summary><div class="c46-acc-body"><form id="c46-courier">' +
      '<label for="c46-lname">Nom ou prénom du livreur</label><input id="c46-lname" required maxlength="80" placeholder="ex. Karim">' +
      '<label for="c46-lmode">Choisir son mode de connexion</label><select id="c46-lmode">' + Object.keys(MODES_ACCES).map(function (m) {
        return '<option value="' + m + '">' + escapeHtml(MODES_ACCES[m]) + '</option>'; }).join("") + '</select>' +
      '<p class="c46-muted">Choisissez comment il ouvrira son espace de livraison. Vous pourrez lui transmettre son accès juste après sa création.</p>' +
      '<label for="c46-lcode">Code personnel (facultatif)</label><input id="c46-lcode" inputmode="numeric" maxlength="12" placeholder="4 à 12 chiffres · vide = code automatique">' +
      '<p class="c46-muted">Définissez ce qu’il peut consulter pendant ses livraisons :</p>' +
      '<label class="c46-switch"><input type="checkbox" id="c46-lm"><span>Autoriser l’affichage des montants</span></label>' +
      '<label class="c46-switch"><input type="checkbox" id="c46-la"><span>Autoriser l’affichage des articles</span></label>' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">Créer le livreur</button></div></form>' +
      '<p class="c46-muted">Pas besoin d’adresse e-mail : vous lui transmettez simplement son accès.</p></div></details></div>';
  }

  /* Renumérote les arrêts d'un livreur (1..n) puis enregistre en une seule requête. */
  /* V231 : les livraisons terminées (livrées, annulées, archivées) restent dans l'historique du livreur, mais ne font
     plus partie de sa tournée : on ne les renvoie jamais (le serveur les refuse), et les nouveaux arrêts sont numérotés
     après leurs positions pour ne jamais entrer en conflit avec elles. */
  function refActive(ref) { return (state.tourOrders || []).some(function (o) { return o.ref === ref; }); }
  function saveTourFor(courierId, orderedRefs) {
    var base = Object.keys(state.tour).reduce(function (m, r) {
      var t = state.tour[r]; return t.courier_id === courierId && !refActive(r) ? Math.max(m, Number(t.position) || 0) : m; }, 0);
    var items = orderedRefs.filter(refActive).map(function (ref, i) { return { ref: ref, courier_id: courierId, position: base + i + 1 }; });
    return items.length ? courierCall("tour-set", { items: items }) : Promise.resolve(null);
  }
  function refsOf(courierId) {
    return Object.keys(state.tour).filter(function (r) { return state.tour[r].courier_id === courierId && refActive(r); })
      .sort(function (a, b) { return state.tour[a].position - state.tour[b].position; });
  }
  function shell(content) {
    root.innerHTML =
      '<section class="c46">' +
        '<header class="c46-head"><div><p class="c46-kicker">ESPACE COMMERÇANT</p>' +
        '<h1>' + escapeHtml(tenant.nom || tenant.slug || "Ma boutique") + '</h1>' +
        '<p class="c46-muted">Espace sécurisé · boutique ' + escapeHtml(tenant.slug || "") + '</p>' +
        (modeAssistance() ? '<p class="c46-assistance-bandeau" role="status">🛟 Mode assistance ShopTavitrine — accès accordé par le commerçant jusqu’au ' + escapeHtml(dateHeureFr(state.assistance.fin)) + '. Chaque modification apparaît dans son journal.</p>' : '') + '</div>' +
        '<a class="c46-voir" href="' + escapeHtml(urlVitrine()) + '" target="_blank" rel="noopener">Voir ma boutique ↗</a>' +
        '<button class="c46-button c46-secondary" data-c46="logout">Déconnexion</button></header>' +
        '<nav class="c46-tabs" aria-label="Gestion de la boutique">' +
          '<button data-tab="home" class="' + (state.tab === "home" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">🏠</span><span class="c46-lab">Accueil</span></button>' +
          '<button data-tab="products" class="' + (state.tab === "products" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">🛍️</span><span class="c46-lab">Produits</span></button>' +
          '<button data-tab="categories" class="' + (state.tab === "categories" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">🗂️</span><span class="c46-lab">Catégories</span></button>' +
          '<button data-tab="orders" class="' + (state.tab === "orders" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">📦</span><span class="c46-lab">Commandes</span></button>' +
          (rdvVisible() ? '<button data-tab="bookings" class="' + (state.tab === "bookings" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">📅</span><span class="c46-lab">Rendez-vous' + (rdvEnAttente() ? ' (' + rdvEnAttente() + ')' : '') + '</span></button>' : '') +
          '<button data-tab="settings" class="' + (state.tab === "settings" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">⚙️</span><span class="c46-lab">Réglages</span></button>' +
          '<button data-tab="couriers" class="' + (state.tab === "couriers" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">🚚</span><span class="c46-lab">Livraisons</span></button>' +
          '<button data-tab="business" class="' + (state.tab === "business" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">⭐</span><span class="c46-lab">Avis &amp; fidélité</span></button>' +
          '<button data-tab="stats" class="' + (state.tab === "stats" ? "active" : "") + '"><span class="c46-ico" aria-hidden="true">📊</span><span class="c46-lab">Statistiques</span></button>' +
        '</nav>' +
        barreMobile() +
        '<p id="c46-message" class="c46-message" role="status" aria-live="polite"></p>' +
        '<div id="c46-content">' + content + '</div>' +
        '<p class="c46-foot">' + (tenant.localDemo ? 'Démonstration : données d’exemple enregistrées sur cet appareil, rien n’est envoyé.' : 'Les données affichées sont celles de votre boutique en ligne.') + '</p>' +
      '</section>' + styleTag();
  }
  /* V200 : sur téléphone, 4 onglets fixés en bas (Accueil, Commandes, Produits, Plus) ; le reste dans « Plus ». */
  function barreMobile() {
    var todo = (state.orders || []).filter(function (o) { return o.statut === "en_cours" || o.statut === "confirmee" || o.statut === "preparee"; }).length;
    var principaux = ["home", "orders", "products"], dansPlus = principaux.indexOf(state.tab) < 0;
    function b(tab, ico, lab, extra) {
      return '<button type="button" data-tab="' + tab + '" class="' + (state.tab === tab ? "active" : "") + '"><span class="c46-barre__ico" aria-hidden="true">' + ico + '</span><span>' + lab + '</span>' + (extra || "") + '</button>';
    }
    var plus = [["categories", "🗂️", "Catégories", "Classez vos produits par rayon"]].concat(rdvVisible() ? [["bookings", "📅", "Rendez-vous" + (rdvEnAttente() ? " (" + rdvEnAttente() + ")" : ""), "Confirmez les demandes et consultez le planning"]] : [])
      .concat([["couriers", "🚚", "Livraisons", "Gérez les livreurs et l’ordre des arrêts"], ["business", "⭐", "Avis & fidélité", "Consultez les avis et le parrainage"], ["stats", "📊", "Statistiques", "Vos ventes, vos clients et la sauvegarde de vos données"], ["settings", "⚙️", "Réglages", "Personnalisez la boutique et ses options"]]);
    return '<nav class="c46-barre" aria-label="Navigation principale">' + b("home", "⌂", "Accueil") +
      b("orders", "📦", "Commandes", todo ? '<span class="c46-barre__badge">' + todo + '</span>' : "") + b("products", "🛍️", "Produits") +
      '<button type="button" data-c46="plus" class="' + (dansPlus ? "active" : "") + '" aria-expanded="false" aria-controls="c46-plus"><span class="c46-barre__ico" aria-hidden="true">☰</span><span>Plus</span></button></nav>' +
      '<div class="c46-plus" id="c46-plus" hidden><div class="c46-plus__fond" data-c46="plus-fermer"></div><div class="c46-plus__feuille" role="dialog" aria-label="Plus">' +
      '<p class="c46-muted">Retrouvez ici les autres outils de gestion de votre boutique.</p>' +
      plus.map(function (x) { return '<button type="button" data-tab="' + x[0] + '" class="' + (state.tab === x[0] ? "active" : "") + '"><span aria-hidden="true">' + x[1] + '</span><span>' + escapeHtml(x[2]) + (x[3] ? '<small>' + escapeHtml(x[3]) + '</small>' : '') + '</span></button>'; }).join("") +
      '<a href="' + escapeHtml(urlVitrine()) + '" target="_blank" rel="noopener"><span aria-hidden="true">↗</span>Voir ma boutique</a>' +
      '<button type="button" data-c46="logout"><span aria-hidden="true">⎋</span>Déconnexion</button></div></div>';
  }
  function styleTag() {
    return '<style>' +
      /* V283 : choix de l'icône de catégorie */
      '.c46-sr{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;border:0!important}' +
      '.c46 .c46-icone-choix{display:flex;align-items:center;gap:14px;margin:6px 0 4px}' +
      '.c46 .c46-icone-apercu{flex:none;width:76px;height:76px;border-radius:20px;display:grid;place-items:center;font-size:40px;line-height:1;background:var(--c46-carte2,#211c18);border:1px solid var(--c46-bord2,#443a31);overflow:hidden}' +
      '.c46 .c46-icone-apercu img{width:100%;height:100%;object-fit:cover}' +
      '.c46 .c46-icone-actions{flex:1;min-width:0}.c46 .c46-icone-actions .c46-upload{display:grid;grid-template-columns:1fr;gap:8px;margin:0}' +
      '.c46 label.c46-upload-btn.c46-icone-depot{justify-content:flex-start;gap:12px;min-height:76px;padding:10px 14px;border:1.5px solid var(--c46-accent,#e8a33d);border-style:solid;background:color-mix(in srgb,var(--c46-accent,#e8a33d) 12%,transparent);text-align:left}' +
      '.c46 .c46-icone-depot__ico{width:42px;height:42px;flex:none;border-radius:12px;display:grid;place-items:center;font-size:22px;background:var(--c46-accent,#e8a33d)}' +
      '.c46 .c46-icone-depot__txt{display:grid;gap:2px;min-width:0}.c46 .c46-icone-depot__txt b{font-size:15.5px}.c46 .c46-icone-depot__txt small{font-size:12.5px;font-weight:500;color:var(--c46-doux,#b8aea4)}' +
      '.c46 .c46-icone-retirer{min-height:40px;font-size:13.5px}' +
      '.c46 .c46-icone-bloc #c46-category-icon-preview{display:none}' +
      '.c46 .c46-icone-ou{display:flex;align-items:center;gap:10px;margin:16px 0 10px;color:var(--c46-doux,#b8aea4);font-size:13px;text-transform:uppercase;letter-spacing:.08em}' +
      '.c46 .c46-icone-ou::before,.c46 .c46-icone-ou::after{content:"";flex:1;height:1px;background:var(--c46-bord2,#443a31)}' +
      '.c46 .c46-icone-bloc [data-c46-emoji][aria-pressed="true"]{outline:2px solid var(--c46-accent,#e8a33d);outline-offset:1px}' +
      /* V292 : style de la bannière */
      '.c46 .c46-choix-ban{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:6px 0 12px}' +
      '.c46 .c46-choix-ban.c46-choix-cadrage{grid-template-columns:repeat(2,minmax(0,1fr))}' +
      '#pileGestion .c46 button.c46-live-bascule,.c46 button.c46-live-bascule{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;min-height:40px;margin:0 0 6px;padding:6px 2px;border:0;background:none;color:inherit;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;text-align:left;box-shadow:none;border-radius:0;max-height:44px}' +
      '.c46-live-bascule b{font-size:12.5px;padding:5px 10px;border-radius:999px;border:1px solid var(--c46-bord2,#443a31);white-space:nowrap}' +
      '.c46-live-sticky[data-replie="1"] .c46-phone,.c46-live-sticky[data-replie="1"] .c46-live-legend{display:none}' +
      '.c46-live-sticky[data-replie="1"]{padding-top:2px;padding-bottom:2px}.c46-live-sticky[data-replie="1"] .c46-live-bascule{margin:0}' +
      '.c46 .c46-lien-court{display:grid;gap:8px}.c46 .c46-lien-court__titre{margin:0;font-weight:800;font-size:16px}.c46 .c46-lien-court .c46-muted{margin:0}' +
      '.c46 .c46-lien-court__url{display:block;padding:12px 14px;border-radius:12px;border:1px dashed var(--c46-bord2,#443a31);font-weight:700;font-size:15px;word-break:break-all;text-decoration:none;color:inherit}' +
      '.c46 .c46-lien-court__actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}.c46 .c46-debut__lien{display:block;font-size:12px;opacity:.75;word-break:break-all;margin-top:2px}' +
      '.c46 .c46-lien-partage{display:flex;gap:8px;align-items:center;margin:8px 0 12px}.c46 .c46-lien-partage code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:10px 12px;border-radius:10px;border:1px solid var(--c46-bord2,#443a31);font-size:13px}' +
      '.c46 .c46-apercu-carte{display:flex;gap:10px;align-items:center;padding:8px;margin:0 0 12px;border-radius:12px;background:color-mix(in srgb,var(--c46-accent,#e8a33d) 8%,transparent);border:1px solid var(--c46-bord2,#443a31)}' +
      '.c46 .c46-apercu-carte img,.c46 .c46-apercu-vide{flex:none;width:64px;height:64px;border-radius:8px;object-fit:cover;display:grid;place-items:center;font-size:28px;background:#0002}' +
      '.c46 .c46-apercu-carte div{display:grid;gap:2px;min-width:0}.c46 .c46-apercu-carte small{font-size:12px;line-height:1.3;color:var(--c46-doux,#b8aea4);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.c46 .c46-apercu-site{font-size:11px;opacity:.7}' +
      '#pileGestion .c46 label.c46-ban-opt,.c46 label.c46-ban-opt{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;margin:0;padding:12px 6px 10px;border-radius:14px;border:1.5px solid var(--c46-bord2,#443a31);background:var(--c46-carte2,#211c18);text-align:center;cursor:pointer;color:var(--c-texte,#fff)}' +
      '.c46 .c46-ban-opt input{position:absolute;opacity:0;pointer-events:none}' +
      '.c46 .c46-ban-opt:has(input:checked){border-color:var(--c46-accent,#e8a33d);box-shadow:0 0 0 2px color-mix(in srgb,var(--c46-accent,#e8a33d) 35%,transparent)}' +
      '.c46 .c46-ban-opt:has(input:focus-visible){outline:2px solid var(--c46-accent,#e8a33d);outline-offset:2px}' +
      '.c46 .c46-ban-ico{font-size:24px}.c46 .c46-ban-opt b{font-size:14px}.c46 .c46-ban-opt small{font-size:11.5px;line-height:1.3;color:var(--c46-doux,#b8aea4)}' +
      /* V295 : nom de variante libre */
      '.c46 .c46-var-perso{display:grid;gap:6px;margin:8px 0 4px}' +
      /* V294 : emoji personnel d'une catégorie */
      '.c46 .c46-emoji-perso{display:grid;gap:6px;margin-top:14px}.c46 .c46-emoji-perso label{font-size:13.5px;color:var(--c46-doux,#b8aea4)}' +
      '.c46 .c46-emoji-perso input{min-height:56px;font-size:26px;text-align:center;border-radius:14px}' +
      '.c46 .c46-emoji-perso input::placeholder{font-size:14px}' +
      /* V289 : son de la boutique */
      '.c46 .c46-son-fichier{display:flex;align-items:center;gap:10px;margin:10px 0 8px;padding:12px 14px;border-radius:14px;background:var(--c46-carte2,#211c18);border:1px solid var(--c46-bord2,#443a31);font-weight:700;overflow-wrap:anywhere}' +
      '.c46 .c46-upload.c46-son-actions{display:grid;grid-template-columns:1fr;gap:8px}' +
      '#pileGestion .c46 .c46-son-actions .c46-upload-btn,.c46 .c46-son-actions .c46-upload-btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:50px;width:100%;box-sizing:border-box;text-align:center}' +
      '#pileGestion .c46 .c46-son-actions .c46-upload-btn[hidden],.c46 .c46-son-actions .c46-upload-btn[hidden]{display:none}' +
      '.c46 .c46-son-ico{font-size:22px}.c46 .c46-son-titre{margin:16px 0 4px;font-weight:800}' +
      /* V285 : palettes des modèles Streetwear / Néon */
      '.c46 .c46-pal-titre{margin:16px 0 2px;font-weight:800;font-size:15px}' +
      '.c46 .c46-pal-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:8px 0 6px}' +
      '.c46 button.c46-pal{display:flex;flex-direction:column;align-items:stretch;gap:3px;padding:6px 6px 8px;min-height:0;border-radius:14px;border:1.5px solid var(--c46-bord2,#443a31);background:var(--c46-carte2,#211c18);color:inherit;text-align:left;cursor:pointer}' +
      '.c46 button.c46-pal[aria-pressed="true"]{border-color:var(--c46-accent,#e8a33d);box-shadow:0 0 0 2px color-mix(in srgb,var(--c46-accent,#e8a33d) 35%,transparent)}' +
      '.c46 .c46-pal b{font-size:13px;line-height:1.2;padding:0 2px}.c46 .c46-pal small{font-size:11px;color:var(--c46-doux,#b8aea4);padding:0 2px;line-height:1.2}' +
      '.c46 .c46-pal-mock{display:grid;grid-template-columns:1fr;gap:5px;padding:8px;border-radius:9px;min-height:74px;border:1px solid rgba(255,255,255,.08)}' +
      '.c46 .c46-pal-mock__titre{font:800 13px/1 system-ui,sans-serif;letter-spacing:.02em;color:#f4f4f6}.c46 .c46-pal-mock__titre i{font-style:normal}' +
      '.c46 .c46-pal-mock__carte{height:16px;border-radius:4px}' +
      '.c46 .c46-pal-mock__btn{justify-self:start;padding:3px 9px;border-radius:999px;font:700 10.5px/1.2 system-ui,sans-serif}' +
      '.c46 .c46-pal-perso{display:grid;gap:6px;margin:6px 0 10px}.c46 .c46-pal-perso input[type=color]{width:100%;height:48px}' +
      /* V280 : statistiques */
      '.c46-st-periodes{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}.c46 .c46-st-periodes button{flex:1;min-height:42px;border-radius:999px}.c46 .c46-st-periodes button[aria-pressed="true"]{background:var(--c-accent,#e8a33d);color:var(--c-accent-texte,#1a120a);border-color:var(--c-accent,#e8a33d);font-weight:800}' +
      '#pileGestion .c46 .c46-grid.c46-st-tuiles,.c46 .c46-grid.c46-st-tuiles,.c46-st-tuiles{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important;margin:12px 0}.c46-st-tuiles .c46-card{display:flex;flex-direction:column;gap:3px;padding:12px 14px;margin:0}.c46-st-tuiles small{color:var(--c-doux,#b8aea4);font-size:12.5px}.c46-st-tuiles b{font-size:22px;line-height:1.2}' +
      '.c46-st-evo{font-weight:800}.c46-st-evo--plus{color:#4ade80!important}.c46-st-evo--moins{color:#f87171!important}' +
      '@media(min-width:820px){#pileGestion .c46 .c46-grid.c46-st-tuiles,.c46 .c46-grid.c46-st-tuiles{grid-template-columns:repeat(4,minmax(0,1fr))!important}}' +
      '.c46-st-barres{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:3px;align-items:end;height:150px;margin:10px 0 4px}.c46-st-col{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}' +
      '.c46-st-col i{display:block;width:100%;max-width:34px;background:color-mix(in srgb,var(--c-accent,#e8a33d) 45%,transparent);border-radius:5px 5px 0 0}.c46-st-col.on i{background:var(--c-accent,#e8a33d)}.c46-st-col small{font-size:10.5px;color:var(--c-doux,#b8aea4);margin-top:4px;white-space:nowrap;height:14px}' +
      '.c46-st-top{list-style:none;margin:0;padding:0;counter-reset:t}.c46-st-top li{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:10px;padding:10px 0 12px;border-bottom:1px solid var(--c-bordure,#443a31)}.c46-st-top li:last-child{border-bottom:0}' +
      '.c46-st-top span{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.c46-st-top small{grid-column:1;color:var(--c-doux,#b8aea4)}.c46-st-top i{position:absolute;left:0;bottom:4px;height:3px;border-radius:3px;background:var(--c-accent,#e8a33d)}' +
      '.c46-st-modes{display:grid;gap:10px}.c46-st-modes div{position:relative;display:flex;justify-content:space-between;padding-bottom:8px}.c46-st-modes i{position:absolute;left:0;bottom:0;height:5px;border-radius:5px;background:var(--c-accent,#e8a33d)}' +
      '.c46-st-dls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.c46 .c46-st-dl{display:flex;align-items:center;gap:10px;text-align:left;min-height:64px;padding:10px 12px;border-radius:14px}.c46-st-dl>span:first-child{font-size:22px}.c46-st-dl b{display:block;font-size:14.5px}.c46-st-dl small{display:block;color:var(--c-doux,#b8aea4);font-size:12px;font-weight:500}.c46-st-dl[aria-busy]{opacity:.6}' +
      '@media(max-width:420px){.c46-st-dls{grid-template-columns:1fr}}' +
      '.c46{max-width:1120px;margin:20px auto;padding:22px;color:var(--c-texte,#f5f2ee);background:var(--c-fond,#171411);border:1px solid var(--c-bordure,#3b332c);border-radius:20px;font:inherit}' +
      '.c46-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.c46 h1{margin:4px 0;font-size:clamp(25px,4vw,36px)}' +
      '.c46-kicker{font-size:11px;letter-spacing:.14em;color:var(--c-accent,#d7a86e);font-weight:800}.c46-muted,.c46-foot{color:var(--c-doux,#b8aea4);font-size:13px}' +
      '.c46-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0 12px}.c46 button{cursor:pointer;border:1px solid var(--c46-bord2,#665747);border-radius:10px;padding:10px 14px;background:var(--c-carte2,#28221d);color:var(--c-texte,#fff);font:inherit}' +
      '.c46 button.active,.c46 .c46-primary{background:var(--c-accent,#d7a86e);color:var(--c-accent-texte,#21170f);border-color:var(--c-accent,#d7a86e);font-weight:700}.c46-secondary{background:transparent}' +
      '.c46-message{min-height:22px;color:var(--c46-info,#e8c28f)}.c46-message[data-type="error"]{color:var(--c46-err,#ff9b91)}.c46-message[data-type="success"]{color:var(--c46-ok,#9fe0ad)}' +
      '.c46-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}.c46-card{background:var(--c-carte,#211c18);border:1px solid var(--c-bordure,#443a31);border-radius:14px;padding:16px}' +
      '.c46 label{display:block;font-size:13px;color:var(--c-doux,#d4c9bd);margin:10px 0 5px}.c46 input,.c46 textarea,.c46 select{box-sizing:border-box;width:100%;padding:11px;border:1px solid var(--c46-bord2,#65584b);border-radius:9px;background:var(--c46-champ,#100e0c);color:var(--c-texte,#fff);font:inherit}' +
      '.c46 textarea{min-height:180px;font-family:ui-monospace,monospace;font-size:12px}.c46 form{max-width:560px}.c46 table{width:100%;border-collapse:collapse;font-size:14px}.c46 th,.c46 td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--c46-bord,#443a31);vertical-align:top}.c46 .c46-table{overflow:auto}' +
      '.c46 .c46-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.c46 .c46-empty{padding:24px;text-align:center;color:var(--c-doux,#b8aea4);background:var(--c-carte2,#211c18);border-radius:12px}' +
      '.c46 .c46-media-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;margin:12px 0}.c46 .c46-media-item{min-width:0;border:1px solid #55483c;border-radius:10px;padding:8px;background:#171411}.c46 .c46-media-item img,.c46 .c46-media-item video{display:block;width:100%;height:110px;object-fit:contain;background:#090807;border-radius:6px}.c46 .c46-media-item small{display:block;overflow-wrap:anywhere;margin:6px 0}.c46 .c46-media-item button{padding:6px 9px;font-size:12px}' +
      /* V113 : dispositions du tableau de bord (réglage dashboard_layout). */
      ':root[data-dashboard-layout="neon"] .c46-card{border-radius:20px;box-shadow:0 10px 28px rgba(0,0,0,.25);border-color:color-mix(in srgb,var(--c-accent,#d7a86e) 42%,transparent)}' +
      ':root[data-dashboard-layout="compact"] .c46{padding:12px;margin:10px auto}:root[data-dashboard-layout="compact"] .c46-card{padding:10px;border-radius:10px}:root[data-dashboard-layout="compact"] .c46 th,:root[data-dashboard-layout="compact"] .c46 td{padding:5px 6px;font-size:12px}:root[data-dashboard-layout="compact"] .c46 button{padding:6px 10px}' +
      ':root[data-dashboard-layout="minimal"] .c46-card{background:transparent;box-shadow:none;border-radius:8px}:root[data-dashboard-layout="minimal"] .c46 button{background:transparent}:root[data-dashboard-layout="minimal"] .c46 button.active,:root[data-dashboard-layout="minimal"] .c46 .c46-primary{background:var(--c-accent,#d7a86e)}' +
      ':root[data-dashboard-layout="orders"] .c46-tabs button[data-tab="orders"]{border-color:var(--c-accent,#d7a86e);font-weight:700}:root[data-dashboard-layout="orders"] .c46-card{border-left:3px solid var(--c-accent,#d7a86e)}' +
      ':root[data-dashboard-layout="business"] .c46-card{padding:22px;border-radius:18px}:root[data-dashboard-layout="business"] .c46 h2{font-size:22px}' +
      /* V143 : chaque présentation change aussi la navigation et l'allure générale. */
      '.c46-ico{margin-right:6px}' +
      ':root[data-dashboard-layout="neon"] .c46{background:radial-gradient(120% 70% at 0% 0%,color-mix(in srgb,var(--c-accent,#e8a33d) 20%,transparent),transparent 60%),var(--c-fond,#171411);border-color:color-mix(in srgb,var(--c-accent,#e8a33d) 45%,transparent)}' +
      ':root[data-dashboard-layout="neon"] .c46-tabs button{border-radius:99px;background:transparent;border-color:color-mix(in srgb,var(--c-accent,#e8a33d) 55%,transparent);box-shadow:0 0 14px color-mix(in srgb,var(--c-accent,#e8a33d) 22%,transparent)}' +
      ':root[data-dashboard-layout="neon"] .c46-tabs button.active{background:linear-gradient(135deg,var(--c-accent,#e8a33d),color-mix(in srgb,var(--c-accent,#e8a33d) 55%,#ff4fd8));box-shadow:0 0 22px color-mix(in srgb,var(--c-accent,#e8a33d) 55%,transparent)}' +
      ':root[data-dashboard-layout="compact"] .c46{font-size:13px}:root[data-dashboard-layout="compact"] .c46 h1{font-size:20px}:root[data-dashboard-layout="compact"] .c46-ico{display:none}' +
      ':root[data-dashboard-layout="compact"] .c46-tabs{gap:0;flex-wrap:nowrap;overflow-x:auto;border:1px solid var(--c-bordure,#443a31);border-radius:10px;margin:10px 0}' +
      ':root[data-dashboard-layout="compact"] .c46-tabs button{border:0;border-right:1px solid var(--c-bordure,#443a31);border-radius:0;padding:8px 11px;font-size:12px;white-space:nowrap;background:transparent}:root[data-dashboard-layout="compact"] .c46-tabs button.active{background:var(--c-accent,#e8a33d)}' +
      ':root[data-dashboard-layout="minimal"] .c46{border:0;background:transparent;padding-left:4px;padding-right:4px}:root[data-dashboard-layout="minimal"] .c46-ico{display:none}' +
      ':root[data-dashboard-layout="minimal"] .c46-tabs{gap:4px;flex-wrap:nowrap;overflow-x:auto;border-bottom:1px solid var(--c-bordure,#443a31);margin:14px 0}' +
      ':root[data-dashboard-layout="minimal"] .c46-tabs button{border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--c-doux,#b8aea4);padding:10px 8px;white-space:nowrap}:root[data-dashboard-layout="minimal"] .c46-tabs button.active{background:transparent;color:var(--c-texte,#fff);border-bottom-color:var(--c-accent,#e8a33d)}' +
      ':root[data-dashboard-layout="minimal"] .c46-card{border:0;border-bottom:1px solid var(--c-bordure,#443a31);border-radius:0}' +
      ':root[data-dashboard-layout="orders"] .c46{padding-bottom:92px}' +
      ':root[data-dashboard-layout="orders"] .c46-tabs{position:fixed;left:0;right:0;bottom:0;z-index:50;margin:0;gap:0;flex-wrap:nowrap;overflow-x:auto;background:var(--c-carte,#171310);border-top:1px solid var(--c-bordure,#443a31);padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px))}' +
      ':root[data-dashboard-layout="orders"] .c46-tabs button{flex:1 0 auto;display:flex;flex-direction:column;align-items:center;gap:2px;border:0;background:transparent;border-radius:12px;padding:6px 10px;font-size:11px;white-space:nowrap}' +
      ':root[data-dashboard-layout="orders"] .c46-tabs .c46-ico{display:block;margin:0;font-size:21px}:root[data-dashboard-layout="orders"] .c46-tabs button.active{background:color-mix(in srgb,var(--c-accent,#e8a33d) 22%,transparent);color:var(--c-accent,#e8a33d)}' +
      ':root[data-dashboard-layout="orders"] .c46-sticky{bottom:66px}' +
      ':root[data-dashboard-layout="business"] .c46{border-radius:6px;border-top:5px solid var(--c-accent,#e8a33d)}:root[data-dashboard-layout="business"] .c46 h1{text-transform:uppercase;letter-spacing:.05em}' +
      ':root[data-dashboard-layout="business"] .c46-tabs{gap:0;flex-wrap:nowrap;overflow-x:auto;border-bottom:2px solid var(--c-bordure,#443a31);margin:16px 0}' +
      ':root[data-dashboard-layout="business"] .c46-tabs button{border:0;border-radius:0;background:transparent;text-transform:uppercase;letter-spacing:.06em;font-size:12px;padding:12px 12px;white-space:nowrap;box-shadow:inset 0 -3px 0 transparent}:root[data-dashboard-layout="business"] .c46-tabs button.active{background:transparent;color:var(--c-accent,#e8a33d);box-shadow:inset 0 -3px 0 var(--c-accent,#e8a33d)}' +
      ':root[data-dashboard-layout="business"] .c46-card{border-radius:6px;border-top:3px solid var(--c-accent,#e8a33d)}' +
      '@media(min-width:820px){:root[data-dashboard-layout="business"] .c46{display:grid;grid-template-columns:220px 1fr;column-gap:24px;align-items:start}:root[data-dashboard-layout="business"] .c46-head{grid-column:1 / -1}:root[data-dashboard-layout="business"] .c46-tabs{grid-column:1;grid-row:2 / 6;flex-direction:column;overflow:visible;border:1px solid var(--c-bordure,#443a31);border-radius:6px;margin:0}:root[data-dashboard-layout="business"] .c46-tabs button{text-align:left;padding:14px 16px;border-bottom:1px solid var(--c-bordure,#443a31)}:root[data-dashboard-layout="business"] #c46-message,:root[data-dashboard-layout="business"] #c46-content,:root[data-dashboard-layout="business"] .c46-foot{grid-column:2}}' +
      /* Aperçus à faire défiler (choix de présentation, palette, catalogue). */
      '.c46-tpl-big{max-width:260px;margin:0 auto}.c46-tpl-big .c46-mock{height:170px}' +
      '.c46-chips{display:flex;gap:7px;overflow-x:auto;padding:2px 0 8px;-webkit-overflow-scrolling:touch}.c46 .c46-chip{flex:0 0 auto;min-height:36px;padding:6px 12px;border-radius:99px;font-size:12.5px;font-weight:600;white-space:nowrap;box-shadow:none}.c46 .c46-chip.on{background:var(--c-accent,#e8a33d);color:var(--c-accent-texte,#1a1206);border-color:transparent}' +
      '.c46-pickrow{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:6px 2px 14px;-webkit-overflow-scrolling:touch}' +
      '.c46 .c46-pick{flex:0 0 156px;scroll-snap-align:center;padding:8px;border:2px solid var(--c46-bord,#443a31);border-radius:14px;background:var(--c46-champ,#100e0c);text-align:center;position:relative}.c46 .c46-pick[aria-pressed="true"]{border-color:var(--c-accent,#e8a33d);background:color-mix(in srgb,var(--c-accent,#e8a33d) 12%,var(--c46-champ,#100e0c))}' +
      '.c46-pick[aria-pressed="true"]::after{content:"✓";position:absolute;top:4px;right:8px;color:var(--c-accent,#e8a33d);font-weight:800}.c46-pick b{display:block;font-size:13px;margin-top:6px}.c46-pick small{display:block;font-size:11px;color:var(--c-doux,#b8aea4);line-height:1.3;margin-top:2px}' +
      '.c46-mock{height:116px;border-radius:9px;background:#1b1612;border:1px solid rgba(127,127,127,.18);padding:6px;display:flex;flex-direction:column;gap:5px;overflow:hidden;text-align:left}.c46-mock i{display:block;border-radius:3px;background:#3a3129}.c46-mock .a{background:var(--c-accent,#e8a33d)}.c46-mock .r{display:flex;gap:4px;align-items:center}.c46-mock .g{flex:1}' +
      '#c46-toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,30px);opacity:0;pointer-events:none;z-index:9999;max-width:min(92vw,460px);padding:13px 18px;border-radius:14px;background:#1f1a16;color:#fff;font:600 14px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.12);transition:opacity .2s,transform .2s;text-align:center}' +
      '#c46-toast.on{opacity:1;transform:translate(-50%,0)}#c46-toast[data-type="error"]{background:#4a1714;border-color:#ff9b91}#c46-toast[data-type="success"]{background:#123321;border-color:#3fb950}' +
      ':root[data-dashboard-layout="orders"] #c46-toast{bottom:84px}' +
      '#c46-prevenir-flottant{position:fixed;left:12px;right:12px;bottom:84px;z-index:9000;max-width:460px;margin:0 auto;padding:0;border:0;background:none;box-shadow:none}#c46-prevenir-flottant .c46-prevenir{margin:0;box-shadow:0 12px 34px rgba(0,0,0,.45);animation:c46PrevIn .25s ease-out}' +
      '@keyframes c46PrevIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
      '.c46-prevenir{--prev:#25D366;position:relative;display:flex;align-items:center;margin:10px 0;border-radius:14px;border:1px solid color-mix(in srgb,var(--prev) 35%,transparent);background:color-mix(in srgb,var(--prev) 8%,var(--c-carte,#1d1915))}.c46-prevenir--sms{--prev:#34C759}' +
      '.c46 a.c46-prevenir-go{flex:1;min-width:0;display:flex;align-items:center;gap:11px;padding:10px 6px 10px 12px;color:var(--c-texte,#fff);text-decoration:none;background:none;border:0;min-height:0}' +
      '.c46-prev-ico{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--prev);color:#fff}.c46-prev-ico svg{width:20px;height:20px}.c46-prev-ico{--stv-ico-fond:var(--prev)}' +
      '.c46-prev-txt{min-width:0;display:flex;flex-direction:column;gap:2px}.c46-prev-txt b{font-size:14.5px;font-weight:700;line-height:1.25}.c46-prev-txt small{font-size:12.5px;line-height:1.35;opacity:.7;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
      '.c46-prev-fleche{flex:none;font-size:22px;line-height:1;color:var(--prev);padding:0 2px}' +
      /* V286 : proposition flottante — carte nette, à la largeur de l'écran, au-dessus de la barre du bas. */
      '.c46-prev-sous,.c46-prev-bulle,.c46-prev-cta{display:none}' +
      '#c46-prevenir-flottant{box-sizing:border-box;width:auto!important;padding:0!important;max-width:460px!important;left:10px;right:10px;bottom:calc(84px + env(safe-area-inset-bottom,0px))}' +
      '#c46-prevenir-flottant .c46-prevenir{display:block;border-radius:20px;background:color-mix(in srgb,var(--prev) 7%,#15171b);border:1px solid color-mix(in srgb,var(--prev) 40%,transparent);box-shadow:0 18px 44px rgba(0,0,0,.55),0 2px 0 rgba(255,255,255,.04) inset}' +
      '#c46-prevenir-flottant a.c46-prevenir-go{display:grid;grid-template-columns:44px minmax(0,1fr);column-gap:12px;row-gap:12px;align-items:center;padding:14px 14px 14px}' +
      '#c46-prevenir-flottant .c46-prev-ico{width:44px;height:44px}#c46-prevenir-flottant .c46-prev-ico svg{width:23px;height:23px}' +
      '#c46-prevenir-flottant .c46-prev-txt{padding-right:34px}#c46-prevenir-flottant .c46-prev-txt b{font-size:16px}#c46-prevenir-flottant .c46-prev-txt small,#c46-prevenir-flottant .c46-prev-fleche{display:none}' +
      '#c46-prevenir-flottant .c46-prev-sous{display:block;font-style:normal;font-size:12.5px;opacity:.65;line-height:1.3}' +
      '#c46-prevenir-flottant .c46-prev-bulle{display:block;grid-column:1/-1;padding:11px 13px;border-radius:16px 16px 16px 5px;background:rgba(255,255,255,.07);font-size:14px;line-height:1.45;white-space:pre-line;overflow-wrap:anywhere;max-height:6.6em;overflow:auto}' +
      '#c46-prevenir-flottant .c46-prev-cta{display:flex;grid-column:1/-1;align-items:center;justify-content:center;gap:8px;min-height:50px;border-radius:14px;background:var(--prev);color:#062b12;font-size:16px;font-weight:800}' +
      '#c46-prevenir-flottant .c46-prev-cta i{font-style:normal;font-size:22px;line-height:1}' +
      '#c46-prevenir-flottant a.c46-prevenir-go:active .c46-prev-cta{transform:scale(.98)}' +
      '#c46 #c46-prevenir-flottant .c46-prevenir-x,#c46-prevenir-flottant .c46-prevenir-x{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.08);opacity:.8;font-size:14px}' +
      '.c46 .c46-prevenir-x{flex:none;align-self:stretch;min-height:0;width:40px;padding:0;border:0;border-left:1px solid color-mix(in srgb,var(--prev) 20%,transparent);border-radius:0 14px 14px 0;background:none;color:var(--c-texte,#fff);opacity:.55;font-size:14px}.c46 .c46-prevenir-x:hover{opacity:1}' +
      '.c46-tg-option{margin:12px 0;padding:12px;border:1px solid var(--c46-bord2,#665747);border-radius:14px}.c46-tg-option>b{display:block;margin-bottom:4px}.c46 a.c46-tg-trouver{display:flex;align-items:center;justify-content:center;min-height:46px;border-radius:12px;border:1px solid var(--c46-bord2,#665747);color:var(--c-texte,#fff);font-weight:700;text-decoration:none}' +
      '.c46 a.c46-tg-ouvrir{display:flex;align-items:center;justify-content:center;min-height:52px;margin:8px 0;border-radius:14px;background:#229ED9;color:#fff;font-weight:800;font-size:17px;text-decoration:none}.c46-tg-ok{color:#2ecc71;font-weight:700}.c46-tg-attente{display:inline-block;animation:c46-cli 1.2s ease-in-out infinite}@keyframes c46-cli{50%{opacity:.35}}' +
      '.c46-contact{display:flex;flex-direction:column;gap:6px;align-items:stretch;min-width:150px}.c46-contact select{min-height:40px;font-size:13px;padding:0 8px}.c46 a.c46-contact-go{justify-content:center}' +
      '[data-tg-bloc][hidden],[data-c46="tg-test"][hidden],[data-push-actions][hidden],[data-c46^="push-"][hidden]{display:none!important}' +
      '.c46-tgbulle{max-width:320px;background:#effdde;color:#0b1a0b;border-radius:14px 14px 14px 4px;padding:10px 12px;font-size:14px;line-height:1.4;box-shadow:0 1px 2px rgba(0,0,0,.15)}.c46-tgbulle code{background:rgba(0,0,0,.06);padding:0 3px;border-radius:4px}' +
      '.c46-tgvitrine img{display:block;max-width:none;width:calc(100% + 24px);margin:-10px -12px 8px;border-radius:14px 14px 0 0;max-height:180px;object-fit:cover}.c46-tgclavier{max-width:320px;display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:4px}.c46-tgclavier span{background:rgba(255,255,255,.92);color:#2a7ab9;border-radius:8px;padding:7px 6px;text-align:center;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.c46-tgclavier span:first-child{grid-column:1/-1}' +
      '.c46-botlien .c46-actions{display:flex;flex-wrap:wrap;gap:8px}.c46-botlien .c46-actions>*{flex:1 1 30%;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 10px;margin:0;border:1px solid var(--c-bordure,#55483c);border-radius:10px;color:inherit;text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap;background:transparent}.c46-botlien code{display:block;overflow-wrap:anywhere;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.25);margin:6px 0}' +
      '.c46-bm{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:center;margin:8px 0;padding:8px;border:1px solid var(--c-bordure,#443a31);border-radius:10px}.c46-bm .c46-bm-lib,.c46-bm textarea,.c46-bm small{grid-column:1/-1}.c46 .c46-bm textarea{min-height:76px}.c46-bm textarea[hidden]{display:none}.c46 .c46-bm .c46-bm-x{padding:6px 12px;width:auto!important;min-height:44px;margin:0;grid-column:2;grid-row:1}.c46 .c46-bm select{grid-column:1;grid-row:1}.c46-bm select,.c46-bm input{margin:0;min-width:0;width:100%}' +
      '[data-c46="bot-img-retirer"][hidden]{display:none!important}' +
      '.c46-tgbtn{display:block;margin-top:8px;text-align:center;background:#fff;border-radius:8px;padding:6px;color:#2a7ab9;font-weight:600}' +
      '.c46-bot-etape{margin:10px 0}.c46-bot-etape textarea,#c46-bot-accueil{width:100%;box-sizing:border-box;margin-top:4px;min-height:58px!important;height:64px}' +
      '.c46-verrou{border:1px dashed var(--c-accent,#e8a33d);border-radius:14px;padding:12px 14px;margin:10px 0;background:rgba(255,255,255,.03)}.c46-verrou p{margin:0 0 6px}' +
      '.c46-demandes{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}.c46-demandes li{display:grid;gap:2px;padding:9px 11px;border-radius:10px;background:rgba(255,255,255,.04)}.c46-demandes small{opacity:.7}' +
      '#c46-abonnement textarea{width:100%;box-sizing:border-box}' +
      '.c46-curseur{margin:10px 0}.c46-curseur label b{color:var(--c-accent,#e8a33d)}.c46-curseur-l{display:flex;align-items:center;gap:10px}.c46-curseur-l input[type=range]{flex:1;accent-color:var(--c-accent,#e8a33d);min-height:36px}' +
      '.c46 .c46-pas{width:44px;height:44px;border-radius:50%;font-size:22px;font-weight:800;padding:0;display:grid;place-items:center}' +
      '.c46-pl-pastilles{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}.c46 .c46-pl-past{width:36px;height:36px;min-height:0;padding:0;border-radius:50%;border:2px solid var(--c46-bord2,#665747);position:relative}' +
      '.c46 .c46-pl-past[aria-pressed="true"]{outline:3px solid var(--c-accent,#e8a33d);outline-offset:2px}.c46 .c46-pl-past--auto{width:auto;border-radius:18px;padding:0 12px;font-size:12px}' +
      '.c46-pl-past--perso{display:grid;place-items:center;cursor:pointer;overflow:hidden}.c46-pl-past--perso input{position:absolute;inset:0;opacity:0;cursor:pointer}' +
      '.c46 .c46-pl-tuile{flex:0 0 112px}.c46-pl-mini{display:grid;place-items:center;height:96px;border-radius:10px;overflow:hidden}' +
      '.c46-pl-phone{position:relative;width:min(240px,80%);aspect-ratio:9/16;margin:0 auto;border-radius:28px;border:3px solid var(--c46-bord2,#665747);display:grid;place-items:center;overflow:hidden}' +
      '.c46-pl-phone.off{opacity:.45;filter:grayscale(.6)}.c46-pl-zoom{transform:scale(.62)}' +
      '.c46-pl-plein{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;cursor:pointer}' +
      '[data-c46="pl-retirer"][hidden]{display:none!important}' +
      /* V150 : livreurs et tournées. */
      '.c46-reveal{text-align:center;border-color:var(--c-accent,#e8a33d);box-shadow:0 0 0 3px color-mix(in srgb,var(--c-accent,#e8a33d) 25%,transparent);margin-bottom:14px}.c46-reveal-ico{font-size:40px}.c46-reveal .c46-actions{justify-content:center}' +
      '.c46 input.c46-ok{border-color:#3fb950}' +
      '.c46-share{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;gap:8px;width:100%;min-width:0}.c46 a.c46-share-btn{box-sizing:border-box;min-width:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:88px;padding:12px 4px;border-radius:16px;font-weight:700;font-size:13px;line-height:1.2;text-align:center;text-decoration:none;overflow:hidden;transition:border-color .12s}.c46 a.c46-share-btn{background:var(--c-carte2,#221d18);color:var(--c-texte,#fff);border:1px solid var(--c46-bord,#3a3129)}.c46 a.c46-share-btn:active{border-color:var(--c-accent,#e8a33d)}.c46 a.c46-share-btn>.stv-ico-pastille{box-sizing:border-box;position:relative;display:grid;place-items:center;flex:0 0 40px;width:40px;min-width:40px;height:40px;min-height:40px;margin:0;padding:0;line-height:1;border-radius:50%;box-shadow:0 4px 14px rgba(0,0,0,.3)}.c46 a.c46-share-btn>.stv-ico-pastille .stv-ico{display:block;width:22px;height:22px;max-width:22px;max-height:22px;flex:none}.c46 a.c46-share-btn>.stv-ico-pastille .stv-ico-perso{display:block;width:100%;height:100%;object-fit:contain}.c46 a.c46-share-btn>span:last-child{display:block;position:relative;min-width:0;max-width:100%;margin:0;white-space:nowrap;line-height:1.2}.c46 a.c46-share-btn.wa:hover{border-color:#25D366}.c46 a.c46-share-btn.tg:hover{border-color:#229ED9}.c46 a.c46-share-btn.sms:hover{border-color:#34C759}' +
      '.c46 input.c46-secret{text-align:center;font-family:ui-monospace,monospace}.c46 input.c46-secret.big{font-size:28px;letter-spacing:.2em;font-weight:800;min-height:64px}' +
      '.c46-couriers{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin:10px 0}' +
      '.c46-courier{padding:12px;border:1px solid var(--c46-bord,#443a31);border-radius:16px;background:var(--c-carte2,#28221d)}.c46-courier.off{opacity:.6}.c46-courier-top{display:flex;align-items:center;gap:10px;margin-bottom:6px}' +
      '.c46-avatar{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:50%;background:var(--c-accent,#e8a33d);color:var(--c-accent-texte,#1a1206);font-weight:800;font-size:18px}.c46-courier-nom b{display:block}.c46-courier-nom small{color:var(--c-doux,#b8aea4)}' +
      '.c46 label.c46-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 0;padding:8px 0;color:var(--c-texte,#fff);font-size:14px;cursor:pointer}.c46 label.c46-switch span{order:-1}' +
      '.c46 .c46-switch input[type=checkbox]{-webkit-appearance:none;appearance:none;flex:0 0 46px;width:46px;height:28px;margin:0;border-radius:99px;background:var(--c46-bord2,#665747);position:relative;cursor:pointer;transition:background .2s}' +
      '.c46 .c46-switch input[type=checkbox]::before{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .2s}.c46 .c46-switch input[type=checkbox]:checked{background:var(--c-accent,#e8a33d)}.c46 .c46-switch input[type=checkbox]:checked::before{transform:translateX(18px)}' +
      '.c46-tour{margin-top:12px;padding:10px 12px;border:1px solid var(--c46-bord,#443a31);border-radius:16px;background:var(--c-carte2,#28221d)}.c46-tour h3{margin:4px 0}.c46-tour.libre{border-style:dashed}' +
      '.c46-stop{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--c46-bord,#443a31)}.c46-stop-num{flex:0 0 30px;width:30px;height:30px;box-sizing:border-box;align-self:flex-start;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;background:var(--c-accent,#e8a33d);color:var(--c-accent-texte,#1a1206)}.c46-stop-num.c46-libre{background:transparent;border:2px dashed var(--c46-bord2,#665747);color:var(--c-doux,#b8aea4)}' +
      '.c46-stop-body{flex:1;min-width:0}.c46-stop-body small{display:block;color:var(--c-doux,#b8aea4);margin:2px 0 6px}.c46-stop-body select{min-height:40px;padding:6px 10px}.c46-stop-move{display:flex;flex-direction:column;gap:4px}.c46-stop-move button{min-height:36px;width:40px;padding:0}' +
      /* V149 : commandes en cartes. */
      '.c46-count{display:inline-block;min-width:18px;padding:0 5px;margin-left:4px;border-radius:99px;background:rgba(127,127,127,.25);font-size:11px}.c46 .c46-chip.on .c46-count{background:rgba(0,0,0,.18)}' +
      '.c46-orders{display:flex;flex-direction:column;gap:10px;margin-top:8px}' +
      '.c46-order{border:1px solid var(--c46-bord,#443a31);border-left:5px solid #8f857a;border-radius:14px;padding:12px 12px 10px;background:var(--c-carte2,#28221d)}.c46-order.open{box-shadow:0 10px 26px rgba(0,0,0,.25)}' +
      '.c46-otop,.c46-omid{display:flex;justify-content:space-between;align-items:center;gap:10px}.c46-otop small,.c46-omid small{color:var(--c-doux,#b8aea4);display:block;font-size:12px}.c46-omid{margin:6px 0 8px}.c46-omid span{font-weight:600}.c46-oprix{font-size:20px;color:var(--c-accent,#e8a33d)}' +
      '.c46-oact{display:flex;gap:8px}.c46-oact button{flex:1;min-height:42px}' +
      '.c46-odetail{margin-top:12px;padding-top:12px;border-top:1px dashed var(--c46-bord2,#665747)}.c46-odetail p{margin:8px 0}' +
      '.c46-frise{display:flex;list-style:none;padding:0;margin:0 0 12px;counter-reset:e}.c46-frise li{flex:1;text-align:center;position:relative;font-size:10.5px;color:var(--c-doux,#b8aea4)}.c46-frise li i{display:block;width:14px;height:14px;margin:0 auto 4px;border-radius:50%;border:2px solid var(--c46-bord2,#665747);background:var(--c-carte2,#28221d);position:relative;z-index:1}' +
      '.c46-frise li:not(:first-child)::before{content:"";position:absolute;top:7px;right:50%;width:100%;height:2px;background:var(--c46-bord2,#665747)}.c46-frise li.fait i,.c46-frise li.ici i{background:var(--c-accent,#e8a33d);border-color:var(--c-accent,#e8a33d)}.c46-frise li.fait::before,.c46-frise li.ici::before{background:var(--c-accent,#e8a33d)!important}.c46-frise li.ici{color:var(--c-texte,#fff);font-weight:700}.c46-frise li.ici i{box-shadow:0 0 0 4px color-mix(in srgb,var(--c-accent,#e8a33d) 30%,transparent)}' +
      '.c46-ocontact{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0}.c46-ocontact small{display:block;color:var(--c-doux,#b8aea4)}' +
      '.c46 a.c46-obtn{flex:0 0 auto;display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border-radius:12px;border:1px solid var(--c46-bord2,#665747);color:var(--c-texte,#fff);text-decoration:none;font-weight:600;background:var(--c-carte,#211c18)}' +
      '.c46-onote{padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--c-accent,#e8a33d) 12%,transparent)}' +
      '.c46-olines{margin:8px 0;border-top:1px solid var(--c46-bord,#443a31)}.c46-oline{display:flex;gap:8px;padding:8px 0;border-bottom:1px solid var(--c46-bord,#443a31)}.c46-oqty{font-weight:800;color:var(--c-accent,#e8a33d);min-width:28px}.c46-oname{flex:1}.c46-oname small{display:block;color:var(--c-doux,#b8aea4)}' +
      '.c46-ototal{display:flex;justify-content:space-between;font-size:17px}.c46-ototal b{color:var(--c-accent,#e8a33d)}' +
      /* V148 : catalogue en cartes, catégories, envoi de fichiers. */
      '.c46-titre-ligne{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.c46-titre-ligne h2{margin:0}.c46 h2 small{font-size:.6em;color:var(--c-doux,#b8aea4);font-weight:500}' +
      '.c46-prodgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-top:14px}' +
      '.c46-prod{display:flex;flex-direction:column;border:1px solid var(--c46-bord,#443a31);border-radius:16px;overflow:hidden;background:var(--c-carte2,#28221d)}.c46-prod.off{opacity:.6}' +
      '.c46-prod-img{position:relative;aspect-ratio:4/3;background:var(--c46-champ,#100e0c);display:flex;align-items:center;justify-content:center;font-size:38px}.c46-prod-img img{width:100%;height:100%;object-fit:cover}' +
      '.c46-prod-badge{position:absolute;top:8px;left:8px;font-style:normal;font-size:11px;font-weight:700;padding:3px 8px;border-radius:99px;background:rgba(0,0,0,.65);color:#fff}' +
      '.c46-prod-body{padding:10px 12px 4px;display:flex;flex-direction:column;gap:2px}.c46-prod-body small{color:var(--c-doux,#b8aea4);font-size:11px}.c46-prod-body b{font-size:14px;line-height:1.25}.c46-prod-prix{color:var(--c-accent,#e8a33d);font-weight:800}' +
      '.c46-prod-actions{display:flex;gap:5px;padding:8px 8px 10px;margin-top:auto}.c46-prod-actions button{min-height:38px;padding:6px 8px;font-size:13px}.c46-prod-actions .c46-primary{flex:1}' +
      '.c46-inline{display:flex;gap:8px}.c46-inline select{flex:1}.c46-inline button{flex:0 0 46px;padding:0;font-size:20px}' +
      '.c46 textarea.c46-texte{min-height:90px;font-family:inherit;font-size:15px}' +
      '.c46 .c46-vider{margin-top:18px;border-top:1px solid var(--c46-bord,#3a3129);padding-top:12px}.c46 .c46-vider summary{cursor:pointer;color:#e7867a;font-weight:600;font-size:14px}.c46 .c46-vider .c46-check{display:flex;align-items:center;gap:8px;margin:8px 0;font-weight:500}.c46 .c46-vider .c46-check input{width:auto;margin:0}.c46 button.c46-danger{background:#b3261e;border-color:#b3261e;color:#fff;font-weight:700;width:100%;min-height:46px}' +
      '.c46-upload{display:grid;grid-template-columns:1fr 1fr;gap:8px}.c46 .c46-file{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}' +
      '.c46 label.c46-upload-btn{display:flex;align-items:center;justify-content:center;gap:6px;margin:0;min-height:56px;border:2px dashed var(--c46-bord2,#665747);border-radius:14px;color:var(--c-texte,#fff);font-weight:600;cursor:pointer;text-align:center}.c46 label.c46-upload-btn:active{transform:scale(.98)}' +
      '.c46-pcard{padding:0;overflow:hidden;max-width:280px}.c46-pcard-img{aspect-ratio:4/3;background:var(--p-carte2);display:flex;align-items:center;justify-content:center;font-size:34px;opacity:.9}.c46-pcard-img img{width:100%;height:100%;object-fit:cover}' +
      '.c46-pcard-body{padding:10px 12px 12px;display:flex;flex-direction:column;gap:3px}.c46-pcard-body small{color:var(--p-doux);font-size:11px}.c46-pcard-body p{margin:3px 0;color:var(--p-doux);font-size:11.5px;line-height:1.4}.c46-pcard-foot{display:flex;justify-content:space-between;align-items:center;margin-top:6px}.c46-pcard-prix{color:var(--p-accent);font-weight:800}.c46-pcard .c46-ph-cta{margin:0}' +
      '.c46-catgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:10px}.c46-catcard{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--c46-bord,#443a31);border-radius:14px;background:var(--c-carte2,#28221d)}.c46-catcard div{flex:1;display:flex;flex-direction:column}.c46-catcard small{color:var(--c-doux,#b8aea4)}.c46-cat-emoji{font-size:28px;width:42px;height:42px;object-fit:contain;border-radius:10px}.c46-catcard button{min-height:38px;padding:6px 10px}' +
      '.c46-cat-colors{display:flex;align-items:center;gap:12px;margin:8px 0 14px}.c46-cat-colors input{width:58px;height:48px;padding:3px;border-radius:12px}.c46-category-live{display:flex;align-items:center;gap:12px;padding:14px 16px;border:1px solid rgba(255,255,255,.18);border-radius:16px;margin:10px 0 16px;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.2)}.c46-category-live span{font-size:28px;display:grid;place-items:center;width:44px;height:44px}.c46-category-live img{width:38px;height:38px;object-fit:contain}.c46-category-live strong{flex:1}.c46-category-live small{opacity:.75}.c46-category-editor{display:grid;gap:12px}.c46-category-editor .c46-cat-section{padding:14px;border:1px solid var(--c46-bord,#443a31);border-radius:16px;background:color-mix(in srgb,var(--c-carte2,#28221d) 58%,transparent)}.c46-cat-step{display:block;margin:0 0 8px;color:var(--c-accent,#e8a33d);font-size:11px;font-weight:850;letter-spacing:.09em;text-transform:uppercase}.c46-cat-swatches{display:flex;flex-wrap:wrap;gap:9px;margin:10px 0 14px}.c46-cat-swatches button{width:34px!important;min-width:34px;min-height:34px!important;height:34px;padding:0!important;border-radius:50%;border:2px solid rgba(255,255,255,.35);box-shadow:0 2px 8px rgba(0,0,0,.25)}.c46-cat-swatches button[aria-pressed=true]{outline:2px solid var(--c-accent,#e8a33d);outline-offset:3px}.c46-category-live{min-height:78px;transition:background .15s ease,color .15s ease}.c46-category-live small{font-size:11px}' +
      /* V264 : les actions « Activer » restent dans leur ligne sur petit écran. */
      '.c46-alertes-etat{display:grid;gap:10px;min-width:0}.c46-alertes-etat__ligne{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;min-width:0;padding:10px 0;border-bottom:1px solid var(--c46-bord,#443a31)}.c46-alertes-etat__ligne>span{min-width:0;overflow-wrap:anywhere}.c46-alertes-etat__ligne>b{font-size:13px;white-space:nowrap}.c46-alertes-etat__ligne>button{width:auto!important;max-width:100%;min-width:76px;min-height:40px;padding:7px 12px!important;white-space:normal;overflow-wrap:anywhere}@media(max-width:420px){.c46-alertes-etat__ligne{grid-template-columns:minmax(0,1fr) auto;gap:7px}.c46-alertes-etat__ligne>b{grid-column:1;grid-row:2}.c46-alertes-etat__ligne>button{grid-column:2;grid-row:1/3;min-width:68px;padding:7px 9px!important}}' +
      '[data-c46="category-icon-remove"][hidden]{display:none!important}.c46-emojis{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.c46 .c46-emojis button{min-height:42px;width:42px;padding:0;font-size:20px;box-shadow:none}.c46 .c46-emojis button.on{border-color:var(--c-accent,#e8a33d);background:color-mix(in srgb,var(--c-accent,#e8a33d) 20%,transparent)}' +
      /* V145 : aperçus en direct (téléphone, panier, modes, fenêtre). */
      '.c46-live{margin:8px 0 14px}.c46-live-sticky{position:sticky;top:6px;z-index:6}.c46-live-legend{margin:6px 0 0;text-align:center;font-size:11.5px;color:var(--c-doux,#b8aea4)}' +
      '.c46-phone{position:relative;max-width:300px;margin:0 auto;border-radius:30px;padding:12px 12px 10px;background:var(--p-fond);color:var(--p-texte);border:6px solid #0a0a0a;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 18px 40px rgba(0,0,0,.45);overflow:hidden;font-size:12px}' +
      '.c46-ph-notch{width:80px;height:16px;border-radius:0 0 12px 12px;background:#0a0a0a;margin:-12px auto 8px}' +
      '.c46-ph-top{display:flex;align-items:center;gap:8px;padding:4px 2px 8px;border-bottom:1px solid rgba(127,127,127,.18)}.c46-ph-top b{display:block;font-size:13px}.c46-ph-top small{display:block;color:var(--p-doux);font-size:10.5px}' +
      '.c46-ph-logo,.c46-ph-app{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9px;background:var(--p-accent);color:var(--p-atexte);font-weight:800}' +
      '.c46-ph-hero{padding:12px 4px 6px;background:radial-gradient(120% 80% at 100% 0%,color-mix(in srgb,var(--p-accent) 22%,transparent),transparent 60%)}' +
      '.c46-ph-t1{font-size:19px;font-weight:800;line-height:1.1}.c46-ph-t2{font-size:19px;font-weight:800;line-height:1.15;color:var(--p-accent)}.c46-ph-hero p{margin:7px 0 9px;color:var(--p-doux);font-size:11px;line-height:1.4}' +
      '.c46-ph-pills{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}.c46-ph-pill{background:var(--p-carte);border:1px solid rgba(127,127,127,.2);border-radius:10px;padding:6px 4px;text-align:center}.c46-ph-pill b{display:block;font-size:12px;color:var(--p-accent)}.c46-ph-pill small{display:block;font-size:9px;color:var(--p-doux);line-height:1.2}' +
      '.c46-ph-cta{display:inline-block;margin-top:9px;padding:7px 14px;border-radius:99px;background:var(--p-accent);color:var(--p-atexte);font-weight:700;font-size:11px}' +
      '.c46-ph-foot{margin-top:8px;padding-top:7px;border-top:1px solid rgba(127,127,127,.18);color:var(--p-doux);font-size:10.5px}' +
      '.c46-auto{opacity:.5;font-style:italic;font-weight:400}' +
      '.c46-hl{outline:2px solid var(--p-accent,#e8a33d);outline-offset:3px;border-radius:6px;animation:c46pulse 1.4s ease-in-out infinite}@keyframes c46pulse{50%{outline-color:transparent}}' +
      '.c46-sheet{max-width:340px;margin:0 auto;border-radius:20px;padding:14px;background:var(--p-carte);color:var(--p-texte);border:1px solid rgba(127,127,127,.22);box-shadow:0 14px 34px rgba(0,0,0,.3);font-size:13px}' +
      '.c46-sheet-h{font-weight:800;margin-bottom:8px}.c46-sheet-row{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px dashed rgba(127,127,127,.25)}.c46-sheet-row span{color:var(--p-doux)}' +
      '.c46-sheet-bar{height:7px;border-radius:9px;background:var(--p-carte2);margin:10px 0 4px;overflow:hidden}.c46-sheet-bar i{display:block;height:100%;border-radius:9px;background:var(--p-accent)}.c46-sheet-note{display:block;color:var(--p-doux);font-size:11px;margin-top:6px}' +
      '.c46-sheet-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.c46-sheet-chips span{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:99px;border:1px solid rgba(127,127,127,.35);font-size:11.5px}.c46-sheet-chips span i{display:inline-flex;align-items:center;justify-content:center;font-style:normal}.c46-sheet-chips span i svg{display:block;width:16px;height:16px}.c46-sheet-chips span.on{background:var(--p-accent);color:var(--p-atexte);border-color:transparent}' +
      '.c46-modes{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.c46-mode{display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;padding:10px 4px;border-radius:14px;background:var(--p-carte2);border:2px solid transparent}.c46-mode i{font-style:normal;font-size:22px}.c46-mode small{color:var(--p-doux);font-size:10px}.c46-mode.sel{border-color:var(--p-accent)}.c46-mode.off{opacity:.35;filter:grayscale(1)}' +
      '.c46-contacts{display:grid;grid-template-columns:repeat(2,1fr);gap:7px}.c46-contact{display:flex;flex-direction:column;gap:1px;padding:9px 10px;border-radius:12px;background:var(--p-carte2);min-width:0}.c46-contact i{font-style:normal;font-size:18px;display:inline-flex;align-items:center}.c46-contact i svg{display:block;width:22px;height:22px}.c46-contact small{color:var(--p-doux);font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.c46-gift{text-align:center;background:radial-gradient(120% 90% at 50% 0%,color-mix(in srgb,var(--p-accent) 25%,var(--p-carte)),var(--p-carte) 70%)}.c46-gift p{margin:6px 0;color:var(--p-texte);font-size:12.5px;line-height:1.45}.c46-gift b{color:var(--p-accent)}.c46-gift-ico{font-size:34px}.c46-gift.off{opacity:.45;filter:grayscale(.8)}' +
      '.c46-phone-short{height:230px}.c46-phone.off{opacity:.45;filter:grayscale(.8)}.c46-ph-dim{position:absolute;inset:0;background:linear-gradient(180deg,transparent,rgba(0,0,0,.55))}' +
      '.c46-ph-popup{position:absolute;left:10px;right:10px;bottom:10px;display:flex;flex-direction:column;align-items:center;gap:5px;text-align:center;padding:14px 12px;border-radius:18px;background:var(--p-carte);box-shadow:0 -6px 24px rgba(0,0,0,.35)}.c46-ph-popup small{color:var(--p-doux);font-size:11px}' +
      '.c46-live-sticky{background:var(--c-carte,#211c18);margin:0 -16px 12px;padding:8px 16px 10px;box-shadow:0 10px 14px -8px rgba(0,0,0,.35)}.c46-live-sticky .c46-phone{max-width:250px}' +
      '@media(max-width:600px){.c46-live-sticky .c46-phone{max-width:230px;font-size:11px;padding:10px 10px 8px}.c46-live-sticky .c46-ph-t1,.c46-live-sticky .c46-ph-t2{font-size:16px}}' +
      /* V144 : quatre styles supplémentaires. */
      ':root[data-dashboard-layout="glass"] .c46{background:linear-gradient(160deg,color-mix(in srgb,var(--c-accent,#e8a33d) 22%,var(--c-fond,#111)),var(--c-fond,#111) 45%,color-mix(in srgb,var(--c-accent,#e8a33d) 12%,var(--c-fond,#111)));border-radius:30px;border-color:rgba(255,255,255,.14)}' +
      ':root[data-dashboard-layout="glass"] .c46-card,:root[data-dashboard-layout="glass"] .c46-acc{background:color-mix(in srgb,var(--c-carte,#222) 55%,transparent);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.16);border-radius:24px;box-shadow:0 10px 32px rgba(0,0,0,.2)}' +
      ':root[data-dashboard-layout="glass"] .c46-tabs button{border-radius:16px;background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}' +
      ':root[data-dashboard-layout="rail"] .c46{padding-left:88px}' +
      ':root[data-dashboard-layout="rail"] .c46-tabs{position:fixed;left:0;top:0;bottom:0;width:72px;z-index:50;margin:0;flex-direction:column;flex-wrap:nowrap;gap:4px;overflow-y:auto;padding:16px 6px;background:var(--c-carte,#171310);border-right:1px solid var(--c46-bord,#443a31)}' +
      ':root[data-dashboard-layout="rail"] .c46-tabs button{display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:transparent;padding:9px 2px;font-size:9.5px;line-height:1.15;text-align:center;border-radius:14px}:root[data-dashboard-layout="rail"] .c46-tabs .c46-ico{display:block;margin:0;font-size:23px}' +
      ':root[data-dashboard-layout="rail"] .c46-tabs button.active{background:color-mix(in srgb,var(--c-accent,#e8a33d) 22%,transparent);color:var(--c-accent,#e8a33d)}' +
      ':root[data-dashboard-layout="tiles"] .c46-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}' +
      ':root[data-dashboard-layout="tiles"] .c46-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;aspect-ratio:1/1;padding:6px 4px;font-size:11px;line-height:1.15;text-align:center;border-radius:20px}:root[data-dashboard-layout="tiles"] .c46-tabs .c46-ico{display:block;margin:0;font-size:28px}' +
      ':root[data-dashboard-layout="elegant"] .c46 h1,:root[data-dashboard-layout="elegant"] .c46 h2,:root[data-dashboard-layout="elegant"] .c46 h3{font-family:Georgia,"Times New Roman",serif;font-weight:400;letter-spacing:.01em}' +
      ':root[data-dashboard-layout="elegant"] .c46-head{flex-direction:column;text-align:center}:root[data-dashboard-layout="elegant"] .c46 h1{font-size:clamp(30px,6vw,44px)}:root[data-dashboard-layout="elegant"] .c46-ico{display:none}' +
      ':root[data-dashboard-layout="elegant"] .c46-tabs{justify-content:center;gap:2px;border-top:1px solid var(--c46-bord,#443a31);border-bottom:1px solid var(--c46-bord,#443a31);padding:6px 0}' +
      ':root[data-dashboard-layout="elegant"] .c46-tabs button{border:0;background:transparent;box-shadow:none;font-variant:small-caps;letter-spacing:.08em;padding:8px 10px;color:var(--c-doux,#b8aea4)}:root[data-dashboard-layout="elegant"] .c46-tabs button.active{background:transparent;color:var(--c-accent,#e8a33d);text-decoration:underline;text-underline-offset:6px}' +
      ':root[data-dashboard-layout="elegant"] .c46-card,:root[data-dashboard-layout="elegant"] .c46-acc{border-radius:2px;background:transparent;box-shadow:none}' +
      /* V144 : finition générale — boutons, champs et cartes plus soignés et faciles à toucher. */
      '.c46 button,.c46 .c46-button{min-height:44px;font-weight:600;border-radius:12px;transition:transform .12s ease,box-shadow .2s ease,background .2s ease,border-color .2s ease;box-shadow:0 1px 0 rgba(255,255,255,.04) inset,0 2px 6px rgba(0,0,0,.12)}' +
      '.c46 button:hover{border-color:var(--c-accent,#e8a33d)}.c46 button:active{transform:scale(.97)}.c46 button:focus-visible,.c46 a:focus-visible,.c46 summary:focus-visible{outline:3px solid color-mix(in srgb,var(--c-accent,#e8a33d) 55%,transparent);outline-offset:2px}' +
      '.c46 button:disabled{opacity:.55;cursor:wait}' +
      '.c46 .c46-primary,.c46 button.active{background:linear-gradient(180deg,color-mix(in srgb,var(--c-accent,#e8a33d) 88%,#fff),var(--c-accent,#e8a33d));box-shadow:0 6px 18px color-mix(in srgb,var(--c-accent,#e8a33d) 32%,transparent);border-color:transparent}' +
      '.c46 .c46-head button[data-c46="logout"]{min-height:36px;padding:7px 14px;font-size:13px;background:transparent;box-shadow:none}' +
      '.c46 input:focus,.c46 textarea:focus,.c46 select:focus{outline:none;border-color:var(--c-accent,#e8a33d);box-shadow:0 0 0 3px color-mix(in srgb,var(--c-accent,#e8a33d) 25%,transparent)}' +
      '.c46 input,.c46 select{min-height:46px}.c46 input[type=checkbox]{min-height:0;width:20px;height:20px;accent-color:var(--c-accent,#e8a33d);vertical-align:middle;margin-right:8px}.c46 input[type=color]{padding:4px;height:46px}' +
      '.c46-card{box-shadow:0 8px 24px rgba(0,0,0,.14)}' +
      '.c46-acc.c46-sub{margin:12px 0 4px;border-style:dashed;background:transparent}.c46-acc.c46-sub>summary{font-size:14px;padding:12px 14px}.c46-acc.c46-sub>summary::before{content:"＋";color:var(--c-accent,#e8a33d);font-weight:800}.c46-acc.c46-sub[open]>summary::before{content:"－"}.c46-acc.c46-sub>summary::after{content:none}' +
      ':root[data-dashboard-layout="minimal"] .c46-tabs button,:root[data-dashboard-layout="orders"] .c46-tabs button,:root[data-dashboard-layout="rail"] .c46-tabs button,:root[data-dashboard-layout="elegant"] .c46-tabs button,:root[data-dashboard-layout="compact"] .c46-tabs button{box-shadow:none}' +
      ':root[data-c46-clair="1"] .c46 button,:root[data-c46-clair="1"] .c46-card{box-shadow:0 2px 10px rgba(0,0,0,.06)}' +
      '.c46-ico-perso{display:block;width:1.35em;height:1.35em;object-fit:contain;border-radius:22%}.c46 .c46-gico .c46-ico-perso{width:38px;height:38px}' +
      '.c46-acc{border:1px solid var(--c-bordure,#443a31);border-radius:14px;margin:10px 0;background:rgba(255,255,255,.02)}.c46-acc>summary{cursor:pointer;padding:15px 16px;font-weight:700;font-size:16px;list-style:none;display:flex;gap:10px;align-items:center}.c46-acc>summary::-webkit-details-marker{display:none}.c46-acc>summary::after{content:"▾";margin-left:auto;color:var(--c-accent,#e8a33d);transition:transform .15s}.c46-acc[open]>summary::after{transform:rotate(180deg)}.c46-acc[open]>summary{border-bottom:1px solid var(--c-bordure,#443a31)}.c46-acc-body{padding:4px 16px 16px}' +
      /* V179 : écrans du commerçant sur téléphone — navigation sur une ligne, cartes produits et commandes sans débordement. */
      '@media(max-width:700px){' +
        ':root:not([data-dashboard-layout="rail"]):not([data-dashboard-layout="orders"]):not([data-dashboard-layout="compact"]):not([data-dashboard-layout="tiles"]):not([data-console]) .c46-tabs{' +
          'flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin:14px -12px 10px;padding:2px 12px 6px;scroll-padding-inline:12px}' +
        ':root:not([data-dashboard-layout="rail"]):not([data-dashboard-layout="orders"]):not([data-dashboard-layout="compact"]):not([data-dashboard-layout="tiles"]):not([data-console]) .c46-tabs::-webkit-scrollbar{display:none}' +
        ':root:not([data-dashboard-layout="rail"]):not([data-dashboard-layout="orders"]):not([data-dashboard-layout="compact"]):not([data-dashboard-layout="tiles"]):not([data-console]) .c46-tabs button{flex:0 0 auto;white-space:nowrap}' +
      '}' +
      '.c46 .c46-prod-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 10px 10px}' +
      '.c46 .c46-prod-actions button{width:100%;min-width:0;min-height:38px;padding:0;display:grid;place-items:center;border-radius:10px;box-shadow:none}' +
      '.c46 .c46-prod-actions .c46-primary{grid-column:1/-1;font-size:14px;font-weight:700}' +
      '.c46-otop{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}.c46-otop>div{min-width:0}' +
      '.c46-otop b{display:block;font-size:13px;letter-spacing:.01em;opacity:.8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '.c46-otop small{display:block;font-size:12.5px;opacity:.7}.c46-omid span{font-size:16px;font-weight:700}' +
      '.c46 .c46-oact button{min-height:44px;padding:8px 12px;border-radius:12px;font-size:15px;font-weight:700;line-height:1.2;box-shadow:none;display:flex;align-items:center;justify-content:center;text-align:center}' +
      '.c46 .c46-oact button:last-child{flex:0 0 auto;min-width:96px}' +
      '.c46-vide{display:grid;justify-items:center;gap:6px;text-align:center;padding:28px 18px}.c46-vide span{font-size:30px}.c46-vide b{font-size:16px}.c46-vide p{margin:0;max-width:340px}' +
      /* V178 : lignes de commande et raccourcis du tableau de bord. */
      '.c46-cmd{display:grid;gap:6px;padding:14px 0;border-bottom:1px solid var(--c46-bord,#443a31)}.c46-cmd:last-child{border-bottom:0;padding-bottom:4px}' +
      '.c46-cmd__haut,.c46-cmd__bas{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}' +
      '.c46-cmd__client{font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.c46-cmd__total{font-size:16px;flex:none}' +
      '.c46-cmd__ref{font-size:12.5px;opacity:.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;font-variant-numeric:tabular-nums}' +
      '.c46-pastille{flex:none;display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;border-radius:99px;font-size:12.5px;font-weight:700;' +
        'color:var(--p);background:color-mix(in srgb,var(--p) 16%,transparent);border:1px solid color-mix(in srgb,var(--p) 35%,transparent)}' +
      '.c46-pastille::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--p)}' +
      '.c46 .c46-cmd__action{margin-top:4px}.c46 .c46-cmd__action button{width:100%;min-height:44px;padding:10px 14px;border-radius:12px;font-size:15px;font-weight:700;box-shadow:none}' +
      '@media(min-width:700px){.c46-cmd{grid-template-columns:1fr auto;column-gap:16px;align-items:center}.c46-cmd__haut,.c46-cmd__bas{grid-column:1}.c46-cmd__action{grid-column:2;grid-row:1/3;margin:0}.c46 .c46-cmd__action button{width:auto}}' +
      '.c46-raccourcis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}' +
      '.c46 .c46-raccourcis button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:78px;padding:12px 6px;border-radius:14px;font-size:14px;font-weight:700;line-height:1.2;text-align:center}' +
      '.c46-raccourcis button span{font-size:22px;line-height:1}' +
      '.c46-accueil-intro{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:12px;padding:20px}' +
      '.c46-accueil-intro h2{margin:4px 0 6px;font-size:clamp(20px,3vw,26px)}.c46-accueil-intro p{margin:4px 0}.c46-accueil-kicker{font-size:10px;font-weight:800;letter-spacing:.13em;color:var(--c-accent,#e8a33d)}.c46-accueil-action{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:10px 16px}.c46-accueil-action span{font-size:20px}' +
      '.c46-form-section{margin:18px 0 0;padding:16px;border:1px solid var(--c-bordure,#443a31);border-radius:14px;background:color-mix(in srgb,var(--c-carte2,#211c18) 45%,transparent)}.c46-form-section>h3{margin:0 0 6px;font-size:16px}.c46-form-section>.c46-muted{margin:0 0 10px;line-height:1.45}' +
      '@media(max-width:600px){.c46-form-section{padding:12px;margin-top:12px}}' +
      '@media(max-width:600px){.c46-accueil-intro{align-items:stretch;flex-direction:column;gap:10px;padding:16px}.c46-accueil-action{width:100%}}' +
      /* Réglages regroupés en 4 familles : moins de rubriques à faire défiler. */
      '.c46-groupe{margin:12px 0;border-width:1.5px}.c46-groupe>summary{padding:18px 16px;font-size:18px}.c46-groupe>summary .c46-gico{font-size:24px}' +
      '.c46-groupe>summary .c46-gtxt{display:flex;flex-direction:column;gap:3px;min-width:0}.c46-groupe>summary small{font-size:13.5px;font-weight:500;opacity:.72;line-height:1.35}' +
      '.c46-groupe>.c46-acc-body{padding:0 8px 10px}.c46-groupe .c46-acc:not(.c46-sub){margin:8px 0}' +
      '.c46-sticky{position:sticky;bottom:0;padding:12px 0;background:linear-gradient(to top,var(--c-fond,#0b0a09) 70%,transparent);z-index:5}' +
      '@media(max-width:600px){.c46{margin:8px;padding:15px}.c46 th,.c46 td{padding:8px 5px;font-size:12px}}' +
      /* V178 : téléphone — moins de cadres imbriqués, plus de largeur utile pour le contenu. */
      '@media(max-width:600px){.c46{margin:0;padding:12px;border-radius:0;border-left:0;border-right:0}.c46-card{padding:14px}.c46-acc>summary{padding:13px 12px}.c46-acc-body{padding:4px 12px 14px}.c46-groupe>.c46-acc-body{padding:0 0 6px}.c46-groupe .c46-acc{margin:8px 0}.c46-groupe>summary{padding:14px 12px;gap:10px}.c46-groupe>summary .c46-gico{font-size:21px}.c46-groupe>summary small{font-size:13px}:root[data-dashboard-layout="rail"] .c46{padding-left:64px}:root[data-dashboard-layout="rail"] .c46-tabs{width:54px;padding:12px 4px}:root[data-dashboard-layout="rail"] .c46-tabs .c46-lab{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}:root[data-dashboard-layout="rail"] .c46-tabs .c46-ico{font-size:22px}}' +
      '/* V256 : barre du bas et feuille « Plus » (mobile) — styles autonomes, limités à ces deux éléments. */.c46-barre,.c46-plus{display:none}@media(max-width:700px){:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) .c46-tabs{display:none}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) .c46{padding-bottom:calc(88px + env(safe-area-inset-bottom,0px))}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) .c46 .c46-barre{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:60;box-sizing:border-box;gap:2px;margin:0;padding:6px 6px calc(8px + env(safe-area-inset-bottom,0px));background:var(--c-carte,#171310);border-top:1px solid var(--c-bordure,#443a31)}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) .c46 .c46-barre>button{position:relative;flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px;margin:0;padding:6px 4px;border:0;border-radius:12px;background:transparent;color:var(--c-doux,#b8aea4);font-size:11px;font-weight:600;line-height:1.2}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) .c46 .c46-barre>button.active{background:color-mix(in srgb,var(--c-accent,#d7a86e) 18%,transparent);color:var(--c-accent,#d7a86e)}.c46 .c46-barre__ico{font-size:21px;line-height:1}.c46 .c46-barre__badge{position:absolute;top:1px;left:calc(50% + 6px);min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:99px;background:var(--c-accent,#d7a86e);color:var(--c-accent-texte,#21170f);font-size:10px;font-weight:800;line-height:16px;text-align:center}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) .c46 .c46-plus:not([hidden]){display:block;position:fixed;top:0;right:0;bottom:0;left:0;z-index:70}.c46 .c46-plus__fond{position:absolute;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.55)}.c46 .c46-plus__feuille{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;max-height:82vh;max-height:82dvh;overflow-y:auto;overscroll-behavior:contain;padding:16px 14px calc(16px + env(safe-area-inset-bottom,0px));background:var(--c-carte,#1d1915);border-top:1px solid var(--c-bordure,#443a31);border-radius:20px 20px 0 0}.c46 .c46-plus__feuille>p{margin:0 0 6px}.c46 .c46-plus__feuille>button,.c46 .c46-plus__feuille>a{display:grid!important;grid-template-columns:32px minmax(0,1fr)!important;align-items:center;gap:0 12px;box-sizing:border-box;width:100%!important;min-height:0!important;margin:0;padding:13px 6px!important;border:0!important;border-bottom:1px solid var(--c-bordure,#443a31)!important;border-radius:0!important;background:transparent!important;color:var(--c-texte,#fff)!important;font:inherit;font-size:15px!important;font-weight:600!important;text-align:left;text-decoration:none}.c46 .c46-plus__feuille>button.active{color:var(--c-accent,#d7a86e)!important}.c46 .c46-plus__feuille>button>span:first-child,.c46 .c46-plus__feuille>a>span{width:auto!important;font-size:20px!important;line-height:1;text-align:center!important}.c46 .c46-plus__feuille>button>span:last-child{display:block;width:auto!important;min-width:0;overflow-wrap:anywhere;font-size:15px!important;text-align:left!important}.c46 .c46-plus__feuille small{display:block;margin-top:2px;font-size:12.5px;font-weight:400;line-height:1.35;color:var(--c-doux,#b8aea4)}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) #c46-toast{bottom:calc(92px + env(safe-area-inset-bottom,0px))}:root:not([data-dashboard-layout=\"rail\"]):not([data-dashboard-layout=\"orders\"]):not([data-dashboard-layout=\"compact\"]):not([data-dashboard-layout=\"tiles\"]):not([data-console]) #c46-prevenir-flottant{bottom:calc(92px + env(safe-area-inset-bottom,0px))}}' +
      '</style>';
  }
  function renderLogin(errorText, okText) {
    root.innerHTML =
      '<section class="c46 c46-login">' +
        '<p class="c46-kicker">ESPACE COMMERÇANT</p>' +
        '<h1>Connexion à votre boutique</h1>' +
        (tenant.localDemo
          ? '<p class="c46-message" data-type="info">Démonstration : e-mail au choix, mot de passe <b>shoptavitrine</b>. Tout reste sur cet appareil.</p>'
          : '<p class="c46-muted">Connectez-vous avec l’e-mail qui a été associé à cette boutique.</p>') +
        (errorText ? '<p class="c46-message" data-type="error">' + escapeHtml(errorText) + '</p>' : '') +
        (okText ? '<p class="c46-message" data-type="success">' + escapeHtml(okText) + '</p>' : '') +
        '<form id="c46-login"><label for="c46-email">Adresse e-mail</label><input id="c46-email" type="email" autocomplete="username" required>' +
        '<label for="c46-password">Mot de passe</label><input id="c46-password" type="password" autocomplete="current-password" required>' +
        '<div class="c46-actions"><button class="c46-primary" type="submit">Se connecter</button></div>' +
        '<p class="c46-foot"><a href="#" id="c46-forgot" style="color:var(--c-accent,#d7a86e)">Mot de passe oublié ?</a></p></form>' +
      '</section>' + styleTag();
    if (tenant.localDemo) { var em = document.getElementById("c46-email"); if (em && !em.value) em.value = "demo@shoptavitrine.fr"; }
    document.getElementById("c46-forgot").addEventListener("click", function (event) {
      event.preventDefault();
      renderForgot("", document.getElementById("c46-email").value.trim());
    });
    document.getElementById("c46-login").addEventListener("submit", function (event) {
      event.preventDefault();
      var email = document.getElementById("c46-email").value.trim();
      var password = document.getElementById("c46-password").value;
      var button = this.querySelector("button[type=submit]");
      button.disabled = true;
      button.textContent = "Connexion…";
      authRequest(email, password).then(acceptPendingInvitations).then(loadAll).catch(function (error) {
        if (state.token) {
          shell('<div class="c46-empty">Vous êtes connecté, mais votre espace n’est pas encore accessible. Réessayez dans un instant.</div>');
          message(error.message, "error");
        } else {
          renderLogin(error.message);
        }
      });
    });
  }
  function renderForgot(info, email) {
    root.innerHTML =
      '<section class="c46 c46-login">' +
        '<p class="c46-kicker">ESPACE COMMERÇANT</p>' +
        '<h1>Mot de passe oublié</h1>' +
        '<p class="c46-muted">Saisissez l’adresse e-mail de votre compte. Vous recevrez un lien pour choisir un nouveau mot de passe.</p>' +
        (info ? '<p class="c46-message" data-type="' + escapeHtml(info.type) + '">' + escapeHtml(info.text) + '</p>' : '') +
        '<form id="c46-forgot-form"><label for="c46-fe">Adresse e-mail</label><input id="c46-fe" type="email" autocomplete="username" required value="' + escapeHtml(email || "") + '">' +
        '<div class="c46-actions"><button class="c46-primary" type="submit">Envoyer le lien</button>' +
        '<button type="button" class="c46-secondary" id="c46-back">Retour à la connexion</button></div></form>' +
      '</section>' + styleTag();
    document.getElementById("c46-back").addEventListener("click", function () { renderLogin(""); });
    document.getElementById("c46-forgot-form").addEventListener("submit", function (event) {
      event.preventDefault();
      var value = document.getElementById("c46-fe").value.trim();
      var button = this.querySelector("button[type=submit]");
      button.disabled = true;
      button.textContent = "Envoi…";
      sendRecovery(value).then(function () {
        renderForgot({ type: "success", text: "Si un compte existe pour cette adresse, un e-mail vient d’être envoyé. Pensez à vérifier vos courriers indésirables." }, value);
      }).catch(function (error) {
        renderForgot({ type: "error", text: error.message }, value);
      });
    });
  }
  function renderReset(token, errorText) {
    root.innerHTML =
      '<section class="c46 c46-login">' +
        '<p class="c46-kicker">ESPACE COMMERÇANT</p>' +
        '<h1>Nouveau mot de passe</h1>' +
        '<p class="c46-muted">Choisissez un mot de passe d’au moins 8 caractères.</p>' +
        (errorText ? '<p class="c46-message" data-type="error">' + escapeHtml(errorText) + '</p>' : '') +
        '<form id="c46-reset-form"><label for="c46-np">Nouveau mot de passe</label><input id="c46-np" type="password" autocomplete="new-password" minlength="8" required>' +
        '<label for="c46-np2">Confirmer le mot de passe</label><input id="c46-np2" type="password" autocomplete="new-password" minlength="8" required>' +
        '<div class="c46-actions"><button class="c46-primary" type="submit">Enregistrer</button></div></form>' +
      '</section>' + styleTag();
    document.getElementById("c46-reset-form").addEventListener("submit", function (event) {
      event.preventDefault();
      var a = document.getElementById("c46-np").value;
      var b = document.getElementById("c46-np2").value;
      if (a !== b) { renderReset(token, "Les deux mots de passe ne sont pas identiques."); return; }
      if (a.length < 8) { renderReset(token, "Le mot de passe doit contenir au moins 8 caractères."); return; }
      var button = this.querySelector("button[type=submit]");
      button.disabled = true;
      button.textContent = "Enregistrement…";
      updatePassword(token, a).then(function () {
        renderLogin("", "Mot de passe enregistré. Vous pouvez maintenant vous connecter.");
      }).catch(function (error) { renderReset(token, error.message); });
    });
  }
  /* V182 : pictogramme de canal (module icones-canaux.js), avec repli silencieux s'il manque. */
  function icoCanal(nom) { return window.STVIcones ? window.STVIcones.pastille(nom) : ""; }
  function mediaCall(action, fields, file) {
    var form = new FormData();
    form.append("slug", tenant.slug);
    form.append("action", action);
    Object.keys(fields || {}).forEach(function (key) { form.append(key, fields[key]); });
    if (file) form.append("file", file, file.name);
    return fetch(apiBase() + "/functions/v1/tenant-media-api", {
      method: "POST",
      headers: { apikey: cfg.centralPublishableKey || "", Authorization: "Bearer " + state.token },
      body: form
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.error || "Envoi du média impossible (" + response.status + ").");
        return data;
      });
    });
  }
  /* V181 : photos de téléphone réduites dans le navigateur (2000 px, JPEG) avant l'envoi :
     une photo de 4, 8 ou 12 Mo passe sans que le commerçant ait à la retoucher. */
  var PHOTO_MAX_OCTETS = 8 * 1024 * 1024, VIDEO_MAX_OCTETS = 50 * 1024 * 1024, PHOTO_COTE_MAX = 2000;
  var TYPES_PHOTO_DIRECTS = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
  function preparerPhoto(file) {
    var type = String(file.type || "").toLowerCase();
    /* Les GIF animés et les petites photos dans un format accepté partent tels quels. */
    if (type === "image/gif" || (TYPES_PHOTO_DIRECTS.indexOf(type) >= 0 && file.size <= 1.5 * 1024 * 1024)) return Promise.resolve(file);
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, PHOTO_COTE_MAX / Math.max(w, h));
          var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (blob) {
            URL.revokeObjectURL(url);
            if (!blob) { ko(new Error("Cette photo n’a pas pu être préparée. Essayez une photo JPEG ou PNG.")); return; }
            if (TYPES_PHOTO_DIRECTS.indexOf(type) >= 0 && blob.size >= file.size) { ok(file); return; }
            var nom = String(file.name || "photo").replace(/\.[a-z0-9]+$/i, "") + ".jpg";
            try { ok(new File([blob], nom, { type: "image/jpeg" })); } catch (_) { blob.name = nom; ok(blob); }
          }, "image/jpeg", 0.85);
        } catch (e) { URL.revokeObjectURL(url); ko(new Error("Cette photo n’a pas pu être préparée. Essayez une photo JPEG ou PNG.")); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("Format de photo non lu par ce navigateur. Choisissez une photo JPEG ou PNG.")); };
      img.src = url;
    });
  }
  /* V181 : la vidéo part directement vers le stockage de la boutique (jusqu'à 50 Mo). */
  function envoyerVideo(fields, file) {
    var champs = Object.assign({}, fields, { type: file.type || "", size: String(file.size), name: file.name || "video" });
    return mediaCall("sign", champs).then(function (r) {
      if (!r || !r.upload || !r.upload.url || !r.media) throw new Error("Envoi de la vidéo impossible. Réessayez.");
      var form = new FormData();
      form.append("cacheControl", "31536000");
      form.append("", file, file.name || "video");
      return fetch(r.upload.url, { method: "PUT", headers: { "x-upsert": "false" }, body: form }).then(function (response) {
        if (response.ok) return r;
        if (response.status === 413) throw new Error("Vidéo trop lourde : 50 Mo maximum.");
        throw new Error("Envoi de la vidéo interrompu (" + response.status + "). Vérifiez votre connexion et réessayez.");
      });
    });
  }
  function envoyerMedia(fields, file) {
    var estVideo = /^video\//i.test(file.type || "");
    if (estVideo) return envoyerVideo(fields, file);
    return preparerPhoto(file).then(function (pret) {
      if (pret.size > PHOTO_MAX_OCTETS) throw new Error("Photo trop lourde, même après réduction : 8 Mo maximum.");
      return mediaCall("upload", fields, pret);
    });
  }
  function mediaCards(items, scope, productId) {
    return (Array.isArray(items) ? items : []).map(function (m, index) {
      if (!m || !m.url || !m.path) return "";
      var preview = m.type === "video"
        ? '<video controls preload="metadata" src="' + escapeHtml(m.url) + '"></video>'
        : '<img loading="lazy" src="' + escapeHtml(m.url) + '" alt="Visuel ' + (index + 1) + '">';
      return '<div class="c46-media-item">' + preview + '<div><small>' + (m.type === "video" ? "Vidéo" : "Photo") + ' · ' + escapeHtml(m.name || "Média") + '</small>' +
        '<button type="button" data-c46="remove-media" data-scope="' + scope + '" data-id="' + escapeHtml(productId || "") + '" data-path="' + escapeHtml(m.path) + '" aria-label="Retirer ' + escapeHtml(m.name || (m.type === "video" ? "la vidéo" : "la photo")) + '">Retirer</button></div></div>';
    }).join("");
  }
  function saveProductMedia(productId, nextMedia) {
    var product = state.products.find(function (p) { return p.id === productId; });
    if (!product) throw new Error("Enregistrez d'abord la fiche produit avant de retirer un média.");
    var content = product.contenu && typeof product.contenu === "object" ? Object.assign({}, product.contenu) : {};
    content.media_gallery = nextMedia;
    return call("products", "save", { id: product.id, data: Object.assign({}, product, { contenu: content }) })
      .then(function () { return loadAll(); });
  }

  var VARIANTES_COURANTES = [
    ["Tailles", ["XS", "S", "M", "L", "XL", "XXL", "Taille unique"]],
    ["Contenance", ["25 cl", "33 cl", "50 cl", "75 cl", "1 L", "1,5 L", "2 L"]],
    ["Poids", ["100 g", "250 g", "500 g", "1 kg", "2 kg", "5 kg"]],
    ["Quantité / lot", ["À l’unité", "Lot de 2", "Lot de 3", "Lot de 6", "Lot de 12", "Boîte de 24"]],
    ["Portion", ["Petite", "Moyenne", "Grande", "Familiale"]],
    ["Format", ["Mini", "Standard", "Maxi", "Pack économique"]]
  ];
  /* Variantes déjà utilisées dans les produits de cette boutique (nom + prix), sans doublon. */
  function variantesPropres() {
    var vues = Object.create(null), out = [];
    (state.products || []).forEach(function (p) {
      var o = p && p.contenu && Array.isArray(p.contenu.options) ? p.contenu.options : [];
      o.forEach(function (v) {
        var nom = v && String(v.nom || "").trim();
        if (!nom || vues[nom.toLowerCase()]) return;
        vues[nom.toLowerCase()] = true;
        out.push({ nom: nom, prix: v.prix });
      });
    });
    return out;
  }
  function selecteurVariantes() {
    var propres = variantesPropres();
    var html = '<label for="c46-opt-pick">Choisir dans la liste</label><select id="c46-opt-pick"><option value="">Choisir une variante courante…</option>';
    if (propres.length) {
      html += '<optgroup label="Vos variantes">' + propres.map(function (v, i) {
        return '<option value="p:' + i + '">' + escapeHtml(v.nom) + '</option>';
      }).join("") + '</optgroup>';
    }
    VARIANTES_COURANTES.forEach(function (g, gi) {
      html += '<optgroup label="' + escapeHtml(g[0]) + '">' + g[1].map(function (nom, i) {
        return '<option value="s:' + gi + ':' + i + '">' + escapeHtml(nom) + '</option>';
      }).join("") + '</optgroup>';
    });
    return html + '</select><p class="c46-muted">Vous ne trouvez pas la vôtre ? Utilisez « Ajouter une variante » pour la saisir librement.</p>';
  }
  /* V239 : photos du produit en cours d'édition (déjà enregistrées + ajoutées pas encore enregistrées). */
  function photosEdition() {
    var id = state && state.editingProductId ? state.editingProductId : "";
    var p = id ? (state.products.find(function (x) { return x.id === id; }) || null) : null;
    var g = p && p.contenu && Array.isArray(p.contenu.media_gallery) ? p.contenu.media_gallery : [];
    return g.concat(state.pendingProductMedia[id] || []).filter(function (m) { return m && m.type !== "video" && typeof m.path === "string" && m.path; });
  }
  /* Liste « Photo de cette variante » : aucune, ou l'une des photos du produit (repérée par son chemin de stockage). */
  function optionsPhotosHtml(optionId, choisi) {
    var photos = photosEdition();
    if (!choisi && optionId) {
      var lie = photos.filter(function (m) { return m.option === optionId; })[0];
      if (lie) choisi = lie.path;
    }
    return '<option value="">Aucune photo liée</option>' + photos.map(function (m, i) {
      return '<option value="' + escapeHtml(m.path) + '"' + (m.path === choisi ? " selected" : "") + '>Photo ' + (i + 1) + (m.name ? " · " + escapeHtml(String(m.name).slice(0, 28)) : "") + '</option>';
    }).join("");
  }
  function optionRowHtml(o) {
    o = o && typeof o === "object" ? o : {};
    var stockOptions = state && state.editingProductId ? (state.products.find(function (p) { return p.id === state.editingProductId; }) || {}).stock : null;
    var qStock = stockOptions && stockOptions.options && stockOptions.options[o.id] !== undefined ? stockOptions.options[o.id] : "";
    return '<div class="c46-option-row" data-id="' + escapeHtml(o.id || "") + '" style="display:grid;grid-template-columns:minmax(0,1fr) 100px 92px auto;gap:8px;align-items:end;margin:8px 0">' +
      '<div><label>Choix</label><input class="c46-opt-nom" maxlength="100" placeholder="ex. M, Rouge, 500 g" value="' + escapeHtml(o.nom || "") + '"></div>' +
      '<div><label>Prix (€)</label><input class="c46-opt-prix" inputmode="decimal" placeholder="0,00" value="' + (o.prix === undefined || o.prix === null || o.prix === "" ? "" : escapeHtml(String(o.prix).replace(".", ","))) + '"></div>' +
      '<div><label>Stock</label><input class="c46-opt-stock" type="number" min="0" max="10000000" step="1" inputmode="numeric" placeholder="Illimité" value="' + escapeHtml(qStock === "" ? "" : String(qStock)) + '"></div>' +
      '<button type="button" data-c46="remove-option" aria-label="Retirer cette variante">✕</button>' +
      '<div style="grid-column:1/-1"><label>Photo de cette variante (ex. la photo de la couleur)</label><select class="c46-opt-photo">' + optionsPhotosHtml(o.id, o.photo) + '</select></div></div>';
  }
  function slugVariante(texte) {
    var base = String(texte || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    return base || "variante";
  }
  /* Lit les lignes de variantes du formulaire. Les identifiants existants sont conservés
     (les commandes passées y font référence) ; les nouveaux sont créés à partir du nom. */
  var photosChoisies = Object.create(null);
  function lireVariantes() {
    var rows = Array.prototype.slice.call(document.querySelectorAll("#c46-options-list .c46-option-row"));
    var used = Object.create(null);
    rows.forEach(function (row) { var id = row.getAttribute("data-id"); if (id) used[id] = true; });
    var out = [];
    photosChoisies = Object.create(null);
    rows.forEach(function (row, index) {
      var nom = row.querySelector(".c46-opt-nom").value.trim();
      var brut = row.querySelector(".c46-opt-prix").value.trim().replace(",", ".");
      if (!nom && !brut) return;
      if (!nom) throw new Error("Variante " + (index + 1) + " : le nom est obligatoire.");
      var prix = Number(brut);
      if (brut === "" || !Number.isFinite(prix) || prix < 0 || prix > 10000000 || Math.round(prix * 100) !== prix * 100) {
        throw new Error("Variante « " + nom + " » : indiquez un prix valide (2 décimales maximum).");
      }
      var id = row.getAttribute("data-id");
      if (!id) {
        var base = slugVariante(nom), n = 1;
        id = base;
        while (used[id]) { n += 1; id = base + "-" + n; }
        used[id] = true;
      }
      out.push({ id: id, nom: nom, prix: prix });
      var selPhoto = row.querySelector(".c46-opt-photo");
      photosChoisies[id] = selPhoto && selPhoto.value ? selPhoto.value : "";
    });
    if (out.length > 100) throw new Error("100 variantes maximum par produit.");
    return out;
  }
  function idUnique(nom, existants) {
    var base = slugVariante(nom) || "element", id = base, n = 1;
    while (existants.indexOf(id) >= 0) { n += 1; id = base + "-" + n; }
    return id;
  }
  function premiereImage(p) {
    var g = p && p.contenu && Array.isArray(p.contenu.media_gallery) ? p.contenu.media_gallery : [];
    for (var i = 0; i < g.length; i++) if (g[i] && g[i].url && g[i].type !== "video") return g[i].url;
    return "";
  }
  /* V181 : suppression de tout le catalogue, produit par produit (mêmes contrôles serveur qu'une suppression unique). */
  function viderCatalogue(bouton) {
    var produits = state.products.slice(), avecCats = !!(document.getElementById("c46-vider-cats") || {}).checked;
    var cats = avecCats ? state.categories.slice() : [];
    if (!produits.length && !cats.length) { message("Le catalogue est déjà vide.", "info"); return; }
    var mot = window.prompt("Pour confirmer, écrivez VIDER.\n" + produits.length + " produit(s)" + (cats.length ? " et " + cats.length + " catégorie(s)" : "") + " seront supprimés définitivement.");
    if (mot === null) return;
    if (String(mot).trim().toUpperCase() !== "VIDER") { message("Rien n’a été supprimé : il fallait écrire VIDER.", "info"); return; }
    bouton.disabled = true;
    var chemins = [];
    var faits = 0, echecs = 0, total = produits.length + cats.length;
    function file(liste, ressource) {
      var i = 0;
      function suivant() {
        if (i >= liste.length) return Promise.resolve();
        var item = liste[i++];
        return call(ressource, "delete", { id: item.id })
          .then(function () {
            faits++;
            /* Ne supprimer les médias que si le produit correspondant a réellement été supprimé. */
            if (ressource === "products") {
              var galerie = item.contenu && Array.isArray(item.contenu.media_gallery) ? item.contenu.media_gallery : [];
              galerie.forEach(function (m) { if (m && m.path) chemins.push(m.path); });
            }
          }, function () { echecs++; })
          .then(function () { message("Suppression… " + (faits + echecs) + " / " + total); return suivant(); });
      }
      /* Quatre suppressions à la fois : rapide sans surcharger le serveur. */
      return Promise.all([suivant(), suivant(), suivant(), suivant()]);
    }
    file(produits, "products")
      .then(function () { return file(cats, "categories"); })
      .then(function () {
        /* Les photos des produits supprimés sont retirées du stockage, sans bloquer si l'une échoue. */
        return Promise.all(chemins.map(function (c) { return mediaCall("delete", { path: c }).catch(function () {}); }));
      })
      .then(function () { state.editingProductId = ""; return loadAll(); })
      .then(function () {
        if (echecs) message(faits + " élément(s) supprimé(s), " + echecs + " non supprimé(s). Réessayez pour terminer.", "error");
        else message("Catalogue vidé : " + faits + " élément(s) supprimé(s).", "success");
      })
      .catch(function (e) { message(e.message, "error"); })
      .finally(function () { bouton.disabled = false; });
  }
  function categorieDe(id) { return state.categories.find(function (c) { return c.id === id; }) || null; }
  function modeleStreetwearActif() { var inf = (state.settings && state.settings.infos) || {}; return inf.template_id === "c69-51" || /^c69-(11[1-9]|12[0-9]|130)$/.test(String(inf.template_id || "")); }
  function productsView() {
    var editing = state.products.find(function (p) { return p.id === state.editingProductId; }) || null;
    var content = editing && editing.contenu && typeof editing.contenu === "object" ? editing.contenu : {};
    var options = Array.isArray(content.options) ? content.options : [];
    var currentMedia = (Array.isArray(content.media_gallery) ? content.media_gallery : []).concat(state.pendingProductMedia[(editing && editing.id) || ""] || []);
    var produitsActifs = state.products.filter(function (p) { return p.actif; }).length;
    var produitsMasques = state.products.length - produitsActifs;
    var cartes = state.products.map(function (p) {
      var img = premiereImage(p), cat = categorieDe(p.rayon);
      return '<div class="c46-prod' + (p.actif ? "" : " off") + '">' +
        '<div class="c46-prod-img">' + (img ? '<img loading="lazy" src="' + escapeHtml(img) + '" alt="">' : '<span>' + escapeHtml((cat && cat.emoji) || "🛍️") + '</span>') +
        (p.actif ? "" : '<em class="c46-prod-badge">Masqué</em>') + '</div>' +
        '<div class="c46-prod-body"><small>' + escapeHtml(cat ? cat.nom : "Sans catégorie") + '</small><b>' + escapeHtml(p.nom) + '</b><span class="c46-prod-prix">' + euros(p.prix) +
          (p.contenu && p.contenu.rdv && p.contenu.rdv.actif === true ? ' · 📅 ' + escapeHtml(libDuree(p.contenu.rdv.duree)) : '') + '</span></div>' +
        '<div class="c46-prod-actions"><button class="c46-primary" data-c46="edit-product" data-id="' + escapeHtml(p.id) + '">Modifier</button>' +
        '<button data-c46="toggle-product" data-id="' + escapeHtml(p.id) + '" data-active="' + (!p.actif) + '" title="' + (p.actif ? "Masquer aux clients" : "Afficher aux clients") + '" aria-label="' + (p.actif ? "Masquer " : "Afficher ") + escapeHtml(p.nom) + '">' + (p.actif ? "🙈" : "👁️") + '</button>' +
        '<button data-c46="delete-product" data-id="' + escapeHtml(p.id) + '" title="Supprimer" aria-label="Supprimer ' + escapeHtml(p.nom) + '">🗑️</button></div></div>';
    }).join("");
    var catOptions = [["divers", "Sans catégorie"]].concat(state.categories.map(function (c) { return [c.id, ((c.emoji ? c.emoji + " " : "") + c.nom)]; }));
    var rayon = editing ? (editing.rayon || "divers") : (state.lastRayon || "divers");
    if (!catOptions.some(function (o) { return o[0] === rayon; })) catOptions.push([rayon, rayon]);
    var liste = '<div class="c46-card"><div class="c46-titre-ligne"><h2>Mes produits <small>(' + state.products.length + ')</small></h2>' +
      '<button class="c46-primary" data-c46="new-product">+ Ajouter un produit</button></div>' +
      '<p class="c46-muted">' + produitsActifs + ' visible' + (produitsActifs > 1 ? 's' : '') + ' dans votre boutique' + (produitsMasques ? ' · ' + produitsMasques + ' masqué' + (produitsMasques > 1 ? 's' : '') : '') + '.</p>' +
      (cartes ? '<div class="c46-prodgrid">' + cartes + '</div>' : '<div class="c46-empty">Aucun produit pour l’instant. Touchez « Ajouter un produit » pour créer le premier.</div>') +
      /* V181 : repartir de zéro en un geste (catalogue d'essai, changement d'activité…). */
      ((state.products.length || state.categories.length) ? '<details class="c46-vider"><summary>Vider le catalogue</summary>' +
        '<p class="c46-muted">Supprime d’un coup vos ' + state.products.length + ' produit' + (state.products.length > 1 ? 's' : '') + ' et leurs photos. Vos commandes, clients et réglages sont conservés. Cette action est définitive.</p>' +
        '<label class="c46-check"><input type="checkbox" id="c46-vider-cats"> Supprimer aussi les ' + state.categories.length + ' catégorie' + (state.categories.length > 1 ? 's' : '') + '</label>' +
        '<button type="button" class="c46-danger" data-c46="vider-catalogue">🗑️ Vider tout le catalogue</button></details>' : '') + '</div>';
    var form = '<div class="c46-card" id="c46-product-card"><h2>' + (editing ? 'Modifier « ' + escapeHtml(editing.nom) + ' »' : 'Nouveau produit') + '</h2><form id="c46-product">' +
      '<div class="c46-form-section"><h3>1. Informations essentielles</h3><p class="c46-muted">Commencez par le nom et le prix. Vous pourrez compléter la fiche ensuite.</p><div class="c46-live" data-live="produit" aria-label="Aperçu de la fiche produit"></div>' +
      '<input type="hidden" id="c46-pid" value="' + escapeHtml(editing ? editing.id : '') + '">' +
      '<label for="c46-pname">Nom du produit</label><input id="c46-pname" required maxlength="160" placeholder="ex. Café noisette" value="' + escapeHtml(editing ? editing.nom : '') + '">' +
      '<label for="c46-price">Prix (€)</label><input id="c46-price" type="number" inputmode="decimal" min="0" max="10000000" step="0.01" required placeholder="0,00" value="' + escapeHtml(editing ? editing.prix : '') + '">' +
      '<label for="c46-stock-qty">Stock global (facultatif)</label><input id="c46-stock-qty" type="number" min="0" max="10000000" step="1" inputmode="numeric" placeholder="Vide = stock non suivi" value="' + escapeHtml(editing && editing.stock && editing.stock.quantite !== undefined ? String(editing.stock.quantite) : '') + '"><p class="c46-muted">Pour gérer chaque taille ou variante séparément, indiquez le stock dans sa ligne. Une case vide signifie stock non suivi.</p>' +
      '<label for="c46-category">Catégorie</label><div class="c46-inline"><select id="c46-category">' + optionsListe(catOptions, rayon) + '</select><button type="button" data-tab="categories" title="Gérer les catégories">＋</button></div>' +
      '<label for="c46-description">Description</label><textarea id="c46-description" class="c46-texte" rows="3" placeholder="Ce qui rend ce produit unique…">' + escapeHtml(content.description || '') + '</textarea>' +
      '<label class="c46-switch"><input id="c46-nouveau" type="checkbox"' + (content.nouveau === true ? ' checked' : '') + '><span>Marquer comme nouveauté</span></label><p class="c46-muted">Affiche le badge « Nouveau » sur le produit. Avec les modèles Enseigne, les nouveautés passent en tête de l’accueil.</p>' +
      (modeleStreetwearActif() ? '<label for="c46-marque">Marque (facultatif)</label><input id="c46-marque" maxlength="40" placeholder="ex. Salomon" value="' + escapeHtml(content.marque || '') + '">' +
        '<label for="c46-arrivage">Date d’arrivage (produit à venir)</label><input id="c46-arrivage" type="date" value="' + escapeHtml(content.arrivage_date || '') + '"><p class="c46-muted">Avec une date à venir, le produit est annoncé (« Prochains arrivages », ou compte à rebours avec le modèle Drop) et n’est pas vendu avant ce jour. Vide = en vente tout de suite.</p>' : '') +
      champRdvProduit(content) +
      '</div><div class="c46-form-section"><h3>2. Photos et vidéos</h3><p class="c46-muted">La première photo sert de vignette. Les photos sont réduites automatiquement ; vidéo : 50 Mo maximum.</p>' +
      '<div class="c46-upload"><label class="c46-upload-btn" for="c46-product-media">📷 Ajouter des photos</label><input id="c46-product-media" class="c46-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif" multiple>' +
      '<label class="c46-upload-btn" for="c46-product-video">🎬 Ajouter une vidéo</label><input id="c46-product-video" class="c46-file" type="file" accept="video/mp4,video/webm,video/quicktime"></div>' +
      '<div class="c46-media-grid" id="c46-product-media-list">' + mediaCards(currentMedia, "product", editing ? editing.id : "") + '</div></div><div class="c46-form-section"><h3>3. Variantes (facultatif)</h3><p class="c46-muted">Choisissez le nom affiché au client : taille, quantité, couleur, pointure, etc. Chaque choix peut avoir son prix et son stock.</p>' +
      /* V295 : le nom de la variante n'est plus limité à la liste : « Autre » permet de l'écrire (Saveur, Arôme, Pierre…). */
      (function () {
        var LISTE_NOMS_VAR = [["Variante","Variante"],["Taille","Taille"],["Pointure","Pointure"],["Quantité","Quantité / lot"],["Contenance","Contenance"],["Poids","Poids"],["Couleur","Couleur"],["Modèle","Modèle"],["Parfum","Parfum"],["Format","Format"]];
        var actuel = String(content.options_label || "Variante").trim() || "Variante";
        var connu = LISTE_NOMS_VAR.some(function (o) { return o[0] === actuel; });
        return '<label for="c46-options-label">Nom de la variante</label><select id="c46-options-label">' +
          optionsListe(LISTE_NOMS_VAR.concat([["__autre", "Autre : je l’écris moi-même…"]]), connu ? actuel : "__autre") + '</select>' +
          '<div class="c46-var-perso" id="c46-var-perso"' + (connu ? ' hidden' : '') + '><label for="c46-options-label-perso">Votre nom de variante</label>' +
          '<input id="c46-options-label-perso" maxlength="40" autocomplete="off" placeholder="ex. Saveur, Arôme, Pierre, Longueur…" value="' + (connu ? '' : escapeHtml(actuel)) + '"></div>';
      })() +
      selecteurVariantes() +
      '<div id="c46-options-list">' + options.map(optionRowHtml).join("") + '</div>' +
      '<div class="c46-actions"><button type="button" class="c46-secondary" data-c46="add-option">+ Ajouter une variante</button></div></div>' +
      '<div class="c46-actions c46-sticky"><button class="c46-primary" type="submit">' + (editing ? 'Enregistrer les modifications' : 'Enregistrer le produit') + '</button>' +
      (editing ? ' <button type="button" data-c46="cancel-product-edit">Annuler</button>' : '') + '</div></form></div>';
    var visuels = '<details class="c46-acc" data-acc="Visuels du catalogue"' + (state.accOpen["Visuels du catalogue"] ? " open" : "") + '><summary><span>🖼️</span> Bannières du catalogue</summary><div class="c46-acc-body">' +
      '<p class="c46-muted">Photos ou vidéos affichées en bannière en haut de votre catalogue.</p>' +
      '<div class="c46-upload"><label class="c46-upload-btn" for="c46-catalog-media">📷 Ajouter des photos</label><input id="c46-catalog-media" class="c46-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif" multiple>' +
      '<label class="c46-upload-btn" for="c46-catalog-video">🎬 Ajouter une vidéo</label><input id="c46-catalog-video" class="c46-file" type="file" accept="video/mp4,video/webm,video/quicktime"></div>' +
      '<div class="c46-media-grid" id="c46-catalog-media-list">' + mediaCards(state.settings && state.settings.catalogue_medias, "catalog", "") + '</div></div></details>';
    return (editing ? form + liste : liste + form) + visuels;
  }
  var EMOJIS_CATEGORIES = ["☕", "🍵", "🥐", "🍰", "🍫", "🍕", "🍔", "🥗", "🍷", "🍺", "🥤", "🍎", "🥖", "🧀", "🌿", "💐", "👗", "👟", "💄", "💍", "🧴", "🎁", "📱", "💻", "🛋️", "⚽", "🧸", "📚", "🐾", "✨"];
  function categoriesView() {
    var cartes = state.categories.slice().sort(function (x, y) { return Number(x.position || 0) - Number(y.position || 0); }).map(function (c) {
      var n = state.products.filter(function (p) { return p.rayon === c.id; }).length;
      var ico = c.icon_url ? '<img class="c46-cat-emoji" src="' + escapeHtml(c.icon_url) + '" alt="">' : '<span class="c46-cat-emoji">' + escapeHtml(c.emoji || "🏷️") + '</span>';
      var bg = /^#[0-9a-f]{6}$/i.test(c.bg_color || "") ? c.bg_color : "#28221d";
      return '<div class="c46-catcard" style="background:' + bg + '">' + ico + '<div><b>' + escapeHtml(c.nom) + '</b><small>' + n + ' produit' + (n > 1 ? 's' : '') + '</small></div>' +
        '<button data-c46="edit-category" data-id="' + escapeHtml(c.id) + '" title="Modifier" aria-label="Modifier la catégorie ' + escapeHtml(c.nom) + '">✎</button><button data-c46="delete-category" data-id="' + escapeHtml(c.id) + '" title="Supprimer" aria-label="Supprimer la catégorie ' + escapeHtml(c.nom) + '">🗑️</button></div>';
    }).join("");
    return '<div class="c46-card"><h2>Mes catégories <small>(' + state.categories.length + ')</small></h2><p class="c46-muted">Organisez vos produits par rayon pour aider vos clients à trouver rapidement ce qu’ils cherchent. L’ordre défini ici est celui affiché dans votre boutique.</p>' +
      (cartes ? '<div class="c46-catgrid">' + cartes + '</div>' : '<div class="c46-empty">Aucune catégorie pour l’instant.</div>') + '</div>' +
      '<div class="c46-card"><h2>Ajouter une catégorie</h2><p class="c46-muted">Choisissez un nom simple, puis une icône pour la reconnaître facilement. Vous pourrez ensuite y rattacher vos produits.</p><form id="c46-category" class="c46-category-editor"><input type="hidden" id="c46-cid" value="">' +
      '<div class="c46-cat-section"><span class="c46-cat-step">01 · Identité</span><label for="c46-cname">Nom de la catégorie</label><input id="c46-cname" required maxlength="100" placeholder="ex. Boissons chaudes"></div>' +
      '<div class="c46-cat-section c46-icone-bloc"><span class="c46-cat-step">02 · Icône</span>' +
      /* V283 : choix de l’icône plus clair — aperçu en grand, dépôt de sa propre image en premier, puis les emojis. */
      '<div class="c46-icone-choix"><span class="c46-icone-apercu" id="c46-icone-apercu" aria-hidden="true">🏷️</span><div class="c46-icone-actions">' +
      '<input type="hidden" id="c46-cicon" value=""><div class="c46-upload"><label class="c46-upload-btn c46-icone-depot" for="c46-category-icon"><span class="c46-icone-depot__ico" aria-hidden="true">📷</span><span class="c46-icone-depot__txt"><b>Déposer mon image</b><small>Photo ou logo, depuis votre téléphone</small></span></label>' +
      '<input id="c46-category-icon" class="c46-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif"><button type="button" class="c46-upload-btn c46-icone-retirer" data-c46="category-icon-remove" hidden>Retirer l’image</button></div></div></div>' +
      '<div id="c46-category-icon-preview" class="c46-media-grid"></div>' +
      '<p class="c46-icone-ou"><span>ou choisissez un emoji</span></p>' +
      '<div class="c46-emojis">' + EMOJIS_CATEGORIES.map(function (e) { return '<button type="button" data-c46-emoji="' + e + '">' + e + '</button>'; }).join("") + '</div>' +
      /* V294 : le champ pour taper son propre emoji (caché par erreur en V283) est de retour, sous la grille. */
      '<div class="c46-emoji-perso"><label for="c46-cemoji">Votre emoji n’est pas dans la liste ? Tapez-le ici</label>' +
      '<input id="c46-cemoji" maxlength="8" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Touchez ici, puis le clavier emoji 🙂"></div></div>' +
      '<div class="c46-cat-section"><span class="c46-cat-step">03 · Couleur</span><label for="c46-cbg">Fond de la catégorie</label><div class="c46-cat-colors"><input id="c46-cbg" type="color" value="#28221d" aria-label="Choisir la couleur du fond"><span>Choisissez une couleur pour distinguer ce rayon.</span></div><div class="c46-cat-swatches" aria-label="Couleurs rapides">' + ["#28221d","#e5a84b","#203b5b","#386b50","#70485f","#8a5638","#eee3d2","#171717"].map(function (v) { return '<button type="button" data-c46-color="' + v + '" style="background:' + v + '" aria-label="Couleur ' + v + '" aria-pressed="' + (v === "#28221d") + '"></button>'; }).join("") + '</div></div>' +
      '<div id="c46-category-live" class="c46-category-live"><span id="c46-category-live-icon">🏷️</span><strong id="c46-category-live-name">Aperçu de la catégorie</strong><small>APERÇU EN DIRECT</small></div>' +
      '<label for="c46-cposition">Ordre d’affichage</label><input id="c46-cposition" type="number" inputmode="numeric" min="-10000" max="10000" step="1" value="' + (state.categories.length + 1) + '">' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">Créer la catégorie</button><button type="button" data-c46="category-reset">Réinitialiser</button></div></form></div>';
  }

  /* V131 : remises appliquées à la commande (parrainage du filleul, avoir du parrain), pour que le commerçant comprenne l'écart avec le sous-total. */
  function remisesDetail46(t) {
    var eur = function (v) { return Number(v).toFixed(2) + " €"; }, h = "";
    if (Number(t.remise_parrainage) > 0) h += '<p><strong>Remise parrainage :</strong> −' + escapeHtml(eur(t.remise_parrainage)) + (t.code_parrain ? ' (code ' + escapeHtml(t.code_parrain) + ')' : '') + '</p>';
    if (Number(t.remise_avoir) > 0) h += '<p><strong>Avoir parrainage utilisé :</strong> −' + escapeHtml(eur(t.remise_avoir)) + '</p>';
    return h;
  }
  /* V120 : paiement des commandes d'envoi (déclaratif). Les autres modes se règlent en espèces à la remise. */
  var MOYENS_ENVOI = { crypto: "Crypto", pcs: "Coupon PCS", virement: "Virement" };
  var ETATS_PAIEMENT = { attendu: "paiement attendu", declare: "paiement déclaré, à vérifier", recu: "paiement reçu" };
  function paiementBadge(o) {
    var c = o.client || {};
    if (c.mode !== "envoi") return "";
    return '<br><small>' + escapeHtml(MOYENS_ENVOI[c.paiement] || c.paiement || "") + " · " + escapeHtml(ETATS_PAIEMENT[c.paye_etat || "attendu"] || "") + '</small>';
  }
  function paiementDetail(o) {
    var c = o.client || {};
    if (c.mode !== "envoi") return '<p><strong>Paiement :</strong> espèces à la remise.</p>';
    var etat = c.paye_etat || "attendu", h = '<p><strong>Paiement :</strong> ' + escapeHtml(MOYENS_ENVOI[c.paiement] || c.paiement || "") + " — " + escapeHtml(ETATS_PAIEMENT[etat] || etat) + '</p>';
    if (c.hash_crypto) h += '<p><strong>Hash de transaction :</strong> <code>' + escapeHtml(c.hash_crypto) + '</code></p>';
    if (c.ref_virement) h += '<p><strong>Référence du virement :</strong> <code>' + escapeHtml(c.ref_virement) + '</code></p>';
    if (c.codes_pcs_declares) {
      h += state.pcsCodes[o.id] !== undefined
        ? '<p><strong>Codes PCS :</strong></p><pre class="c46-muted">' + escapeHtml(state.pcsCodes[o.id]) + '</pre><button data-c46="hide-pcs" data-id="' + escapeHtml(o.id) + '">Masquer les codes</button>'
        : '<p class="c46-muted">Coupon PCS déclaré. Les codes valent de l’argent : ils ne s’affichent que sur demande.</p><button data-c46="show-pcs" data-id="' + escapeHtml(o.id) + '">Afficher les codes</button>';
    }
    if (o.statut !== "annulee" && o.statut !== "archivee") {
      h += etat === "recu"
        ? (o.statut === "expediee" || o.statut === "livree" ? '' : ' <button data-c46="set-payment" data-recu="0" data-id="' + escapeHtml(o.id) + '">Annuler la confirmation</button>')
        : '<p class="c46-muted">Le colis ne peut pas être expédié avant la confirmation de réception des fonds.</p><button data-c46="set-payment" data-recu="1" data-id="' + escapeHtml(o.id) + '">Confirmer la réception du paiement</button>';
    }
    return h;
  }
  /* ---------- Tableau de bord : six présentations réellement différentes ---------- */
  var LIBELLES_STATUT = { en_cours: "Nouvelle", confirmee: "Confirmée", preparee: "Préparée", expediee: "En livraison", livree: "Livrée", annulee: "Annulée", archivee: "Archivée" };
  var STATUT_SUIVANT = { en_cours: ["confirmee", "Confirmer"], confirmee: ["preparee", "Marquer préparée"], preparee: ["expediee", "Marquer expédiée"], expediee: ["livree", "Marquer livrée"] };
  var COULEUR_STATUT = { en_cours: "#e8a33d", confirmee: "#5aa9e6", preparee: "#b58ae6", expediee: "#4cc38a", livree: "#8f857a", annulee: "#e5736a", archivee: "#6f665c" };
  /* V166 : mêmes étapes côté serveur, mais des mots qui correspondent au mode de la commande. */
  var LIBELLES_MODE = {
    meetup: { preparee: "Prête à retirer", expediee: "Rendez-vous en cours", livree: "Remise au client",
      suivant: { confirmee: "Marquer prête à retirer", preparee: "Démarrer le rendez-vous", expediee: "Marquer remise au client" } },
    envoi: { preparee: "Colis prêt", expediee: "Expédiée", livree: "Livrée",
      suivant: { confirmee: "Marquer colis prêt", preparee: "Marquer expédiée", expediee: "Marquer livrée" } },
    livraison: { expediee: "En livraison", livree: "Livrée", suivant: { preparee: "Marquer en livraison", expediee: "Marquer livrée" } }
  };
  function modeCommande(o) { var m = o && o.client && o.client.mode; return LIBELLES_MODE[m] ? m : "livraison"; }
  /* Parcours par métier (étape 2) : vocabulaire des étapes selon le métier ou le choix du commerçant. */
  function vocab46() {
    var P = window.STVParcours, st = state.settings || {};
    return P ? P.vocabulaire(st, (st.infos && st.infos.secteur) || tenant.secteur || "") : "standard";
  }
  function libelleStatut(st, o) {
    var P = window.STVParcours, mode = modeCommande(o), metier = P ? P.libelleEtape(vocab46(), st, mode) : "";
    var lm = LIBELLES_MODE[mode];
    return metier || (lm && lm[st]) || LIBELLES_STATUT[st] || st;
  }
  function euros(n) { n = Number(n); return (Number.isFinite(n) ? n : 0).toFixed(2).replace(".", ",") + " €"; }
  function totalCommande(o) {
    var t = o && o.totaux && typeof o.totaux === "object" ? o.totaux : {};
    var v = t.total !== undefined ? t.total : (t.total_ttc !== undefined ? t.total_ttc : t.montant);
    return Number.isFinite(Number(v)) ? Number(v) : 0;
  }
  function memeJour(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function aTraiter(o) { return o.statut === "en_cours" || o.statut === "confirmee" || o.statut === "preparee"; }
  function nomClient(o) { return (o.client && (o.client.nom || o.client.name)) || "Client"; }
  function heureCourte(o) {
    var d = new Date(o.cree_le);
    if (isNaN(d.getTime())) return "";
    return memeJour(d, new Date()) ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
  }
  function verifAFaire(o) { return !!(o && o.client && o.client.verification === "a_faire" && o.statut === "en_cours"); }
  function actionRapide(o) {
    if (verifAFaire(o)) return '<button class="c46-primary" data-c46="verif-client" data-id="' + escapeHtml(o.id) + '" data-v="1">🪪 Identité vérifiée</button>';
    var n = STATUT_SUIVANT[o.statut], lm = LIBELLES_MODE[modeCommande(o)];
    var P = window.STVParcours, metier = n && P ? P.libelleBouton(vocab46(), o.statut, modeCommande(o)) : "";
    var lib = n && (metier || (lm.suivant && lm.suivant[o.statut]) || n[1]);
    return n ? '<button class="c46-primary" data-c46="quick-status" data-id="' + escapeHtml(o.id) + '" data-next="' + n[0] + '">' + lib + '</button>' : "";
  }
  function pastille(o) {
    var c = COULEUR_STATUT[o.statut] || "#8f857a";
    return '<span class="c46-pastille" style="--p:' + c + '">' + escapeHtml(libelleStatut(o.statut, o)) + '</span>';
  }
  /* V178 : ligne de commande lisible — client et total en tête, référence et état dessous, action sur toute la largeur. */
  function ligneCommande(o, avecAction) {
    var action = avecAction ? actionRapide(o) : "";
    return '<div class="c46-cmd">' +
      '<div class="c46-cmd__haut"><strong class="c46-cmd__client">' + escapeHtml(nomClient(o)) + '</strong><strong class="c46-cmd__total">' + euros(totalCommande(o)) + '</strong></div>' +
      '<div class="c46-cmd__bas"><span class="c46-cmd__ref">' + escapeHtml(o.ref) + ' · ' + escapeHtml(heureCourte(o)) + '</span>' + pastille(o) + '</div>' +
      (action ? '<div class="c46-cmd__action">' + action + '</div>' : '') + '</div>';
  }
  function chiffresJour() {
    var now = new Date(), jour = 0, ca = 0, todo = 0, somme = 0, nb = 0;
    state.orders.forEach(function (o) {
      if (o.statut === "annulee") return;
      var d = new Date(o.cree_le);
      if (!isNaN(d.getTime()) && memeJour(d, now)) { jour += 1; ca += totalCommande(o); }
      if (aTraiter(o)) todo += 1;
      somme += totalCommande(o); nb += 1;
    });
    return { jour: jour, ca: ca, todo: todo, panier: nb ? somme / nb : 0 };
  }
  function tuile(valeur, label, grand) {
    return '<div class="c46-card" style="text-align:center"><div style="font-size:' + (grand ? 34 : 26) + 'px;font-weight:800;color:var(--c-accent,#e8a33d)">' + valeur + '</div><small>' + escapeHtml(label) + '</small></div>';
  }
  function raccourcis() {
    return '<div class="c46-raccourcis"><button data-tab="products"><span aria-hidden="true">🛍️</span>Mes produits</button><button data-tab="orders"><span aria-hidden="true">📦</span>Commandes</button><button data-tab="settings"><span aria-hidden="true">⚙️</span>Réglages</button></div>';
  }
  /* V176 : abonnement ShopTavitrine (Stripe). Le serveur retrouve la boutique par le compte connecté. */
  function verifCall(action, ref) {
    return fetch(apiBase() + "/functions/v1/verif-api", { method: "POST", headers: headers(), body: JSON.stringify({ action: action, slug: tenant.slug, ref: ref }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.ok === false) throw new Error(d.error || "Documents indisponibles."); return d; }); });
  }
  function billingCall(action, extra) {
    return fetch(apiBase() + "/functions/v1/platform-billing", { method: "POST", headers: headers(), body: JSON.stringify(Object.assign({ action: action }, extra || {})) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.ok === false) throw new Error(d.error || "Service indisponible."); return d; }); });
  }
  function dateFr(iso) { var d = new Date(iso); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); }
  function prixFr(n) { return (Math.round(Number(n) * 100) / 100).toFixed(2).replace(".", ",").replace(",00", "") + " €"; }
  /* V187 : « Mon offre ShopTavitrine » — Essentielle (350 € une fois) ou Complète (450 € + 50 €/mois).
     Le serveur décide de tout (offre réelle, prix) ; cette carte ne fait qu'afficher et ouvrir la page de paiement sécurisée. */
  function offreActuelle() {
    var b = state.billing;
    return b && b.offre ? b.offre : "complete";
  }
  function verrouComplete(titre) {
    var p = (state.billing && state.billing.prix) || {};
    return '<div class="c46-verrou"><p><b>⭐ ' + escapeHtml(titre) + ' : inclus dans la formule Complète.</b></p>' +
      '<p class="c46-muted">Avec la Complète : bot Telegram de suivi, notifications sur téléphone, maintenance et mises à jour incluses. Passage depuis l’Essentielle : ' +
      (state.billing && state.billing.reprise_sans_installation ? prixFr(p.complete_mois || 50) + ' par mois.' : prixFr(p.passage || 100) + ' puis ' + prixFr(p.complete_mois || 50) + ' par mois.') + '</p>' +
      '<div class="c46-actions"><button class="c46-primary" data-c46="abo-passer">Passer à la formule Complète</button></div></div>';
  }
  function demandesView(b) {
    var d = b.demandes || [];
    if (!d.length) return "";
    return '<ul class="c46-demandes">' + d.slice(0, 5).map(function (x) {
      return '<li><span>' + (x.traitee ? "✅" : "🛠️") + ' ' + escapeHtml(x.demande) + '</span><small>' + escapeHtml(dateFr(x.le)) +
        (x.traitee ? " · traitée" : " · en cours") + (x.payee ? " · payée" : " · incluse") + '</small></li>';
    }).join("") + '</ul>';
  }
  function maintenanceView(b, incluse) {
    var p = b.prix || {};
    return '<details class="c46-acc c46-maint" data-acc="maint"' + (state.accOpen.maint ? " open" : "") + '><summary>🛠️ Demander une intervention de maintenance' + (incluse ? " (incluse)" : " — " + prixFr(p.maintenance || 50)) + '</summary>' +
      '<div class="c46-acc-body"><label for="c46-maint">Que faut-il faire ?</label><textarea id="c46-maint" maxlength="480" rows="3" placeholder="Ex. changer le logo, corriger une page, ajouter une rubrique…"></textarea>' +
      '<div class="c46-actions"><button class="c46-primary" data-c46="abo-maint">' + (incluse ? "Envoyer ma demande" : "Payer " + prixFr(p.maintenance || 50) + " et envoyer") + '</button></div>' +
      demandesView(b) + '</div></details>';
  }
  function abonnementView() {
    if (modeAssistance()) return "";
    var b = state.billing; if (!b || (!b.abonnement && !b.historique)) return "";
    var a = b.abonnement || {}, p = b.prix || {}, offre = b.offre || "complete", txt = "", actions = "", extra = "";
    var gerer = a.client ? '<button data-c46="abo-gerer">Mes paiements et factures</button>' : "";
    /* V229 : tant que le paiement en ligne n'est pas ouvert, le règlement se fait directement avec ShopTavitrine. */
    var indispo = '<div class="c46-paiement-main"><p><b>Réglez votre offre directement avec nous.</b> Écrivez-nous à <a href="mailto:contact@shoptavitrine.fr?subject=' +
      encodeURIComponent("Paiement de ma boutique " + (tenant.slug || "")) + '">contact@shoptavitrine.fr</a> en indiquant l’adresse de votre boutique (<b>' + escapeHtml(tenant.slug || "") +
      '</b>) : nous vous répondons sous 24 h pour convenir du règlement. Votre boutique s’ouvre dès réception.</p></div>';
    if (b.historique) {
      txt = "⭐ Formule Complète — accès offert par ShopTavitrine. Maintenance et mises à jour incluses.";
      extra = maintenanceView(b, true);
    } else if (offre === "aucune") {
      var choisie = a.offre_choisie || "complete";
      txt = "🔒 Votre boutique est prête mais fermée aux clients : réglez votre offre pour l’ouvrir tout de suite. Vos produits et réglages sont déjà enregistrés.";
      actions = b.paiement_disponible
        ? '<button class="c46-primary" data-c46="abo-payer" data-offre="complete">⭐ Complète — ' + prixFr(p.complete_installation || 450) + ' + ' + prixFr(p.complete_mois || 50) + '/mois</button>' +
          '' /* V223 : l'Essentielle n'est plus proposée à la souscription. */
        : indispo;
      extra = '<p class="c46-muted">Complète : tout compris — bot Telegram, notifications, maintenance et mises à jour incluses.' +
        (p.lancement_fin && p.complete_installation_normal && p.complete_installation < p.complete_installation_normal
          ? ' <b>Offre de lancement : ' + prixFr(p.complete_installation) + ' au lieu de ' + prixFr(p.complete_installation_normal) + ' jusqu’au 31 janvier 2027 inclus.</b>' : '') + '</p>';
    } else if (offre === "essentielle") {
      txt = "✅ Offre Essentielle — votre mini-application est payée et ouverte à vos clients.";
      actions = (b.paiement_disponible ? '<button class="c46-primary" data-c46="abo-passer">⭐ Passer à la Complète — ' +
        (b.reprise_sans_installation ? prixFr(p.complete_mois || 50) + '/mois' : prixFr(p.passage || 100) + ' puis ' + prixFr(p.complete_mois || 50) + '/mois') + '</button>' : indispo) + gerer;
      extra = '<p class="c46-muted">La Complète ajoute le bot Telegram de suivi, les notifications sur téléphone, la maintenance et les mises à jour.</p>' + maintenanceView(b, false);
    } else if (a.statut === "impayee") {
      txt = "⚠️ La dernière mensualité n’est pas passée. Mettez à jour votre carte pour garder le bot, les notifications et la maintenance.";
      actions = '<button class="c46-primary" data-c46="abo-gerer">Mettre à jour mon paiement</button>';
      extra = maintenanceView(b, true);
    } else if (a.statut === "essai" && a.essai_fin) {
      /* V229 : boutique ouverte par ShopTavitrine jusqu'à une date (règlement direct ou période offerte). */
      txt = "⭐ Formule Complète ouverte jusqu’au " + dateFr(a.essai_fin) + ". Bot, notifications, maintenance et mises à jour inclus.";
      actions = b.paiement_disponible ? '<button class="c46-primary" data-c46="abo-payer" data-offre="complete">⭐ Passer au paiement automatique — ' + prixFr(p.complete_mois || 50) + '/mois</button>'
        : '<p class="c46-muted">Pour la prolonger, réglez votre mensualité de ' + prixFr(p.complete_mois || 50) + ' en écrivant à <a href="mailto:contact@shoptavitrine.fr">contact@shoptavitrine.fr</a>.</p>';
      extra = maintenanceView(b, true);
    } else {
      txt = "⭐ Formule Complète active" + (a.periode_fin ? " — prochaine mensualité le " + dateFr(a.periode_fin) : "") + ". Bot, notifications, maintenance et mises à jour inclus.";
      actions = gerer;
      extra = maintenanceView(b, true);
    }
    return '<div class="c46-card" id="c46-abonnement" data-offre="' + escapeHtml(offre) + '"><h3 style="margin-top:0">Mon offre ShopTavitrine</h3><p>' + escapeHtml(txt) + '</p>' +
      (actions ? '<div class="c46-actions">' + actions + '</div>' : '') + extra + '</div>';
  }
  /* V200 : l'offre reste en tête seulement si elle demande une action (boutique fermée ou paiement en échec). */
  function homeView() {
    var b = state.billing || {}, urgent = b.offre === "aucune" || (b.abonnement && b.abonnement.statut === "impayee");
    return urgent ? abonnementView() + carteLienCourt() + premiersPas() + homeViewSansAbonnement() : carteLienCourt() + premiersPas() + homeViewSansAbonnement() + abonnementView();
  }
  /* V200 : « Premiers pas » — disparaît quand tout est fait ou quand le commerçant la masque. */
  /* L'état des « Premiers pas » est gardé dans les réglages de la boutique (infos.premiers_pas), pas dans le navigateur :
     la console ne stocke rien de durable sur l'appareil (seule la session d'onglet). */
  function drapeau(n) { var i = (state.settings && state.settings.infos) || {}; return !!(i.premiers_pas && i.premiers_pas[n]); }
  function poserDrapeau(n) {
    var reglages = JSON.parse(JSON.stringify(state.settings || {}));
    reglages.infos = reglages.infos && typeof reglages.infos === "object" ? reglages.infos : {};
    reglages.infos.premiers_pas = Object.assign({}, reglages.infos.premiers_pas || {}); reglages.infos.premiers_pas[n] = true;
    state.settings = reglages; render();
    return call("settings", "save", { data: reglages }).then(function (r) {
      if (r && r.settings && r.settings.donnees) state.settings = r.settings.donnees;
    }).catch(function (e) { message(e.message, "error"); });
  }
  function urlVitrine() {
    var url = new URL("index.html", location.href);
    url.searchParams.set("boutique", tenant.slug || "");
    /* En démonstration, conserver le contexte local : sans lui le résolveur cherche
       une vraie boutique côté serveur et affiche « Boutique indisponible ». */
    if (tenant.localDemo) {
      url.searchParams.set("mode", "local");
      if (tenant.nom) url.searchParams.set("nom", tenant.nom);
      if (tenant.secteur) url.searchParams.set("secteur", tenant.secteur);
    }
    return url.href;
  }
  /* V300 : lien à partager — shoptavitrine.com/b/<boutique>/ : son aperçu (WhatsApp, Instagram, SMS…) montre le nom,
     le texte et la photo de la boutique. En démonstration, on garde le lien local. */
  function urlPartage() {
    if (tenant.localDemo || !/^[a-z0-9][a-z0-9-]{1,48}$/.test(tenant.slug || "")) return urlVitrine();
    return new URL("b/" + tenant.slug + "/", location.href).href;
  }
  /* V302 : le lien court de la boutique, toujours visible sur l'accueil de la gestion, prêt à copier ou partager. */
  function carteLienCourt() {
    var u = urlPartage(), court = u.replace(/^https?:\/\//, "");
    return '<section class="c46-card c46-lien-court" aria-label="Lien de votre boutique"><p class="c46-lien-court__titre">🔗 Lien de votre boutique</p>' +
      '<p class="c46-muted">Envoyez-le à vos clients : il s’affiche avec le nom et la photo de votre boutique.</p>' +
      '<a class="c46-lien-court__url" data-lien-court href="' + escapeHtml(u) + '" target="_blank" rel="noopener">' + escapeHtml(court) + '</a>' +
      '<div class="c46-lien-court__actions"><button type="button" class="c46-button c46-secondary" data-c46="copier-lien">📋 Copier</button>' +
      '<button type="button" class="c46-primary" data-c46="partager-lien">Partager</button></div></section>';
  }
  function premiersPas() {
    if (drapeau("masque")) return "";
    var infos = (state.settings && state.settings.infos) || {};
    var etapes = [
      ["Créer votre boutique", true, ""],
      ["Ajouter un premier produit", (state.products || []).length > 0, '<button type="button" data-tab="products">Ajouter</button>'],
      ["Choisir le style de votre vitrine", !!infos.template_id, '<button type="button" data-tab="settings">Choisir</button>'],
      /* V222 : être prévenu de ses commandes, en un geste (ce téléphone ou Telegram). */
      ["Être prévenu de vos commandes", drapeau("alertes") || telegramRelie() || offreActuelle() === "essentielle", '<button type="button" data-c46="ouvrir-reglage" data-groupe="prevenu" data-sous="Sur ce téléphone">Activer</button>'],
      ["Partager votre lien à vos clients", drapeau("partage"), '<button type="button" class="c46-primary" data-c46="partager-lien">Partager</button>', urlPartage().replace(/^https?:\/\//, "")]
    ];
    var faits = etapes.filter(function (e) { return e[1]; }).length;
    if (faits === etapes.length) return "";
    return '<div class="c46-card c46-debut"><div class="c46-debut__tete"><h3>Premiers pas · ' + faits + ' / ' + etapes.length + '</h3>' +
      '<button type="button" class="c46-debut__masquer" data-c46="masquer-pas" aria-label="Masquer les premiers pas">Masquer</button></div>' +
      '<div class="c46-debut__barre"><i style="width:' + Math.round(faits / etapes.length * 100) + '%"></i></div><ul>' + etapes.map(function (e) {
        return '<li class="' + (e[1] ? "fait" : "") + '"><span class="c46-debut__rond" aria-hidden="true"></span><span class="c46-debut__txt">' + escapeHtml(e[0]) + (e[3] && !e[1] ? '<small class="c46-debut__lien" data-lien-court-pas>' + escapeHtml(e[3]) + '</small>' : '') + '</span>' + (e[1] ? "" : e[2]) + '</li>';
      }).join("") + '</ul></div>';
  }
  function homeViewSansAbonnement() {
    var dispo = (state.settings && state.settings.dashboard_layout) || "classic";
    dispo = { glass: "classic", rail: "compact", tiles: "neon", elegant: "business", pro: "classic" }[dispo] || dispo;
    var c = chiffresJour(), todo = state.orders.filter(aTraiter);
    var vide = '<p class="c46-muted">Aucune commande à traiter pour le moment.</p>';
    var entete = '<section class="c46-card c46-accueil-intro" aria-label="Résumé de votre boutique"><div><p class="c46-accueil-kicker">VOTRE BOUTIQUE EN UN COUP D’ŒIL</p><h2>Bonjour et bienvenue 👋</h2><p class="c46-muted">' + (todo.length ? '<strong>' + todo.length + ' commande' + (todo.length > 1 ? 's' : '') + ' à traiter.</strong> Commencez par vérifier les nouvelles commandes.' : 'Aucune commande urgente. Vous pouvez mettre à jour vos produits ou partager votre vitrine.') + '</p></div><button type="button" class="c46-primary c46-accueil-action" data-tab="' + (todo.length ? 'orders' : 'products') + '">' + (todo.length ? 'Voir mes commandes' : 'Gérer mes produits') + ' <span aria-hidden="true">→</span></button></section>';
    if (dispo === "orders") {
      var cols = [["Nouvelles", ["en_cours"]], ["En préparation", ["confirmee", "preparee"]], ["En livraison", ["expediee"]], ["Livrées", ["livree"]]];
      return entete + '<div style="display:grid;grid-auto-flow:column;grid-auto-columns:minmax(230px,1fr);gap:12px;overflow-x:auto;padding-bottom:8px">' + cols.map(function (col) {
        var items = state.orders.filter(function (o) { return col[1].indexOf(o.statut) >= 0; }).slice(0, col[0] === "Livrées" ? 5 : 30);
        return '<div class="c46-card"><h3 style="margin-top:0">' + col[0] + ' <small>(' + items.length + ')</small></h3>' + (items.length ? items.map(function (o) {
          return '<div style="padding:8px 0;border-bottom:1px solid var(--c46-bord,#443a31)"><strong>' + escapeHtml(o.ref) + '</strong><br><small>' + escapeHtml(nomClient(o)) + ' · ' + euros(totalCommande(o)) + '</small><div style="margin-top:6px">' + actionRapide(o) + '</div></div>';
        }).join("") : '<p class="c46-muted">Aucune.</p>') + '</div>';
      }).join("") + '</div>' + raccourcis();
    }
    if (dispo === "compact") {
      var filtres = [["todo", "À traiter"], ["ship", "En livraison"], ["done", "Terminées"], ["all", "Toutes"]];
      var f = state.homeFilter || "todo";
      var liste = state.orders.filter(function (o) { return f === "all" || (f === "todo" && aTraiter(o)) || (f === "ship" && o.statut === "expediee") || (f === "done" && (o.statut === "livree" || o.statut === "archivee")); }).slice(0, 40);
      return entete + '<div class="c46-card"><div class="c46-actions" style="margin:0 0 6px">' + filtres.map(function (x) {
        return '<button data-c46="home-filter" data-f="' + x[0] + '"' + (x[0] === f ? ' class="c46-primary"' : '') + '>' + x[1] + '</button>';
      }).join("") + '</div>' + (liste.length ? liste.map(function (o) { return ligneCommande(o, true); }).join("") : '<p class="c46-muted">Aucune commande dans cette liste.</p>') + '</div>' + raccourcis();
    }
    if (dispo === "business") {
      var jours = [], now = new Date(), i, max = 1;
      for (i = 6; i >= 0; i--) { var d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); jours.push({ d: d0, v: 0 }); }
      var produits = Object.create(null);
      state.orders.forEach(function (o) {
        if (o.statut === "annulee") return;
        var d = new Date(o.cree_le);
        jours.forEach(function (j) { if (!isNaN(d.getTime()) && memeJour(d, j.d)) j.v += totalCommande(o); });
        (Array.isArray(o.lignes) ? o.lignes : []).forEach(function (l) {
          l = l && typeof l === "object" ? l : {};
          var nom = l.nom || l.name || l.produit; if (!nom) return;
          produits[nom] = (produits[nom] || 0) + (Number(l.quantite || l.quantity || l.qte) || 1);
        });
      });
      jours.forEach(function (j) { if (j.v > max) max = j.v; });
      var top = Object.keys(produits).sort(function (a, b) { return produits[b] - produits[a]; }).slice(0, 5);
      return entete + '<div class="c46-grid">' + tuile(euros(c.ca), "Ventes du jour", true) + tuile(String(c.jour), "Commandes du jour", true) + tuile(euros(c.panier), "Panier moyen", true) + '</div>' +
        '<div class="c46-card" style="margin-top:12px"><h3 style="margin-top:0">Ventes des 7 derniers jours</h3><div style="display:flex;gap:8px;align-items:flex-end;height:130px">' + jours.map(function (j) {
          return '<div style="flex:1;text-align:center"><div title="' + euros(j.v) + '" style="height:' + Math.max(3, Math.round(j.v / max * 100)) + 'px;background:var(--c-accent,#e8a33d);border-radius:6px 6px 0 0"></div><small>' + j.d.toLocaleDateString("fr-FR", { weekday: "narrow" }) + '</small></div>';
        }).join("") + '</div></div>' +
        '<div class="c46-card" style="margin-top:12px"><h3 style="margin-top:0">Produits les plus commandés</h3>' + (top.length ? '<ol>' + top.map(function (n) { return '<li>' + escapeHtml(n) + ' <small>(' + produits[n] + ')</small></li>'; }).join("") + '</ol>' : '<p class="c46-muted">Pas encore de ventes à analyser.</p>') + '</div>' + raccourcis();
    }
    if (dispo === "neon") {
      var recents = state.orders.filter(function (o) { return o.statut !== "archivee"; }).slice(0, 12);
      return entete + '<div class="c46-grid">' + (recents.length ? recents.map(function (o) {
        return '<div class="c46-card" style="border-top:4px solid ' + (COULEUR_STATUT[o.statut] || "#8f857a") + '"><div>' + pastille(o) + '</div><div style="font-size:24px;font-weight:800;margin:8px 0">' + euros(totalCommande(o)) + '</div>' +
          '<strong>' + escapeHtml(nomClient(o)) + '</strong><br><small>' + escapeHtml(o.ref) + ' · ' + escapeHtml(heureCourte(o)) + '</small><div class="c46-actions">' + actionRapide(o) + '</div></div>';
      }).join("") : '<div class="c46-empty">Aucune commande pour le moment.</div>') + '</div>' + raccourcis();
    }
    if (dispo === "minimal") {
      return '<div class="c46-card" style="text-align:center"><div style="font-size:56px;font-weight:800;color:var(--c-accent,#e8a33d)">' + todo.length + '</div><div>commande' + (todo.length > 1 ? 's' : '') + ' à traiter</div></div>' +
        '<div class="c46-card" style="margin-top:12px">' + (todo.length ? todo.map(function (o) { return ligneCommande(o, true); }).join("") : '<p class="c46-muted">Rien à faire pour le moment. 🎉</p>') + '</div>';
    }
    /* classic : vue d'ensemble */
    return '<div class="c46-grid c46-kpis">' + tuile(String(c.todo), "À traiter") + tuile(String(c.jour), "Commandes du jour") + tuile(euros(c.ca), "Ventes du jour") + tuile(euros(c.panier), "Panier moyen") + '</div>' +
      '<div class="c46-card" style="margin-top:12px"><h3 style="margin-top:0">À traiter maintenant</h3>' + (todo.length ? todo.slice(0, 6).map(function (o) { return ligneCommande(o, true); }).join("") : vide) + '</div>' + raccourcis();
  }
  var ICONE_MODE = { livraison: "🛵 Livraison", meetup: "🤝 Retrait", envoi: "📦 Envoi" };
  var ETAPES = ["en_cours", "confirmee", "preparee", "expediee", "livree"];
  function frise(o) {
    if (o.statut === "annulee" || o.statut === "archivee") return '<p class="c46-muted">' + (o.statut === "annulee" ? "❌ Commande annulée." : "🗄️ Commande archivée.") + '</p>';
    var idx = ETAPES.indexOf(o.statut);
    return '<ol class="c46-frise">' + ETAPES.map(function (e, i) {
      return '<li class="' + (i < idx ? "fait" : i === idx ? "ici" : "") + '"><i></i><span>' + escapeHtml(libelleStatut(e, o)) + '</span></li>';
    }).join("") + '</ol>';
  }
  function ordersView() {
    var f = state.ordersFilter || "todo";
    var filtres = [["todo", "À traiter", aTraiter], ["ship", "En livraison", function (o) { return o.statut === "expediee"; }],
      ["done", "Terminées", function (o) { return o.statut === "livree" || o.statut === "archivee"; }], ["cancel", "Annulées", function (o) { return o.statut === "annulee"; }],
      ["all", "Toutes", function () { return true; }]];
    var test = (filtres.filter(function (x) { return x[0] === f; })[0] || filtres[0])[2];
    var liste = state.orders.filter(test);
    var chips = filtres.map(function (x) {
      var n = state.orders.filter(x[2]).length;
      return '<button type="button" class="c46-chip' + (x[0] === f ? " on" : "") + '" data-c46-ofiltre="' + x[0] + '">' + x[1] + ' <span class="c46-count">' + n + '</span></button>';
    }).join("");
    var cartes = liste.map(function (o) {
      var client = o.client || {}, ouvert = state.selectedOrderId === o.id;
      var q = (String(o.ref || "") + " " + nomClient(o) + " " + (client.tel || client.telephone || "")).toLowerCase();
      var detail = "";
      if (ouvert) {
        var selected = o;
        var lines = Array.isArray(selected.lignes) ? selected.lignes : [];
        var lineRows = lines.map(function (line) {
          line = line && typeof line === "object" ? line : {};
          var qty = Number(line.quantite || line.quantity || line.qte || 1);
          var price = Number(line.prix || line.price || line.prix_unitaire || 0);
          return '<div class="c46-oline"><span class="c46-oqty">' + escapeHtml(Number.isFinite(qty) ? qty : 1) + '×</span><span class="c46-oname">' + escapeHtml(line.nom || line.name || line.produit || "Article") +
            (line.option_nom || line.variation || line.taille || line.pointure ? '<small class="c46-ovariante">' + escapeHtml(line.option_nom || line.variation || line.taille || line.pointure) + '</small>' : '') +
            '</span><span>' + escapeHtml(Number.isFinite(price) ? price.toFixed(2).replace(".", ",") + ' €' : '—') + '</span></div>';
        }).join("");
        var totals = selected.totaux && typeof selected.totaux === "object" ? selected.totaux : {};
        var total = totals.total !== undefined ? totals.total : (totals.total_ttc !== undefined ? totals.total_ttc : totals.montant);
        var tel = client.telephone || client.tel || client.phone || "";
        var adr = [client.adresse || client.address || "", client.code_postal || "", client.ville || ""].filter(Boolean).join(" ");
        var next = {
          en_cours: ["en_cours", "confirmee", "annulee"],
          confirmee: ["confirmee", "preparee", "annulee"],
          preparee: ["preparee", "expediee", "annulee"],
          expediee: ["expediee", "livree", "annulee"],
          livree: ["livree", "archivee"],
          annulee: ["annulee", "archivee"], archivee: ["archivee"]
        };
        var choix = (next[o.statut] || [o.statut]);
        detail = '<div class="c46-odetail">' + frise(o) +
          '<div class="c46-ocontact"><div><b>' + escapeHtml(client.nom || client.name || "Client") + '</b>' +
          (tel ? '<small>' + escapeHtml(tel) + '</small>' : '<small>Téléphone non renseigné</small>') + '</div>' +
          contactsCommande(client, tel, o.id) + '</div>' + bandeauPrevenir(o, true) +
          (client.mode === "meetup" ? '<div class="c46-ocontact"><div><b>🤝 Retrait sur place</b><small>Le client vient chercher sa commande.</small></div></div>' : adr ? '<div class="c46-ocontact"><div><b>Adresse</b><small>' + escapeHtml(client.adresse || client.address || "") + (client.code_postal || client.ville ? " · " + escapeHtml([client.code_postal, client.ville].filter(Boolean).join(" ")) : "") + '</small></div>' +
            '<a class="c46-obtn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(adr) + '">🧭 Itinéraire</a></div>' : '<p class="c46-muted">Adresse : non renseignée.</p>') +
          (client.creneau ? '<p>🕘 <b>Créneau :</b> ' + escapeHtml(client.creneau) + '</p>' : '') +
          (client.note ? '<p class="c46-onote">📝 ' + escapeHtml(client.note) + '</p>' : '') +
          demandesClient(client) + bandeauVerification(o) +
          '<div class="c46-olines">' + (lineRows || '<p class="c46-muted">Aucun article détaillé dans cette commande.</p>') + '</div>' +
          remisesDetail46(totals) +
          '<p class="c46-ototal"><span>Total enregistré</span><b>' + escapeHtml(total !== undefined && Number.isFinite(Number(total)) ? Number(total).toFixed(2).replace(".", ",") + ' €' : 'Non renseigné') + '</b></p>' +
          paiementDetail(selected) +
          (choix.length > 1 ? '<details class="c46-acc c46-sub"><summary>Autre étape</summary><div class="c46-acc-body"><div class="c46-inline"><select data-order-status="' + escapeHtml(o.id) + '">' +
            choix.map(function (st) { return '<option value="' + escapeHtml(st) + '"' + (o.statut === st ? " selected" : "") + '>' + escapeHtml(libelleStatut(st, o)) + '</option>'; }).join("") +
            '</select><button data-c46="save-status" data-id="' + escapeHtml(o.id) + '" style="flex:0 0 auto;padding:0 14px">OK</button></div></div></details>' : '') +
          '</div>';
      }
      return '<div class="c46-order' + (ouvert ? " open" : "") + '" data-q="' + escapeHtml(q) + '" style="border-left-color:' + (COULEUR_STATUT[o.statut] || "#8f857a") + '">' +
        '<div class="c46-otop"><div><b>' + escapeHtml(o.ref) + '</b> <small>' + escapeHtml(heureCourte(o)) + '</small></div>' + pastille(o) + '</div>' +
        '<div class="c46-omid"><div><span>' + escapeHtml(nomClient(o)) + '</span><small>' + escapeHtml(ICONE_MODE[client.mode] || "") + (client.creneau ? " · " + escapeHtml(client.creneau) : "") + resumeDemandes(client) + (client.verification === "a_faire" ? " · 🪪 à vérifier" : "") + '</small>' + paiementBadge(o) + '</div><b class="c46-oprix">' + euros(totalCommande(o)) + '</b></div>' +
        '<div class="c46-oact">' + actionRapide(o) + '<button data-c46="toggle-order-detail" data-id="' + escapeHtml(o.id) + '">' + (ouvert ? 'Masquer ▴' : 'Détail ▾') + '</button></div>' +
        detail + '</div>';
    }).join("");
    return '<div class="c46-card"><h2>Mes commandes</h2><p class="c46-muted">Retrouvez une commande, vérifiez les informations du client et faites avancer son statut au fil de la préparation.</p>' +
      '<label for="c46-osearch">Rechercher une commande</label><input id="c46-osearch" type="search" placeholder="🔎 Rechercher : référence, nom, téléphone" aria-label="Rechercher une commande par référence, nom ou téléphone" value="' + escapeHtml(state.ordersQuery || "") + '">' +
      '<p class="c46-muted" style="margin:10px 0 4px">Filtrer les commandes :</p><div class="c46-chips" style="margin-top:4px">' + chips + '</div>' +
      (cartes ? '<div class="c46-orders">' + cartes + '</div>' : '<div class="c46-empty">' + (f === "todo" ? "Rien à traiter pour le moment. 🎉" : "Aucune commande dans cette liste.") + '</div>') +
      '<p class="c46-muted" style="margin-top:12px">Les 200 commandes les plus récentes.</p></div>';
  }
  /* V113 : réglages d'apparence structurés (avant : seulement dans le JSON brut,
     et jamais appliqués). Clés stockées à la racine des réglages de la boutique. */
  var DISPOSITIONS = [["classic", "Vue d’ensemble : chiffres du jour et commandes à traiter"], ["orders", "Colonnes par étape : nouvelles, en préparation, en livraison"], ["compact", "Liste rapide : filtres et lignes serrées"], ["business", "Chiffres clés : ventes sur 7 jours et produits stars"], ["neon", "Cartes visuelles : une grande carte par commande"], ["minimal", "Épuré : seulement ce qu’il reste à traiter"], ["glass", "Verre dépoli"], ["rail", "Rail d’icônes"], ["tiles", "Grandes tuiles"], ["elegant", "Élégant"], ["pro", "Pro : menu latéral, réglages en pages"]];
  var CATALOGUES = [["grid", "Grille"], ["editorial", "Éditorial"], ["elegant", "Élégant"], ["visual", "Visuel"], ["framed", "Encadré"], ["premium", "Premium"], ["dynamic", "Dynamique"], ["signature", "Signature"]];
  function optionsListe(liste, courant) {
    return liste.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === courant ? " selected" : "") + ">" + escapeHtml(o[1]) + "</option>"; }).join("");
  }
  /* ----- Aperçus (maquettes miniatures) ----- */
  function bloc(w, h, cls, extra) { return '<i class="' + (cls || "") + '" style="width:' + w + ';height:' + h + (extra ? ";" + extra : "") + '"></i>'; }
  function navMock(type) {
    var i, h = "";
    if (type === "glow") { for (i = 0; i < 4; i++) h += bloc("22%", "9px", i === 0 ? "a" : "", "border-radius:9px;box-shadow:0 0 6px var(--c-accent,#e8a33d)"); return '<div class="r">' + h + '</div>'; }
    if (type === "segment") { for (i = 0; i < 5; i++) h += bloc("18%", "8px", i === 0 ? "a" : "", "border-radius:0;margin-right:1px"); return '<div class="r" style="gap:0">' + h + '</div>'; }
    if (type === "underline") { for (i = 0; i < 4; i++) h += '<span style="width:20%"><i style="width:100%;height:4px;background:#5b5046"></i>' + bloc("100%", "2px", i === 0 ? "a" : "", "margin-top:3px;background:" + (i === 0 ? "" : "transparent")) + '</span>'; return '<div class="r">' + h + '</div>'; }
    if (type === "band") { for (i = 0; i < 4; i++) h += '<span style="width:22%"><i style="width:100%;height:4px;background:#5b5046"></i>' + bloc("100%", "3px", i === 0 ? "a" : "", "margin-top:3px;background:" + (i === 0 ? "" : "transparent")) + '</span>'; return bloc("100%", "3px", "a", "border-radius:0") + '<div class="r">' + h + '</div>'; }
    for (i = 0; i < 4; i++) h += bloc("22%", "9px", i === 0 ? "a" : "", "border-radius:6px");
    return '<div class="r">' + h + '</div>';
  }
  function mockDispo(cle) {
    if (cle === "pro") {
      var lien = function (a) { return '<i style="display:block;width:100%;height:7px;border-radius:3px;background:' + (a ? "#d9dce1" : "#eceef1") + '"></i>'; };
      return '<div class="c46-mock" style="flex-direction:row;background:#f1f2f4;gap:6px"><div style="width:30%;display:flex;flex-direction:column;gap:5px;padding-top:4px">' +
        lien(1) + lien() + lien() + lien() + '</div><div style="flex:1;display:flex;flex-direction:column;gap:5px">' +
        '<div style="background:#fff;border:1px solid #e3e5e8;border-radius:6px;height:30px"></div><div style="background:#fff;border:1px solid #e3e5e8;border-radius:6px;flex:1"></div></div></div>';
    }
    var nav = { classic: "pills", neon: "glow", compact: "segment", minimal: "underline", orders: "bottom", business: "band" }[cle] || "pills", body = "", i;
    if (cle === "rail") {
      for (i = 0; i < 5; i++) body += bloc("14px", "14px", i === 0 ? "a" : "", "border-radius:5px");
      return '<div class="c46-mock" style="flex-direction:row"><div style="display:flex;flex-direction:column;gap:6px;padding-right:5px;border-right:1px solid #3a3129">' + body + '</div><div class="g" style="display:flex;flex-direction:column;gap:4px">' + bloc("100%", "7px", "a") + bloc("100%", "7px") + bloc("100%", "7px") + bloc("100%", "7px") + bloc("80%", "7px") + '</div></div>';
    }
    if (cle === "tiles") {
      for (i = 0; i < 8; i++) body += bloc("22%", "22px", i === 0 ? "a" : "", "border-radius:6px");
      return '<div class="c46-mock"><div style="display:flex;flex-wrap:wrap;gap:4px">' + body + '</div>' + bloc("100%", "14px") + bloc("100%", "14px") + '</div>';
    }
    if (cle === "glass") return '<div class="c46-mock" style="background:linear-gradient(150deg,color-mix(in srgb,var(--c-accent,#e8a33d) 45%,#1b1612),#1b1612 60%)">' +
      '<div class="r">' + bloc("22%", "9px", "a", "border-radius:9px") + bloc("22%", "9px", "", "border-radius:9px;background:rgba(255,255,255,.18)") + bloc("22%", "9px", "", "border-radius:9px;background:rgba(255,255,255,.18)") + '</div>' +
      '<div class="r">' + bloc("48%", "30px", "", "border-radius:10px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25)") + bloc("48%", "30px", "", "border-radius:10px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25)") + '</div>' + bloc("100%", "26px", "", "border-radius:10px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25)") + '</div>';
    if (cle === "elegant") return '<div class="c46-mock" style="align-items:center"><i style="width:50%;height:7px;background:#d8cbb8"></i><div class="r" style="justify-content:center">' + bloc("16%", "3px", "a") + bloc("16%", "3px") + bloc("16%", "3px") + '</div>' +
      bloc("100%", "1px", "", "background:#5b5046") + '<div class="r" style="width:100%">' + bloc("32%", "24px", "", "background:transparent;border:1px solid #5b5046;border-radius:1px") + bloc("32%", "24px", "", "background:transparent;border:1px solid #5b5046;border-radius:1px") + bloc("32%", "24px", "", "background:transparent;border:1px solid #5b5046;border-radius:1px") + '</div>' + bloc("70%", "4px") + '</div>';
    if (cle === "orders") {
      for (i = 0; i < 3; i++) body += '<div class="g" style="display:flex;flex-direction:column;gap:3px">' + bloc("100%", "6px", "a") + bloc("100%", "14px") + bloc("100%", "14px") + '</div>';
      body = '<div class="r" style="align-items:stretch;flex:1">' + body + '</div><div class="r" style="justify-content:space-around;border-top:1px solid #3a3129;padding-top:4px">' + bloc("12px", "12px", "a", "border-radius:50%") + bloc("12px", "12px", "", "border-radius:50%") + bloc("12px", "12px", "", "border-radius:50%") + bloc("12px", "12px", "", "border-radius:50%") + '</div>';
      return '<div class="c46-mock">' + body + '</div>';
    }
    if (cle === "compact") { for (i = 0; i < 6; i++) body += bloc("100%", "7px", i === 0 ? "a" : "", "opacity:" + (i === 0 ? 1 : .85)); body = '<div style="display:flex;flex-direction:column;gap:3px">' + body + '</div>'; }
    else if (cle === "business") { body = '<div class="r">' + bloc("30%", "18px", "a") + bloc("30%", "18px") + bloc("30%", "18px") + '</div><div class="r" style="align-items:flex-end;height:40px">' + [14, 24, 18, 32, 22, 38, 28].map(function (h) { return bloc("12%", h + "px", "a", "opacity:.8"); }).join("") + '</div>'; }
    else if (cle === "neon") { body = '<div class="r" style="align-items:stretch">' + bloc("48%", "52px", "", "border-top:3px solid var(--c-accent,#e8a33d);border-radius:8px") + bloc("48%", "52px", "", "border-top:3px solid #4cc38a;border-radius:8px") + '</div>'; }
    else if (cle === "minimal") { body = '<div style="text-align:center;padding-top:8px">' + bloc("26px", "26px", "a", "margin:0 auto;border-radius:6px") + '<div style="height:6px"></div>' + bloc("60%", "4px", "", "margin:0 auto") + '</div>' + bloc("100%", "3px") + bloc("100%", "3px"); }
    else { body = '<div class="r">' + bloc("23%", "20px") + bloc("23%", "20px") + bloc("23%", "20px") + bloc("23%", "20px", "a") + '</div>' + bloc("100%", "11px") + bloc("100%", "11px"); }
    return '<div class="c46-mock">' + navMock(nav) + body + '</div>';
  }
  function mockCatalogue(cle) {
    var h = "";
    if (cle === "editorial") h = [0, 1].map(function () { return '<div class="r">' + bloc("38%", "34px") + '<div class="g" style="display:flex;flex-direction:column;gap:3px">' + bloc("90%", "5px", "a") + bloc("100%", "4px") + bloc("70%", "4px") + '</div></div>'; }).join("");
    else if (cle === "elegant") h = [0, 1].map(function () { return '<div style="text-align:center;border:1px solid #5b5046;border-radius:6px;padding:4px">' + bloc("40%", "4px", "a", "margin:0 auto 3px") + bloc("70%", "3px", "", "margin:0 auto") + '</div>'; }).join("");
    else if (cle === "visual") h = '<div class="r" style="flex:1">' + bloc("49%", "88px", "", "background:linear-gradient(160deg,var(--c-accent,#e8a33d),#3a3129)") + bloc("49%", "88px", "", "background:linear-gradient(200deg,#5b5046,#2a221b)") + '</div>';
    else if (cle === "framed") h = '<div class="r">' + [0, 1].map(function () { return bloc("48%", "40px", "", "background:transparent;border:2px solid var(--c-accent,#e8a33d);border-radius:5px"); }).join("") + '</div><div class="r">' + [0, 1].map(function () { return bloc("48%", "40px", "", "background:transparent;border:2px solid var(--c-accent,#e8a33d);border-radius:5px"); }).join("") + '</div>';
    else if (cle === "premium") h = bloc("100%", "52px", "", "background:linear-gradient(135deg,#3a3129,#1b1612)") + bloc("40%", "3px", "a") + '<div class="r">' + bloc("48%", "26px") + bloc("48%", "26px") + '</div>';
    else if (cle === "dynamic") h = '<div class="r" style="align-items:stretch">' + bloc("58%", "88px", "a", "opacity:.75") + '<div class="g" style="display:flex;flex-direction:column;gap:4px">' + bloc("100%", "42px") + bloc("100%", "42px") + '</div></div>';
    else if (cle === "signature") h = [0, 1, 2].map(function () { return '<div class="r">' + bloc("22px", "22px", "a") + bloc("55%", "5px") + '<span class="g"></span>' + bloc("16%", "5px", "a") + '</div>'; }).join("");
    else h = '<div class="r">' + bloc("48%", "44px") + bloc("48%", "44px") + '</div><div class="r">' + bloc("48%", "44px") + bloc("48%", "44px") + '</div>';
    return '<div class="c46-mock">' + h + '</div>';
  }
  function mockPalette(pal) {
    pal = pal || {};
    return '<div class="c46-mock" style="background:' + escapeHtml(pal.fond || "#111") + '"><i style="width:60%;height:6px;background:' + escapeHtml(pal.texte || "#fff") + '"></i><i style="width:90%;height:4px;background:' + escapeHtml(pal.doux || "#999") + '"></i>' +
      '<div style="background:' + escapeHtml(pal.carte || "#222") + ';border-radius:6px;padding:5px;flex:1;display:flex;flex-direction:column;gap:4px"><i style="width:70%;height:5px;background:' + escapeHtml(pal.texte || "#fff") + '"></i><i style="width:40%;height:4px;background:' + escapeHtml(pal.doux || "#999") + '"></i><i style="width:46%;height:12px;border-radius:99px;background:' + escapeHtml(pal.accent || "#e8a33d") + '"></i></div></div>';
  }
  function mockTdb(p) {
    if (!p || !p.fond) return '<div class="c46-mock" style="align-items:center;justify-content:center;font-size:30px">🏪</div>';
    return '<div class="c46-mock" style="background:' + p.fond + '"><div class="r">' + ["a", "", ""].map(function (x) { return '<i style="width:28%;height:8px;border-radius:6px;background:' + (x ? p.accent : p.carte2) + '"></i>'; }).join("") + '</div>' +
      '<div style="background:' + p.carte + ';border-radius:6px;padding:5px;flex:1;display:flex;flex-direction:column;gap:4px;border:1px solid rgba(127,127,127,.2)"><i style="width:60%;height:5px;background:' + p.texte + '"></i><i style="width:85%;height:4px;background:' + p.doux + '"></i><i style="width:40%;height:10px;border-radius:5px;background:' + p.accent + '"></i></div></div>';
  }
  var INFOS_DISPOSITIONS = {
    classic: ["Vue d’ensemble", "Chiffres du jour, boutons en haut"], orders: ["Colonnes par étape", "Barre d’application en bas"],
    compact: ["Liste rapide", "Compact, filtres et lignes serrées"], business: ["Chiffres clés", "Ventes sur 7 jours, menu latéral sur grand écran"],
    neon: ["Cartes visuelles", "Boutons lumineux, grandes cartes"], minimal: ["Épuré", "Texte seul, tout ce qu’il reste à faire"],
    glass: ["Verre dépoli", "Cartes translucides, coins très arrondis"], rail: ["Rail d’icônes", "Menu d’icônes fixé à gauche"],
    tiles: ["Grandes tuiles", "Menu en tuiles, comme un écran d’appli"], elegant: ["Élégant", "Titres raffinés, lignes fines, centré"],
    pro: ["Pro", "Menu latéral, cartes nettes, réglages rangés en pages"]
  };
  var INFOS_CATALOGUES = { grid: "Grille", editorial: "Éditorial", elegant: "Élégant", visual: "Visuel", framed: "Encadré", premium: "Premium", dynamic: "Dynamique", signature: "Signature" };
  /* Rangée d'aperçus qui défilent ; le choix est porté par un champ caché (même nom de réglage qu'avant). */
  function carrousel(idChamp, cle, courant, items) {
    return '<input type="hidden" id="' + idChamp + '" data-c46-apparence="' + cle + '" value="' + escapeHtml(courant) + '">' +
      '<div class="c46-pickrow" data-pick-for="' + cle + '" role="listbox">' + items.map(function (it) {
        return '<button type="button" class="c46-pick" data-pick="' + escapeHtml(it.v) + '" data-pick-key="' + cle + '" aria-pressed="' + (it.v === courant ? "true" : "false") + '">' + it.mock +
          '<b>' + escapeHtml(it.titre) + '</b>' + (it.desc ? '<small>' + escapeHtml(it.desc) + '</small>' : '') + '</button>';
      }).join("") + '</div>';
  }
  function apparenceView() {
    var T = window.Corner69Theme, st = state.settings || {};
    var ordre = T ? T.ordre.filter(function (k) { return k.indexOf("neon-") !== 0; }).concat(T.ordre.filter(function (k) { return k.indexOf("neon-") === 0; })) : [];
    var palettes = ordre.map(function (k) { return { v: k, titre: (T.palettes[k] && T.palettes[k].nom) || k, mock: mockPalette(T.palettes[k]) }; });
    var secteurActuel = st.infos && st.infos.secteur || "cafe";
    var profilActuel = T && T.secteurs && (T.secteurs[secteurActuel] || T.secteurs.cafe);
    var themeActuel = T && T.palettes && T.palettes[st.theme] ? st.theme : (profilActuel && profilActuel.palette) || "nuit-cafe";
    var paletteBoutique = T && T.palettes && T.palettes[themeActuel];
    var tdb = Object.keys(COULEURS_TDB).map(function (k) { return { v: k, titre: k === "boutique" ? "Suivre ma vitrine" : COULEURS_TDB[k].nom, desc: k === "boutique" ? "Automatique · suit chaque changement de couleurs du site" : (COULEURS_TDB[k].clair ? "Palette indépendante, claire" : "Palette indépendante, sombre"), mock: mockTdb(k === "boutique" ? paletteBoutique : COULEURS_TDB[k]) }; });
    var dispos = DISPOSITIONS.map(function (o) { var inf = INFOS_DISPOSITIONS[o[0]] || [o[1], ""]; return { v: o[0], titre: inf[0], desc: inf[1], mock: mockDispo(o[0]) }; });
    var cats = CATALOGUES.map(function (o) { return { v: o[0], titre: INFOS_CATALOGUES[o[0]] || o[1], mock: mockCatalogue(o[0]) }; });
    return '<h3>Apparence</h3><p class="c46-muted">Faites défiler et touchez un aperçu : il s’applique tout de suite à cet écran. Pensez à enregistrer pour le conserver.</p>' +
      '<label>Présentation du tableau de bord (boutons et accueil)</label>' + carrousel("c46-dash", "dashboard_layout", DISPOSITIONS.some(function (o) { return o[0] === st.dashboard_layout; }) ? st.dashboard_layout : "classic", dispos) +
      '<label>Couleurs du tableau de bord</label><p class="c46-muted">Par défaut, le tableau de bord suit les couleurs de votre vitrine. Choisissez une palette indépendante si vous préférez.</p>' + carrousel("c46-dash-col", "dashboard_palette", COULEURS_TDB[st.dashboard_palette] ? st.dashboard_palette : "boutique", tdb) +
      '<label>Palette de couleurs de la boutique (vitrine)</label>' + (palettes.length ? carrousel("c46-theme", "theme", st.theme || "nuit-cafe", palettes) : "") +
      '<label>Présentation du catalogue</label>' + carrousel("c46-cat", "catalogue_layout", CATALOGUES.some(function (o) { return o[0] === st.catalogue_layout; }) ? st.catalogue_layout : "grid", cats);
  }
  /* Couleurs propres au tableau de bord (n'affectent pas la boutique publique). */
  var COULEURS_TDB = {
    boutique: { nom: "Comme ma boutique" },
    ardoise: { nom: "Ardoise", fond: "#12161b", carte: "#1a2027", carte2: "#232b34", texte: "#eef2f6", doux: "#9aa6b2", accent: "#7aa2c8", aTexte: "#0b1118" },
    graphite: { nom: "Graphite", fond: "#141414", carte: "#1d1d1d", carte2: "#272727", texte: "#f2f2f2", doux: "#a3a3a3", accent: "#d6d6d6", aTexte: "#111111" },
    encre: { nom: "Encre", fond: "#0f1424", carte: "#161d33", carte2: "#1f2842", texte: "#eef1fa", doux: "#9aa3bf", accent: "#8ea7e6", aTexte: "#0b1020" },
    foret: { nom: "Forêt", fond: "#0f1612", carte: "#16201a", carte2: "#1e2b23", texte: "#eef5f0", doux: "#9db3a5", accent: "#8fbf9f", aTexte: "#0c140f" },
    bordeaux: { nom: "Bordeaux", fond: "#170f12", carte: "#21161a", carte2: "#2b1d22", texte: "#f7eef0", doux: "#b9a1a8", accent: "#c98b98", aTexte: "#1a0d11" },
    taupe: { nom: "Taupe", fond: "#16130f", carte: "#201c17", carte2: "#2a251f", texte: "#f4efe8", doux: "#b3a898", accent: "#c8b08a", aTexte: "#18130c" },
    papier: { nom: "Papier", clair: true, fond: "#f6f4f0", carte: "#ffffff", carte2: "#eeebe5", texte: "#1f1d1a", doux: "#6d675e", accent: "#3f5f7a", aTexte: "#ffffff" },
    lin: { nom: "Lin", clair: true, fond: "#f3efe7", carte: "#fbf9f5", carte2: "#e9e2d6", texte: "#2a241c", doux: "#7a6f60", accent: "#8a6a3f", aTexte: "#ffffff" },
    nuage: { nom: "Nuage", clair: true, fond: "#eef1f5", carte: "#ffffff", carte2: "#e3e8ef", texte: "#18202b", doux: "#5f6b7a", accent: "#4a6fa5", aTexte: "#ffffff" },
    sauge: { nom: "Sauge", clair: true, fond: "#eef2ec", carte: "#fbfcfa", carte2: "#dfe7db", texte: "#1d261c", doux: "#64725f", accent: "#5b7f5a", aTexte: "#ffffff" },
    clair_net: { nom: "Clair net", clair: true, fond: "#f1f2f4", carte: "#ffffff", carte2: "#e9ebee", texte: "#1a1c1e", doux: "#5c6670", accent: "#1a1c1e", aTexte: "#ffffff" },
    sombre_net: { nom: "Sombre net", fond: "#0f1115", carte: "#171a1f", carte2: "#22262d", texte: "#eceff3", doux: "#9aa3ae", accent: "#f2f4f7", aTexte: "#111317" },
    sable: { nom: "Sable", clair: true, fond: "#f5efe6", carte: "#fffdf9", carte2: "#ebe2d4", texte: "#2b2117", doux: "#7d6f5f", accent: "#a0744a", aTexte: "#ffffff" }
  };
  function appliquerCouleursTdb(cle) {
    var R = document.documentElement.style, p = COULEURS_TDB[cle];
    var clair = !!(p && p.clair);
    if (!p || !p.fond) {
      var T = window.Corner69Theme, st = state.settings || {};
      var secteur = st.infos && st.infos.secteur || "cafe";
      var profil = T && T.secteurs && (T.secteurs[secteur] || T.secteurs.cafe);
      var themeCle = T && T.palettes && T.palettes[st.theme] ? st.theme : (profil && profil.palette) || "nuit-cafe";
      var th = T && T.palettes && T.palettes[themeCle];
      var m = th && /^#([0-9a-f]{6})$/i.exec(th.fond || "");
      if (m) { var n = parseInt(m[1], 16); clair = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150; }
    }
    if (p && p.fond) {
      R.setProperty("--c-fond", p.fond); R.setProperty("--c-carte", p.carte); R.setProperty("--c-carte2", p.carte2);
      R.setProperty("--c-texte", p.texte); R.setProperty("--c-doux", p.doux); R.setProperty("--c-accent", p.accent);
      R.setProperty("--c-accent-texte", p.aTexte);
      document.body && (document.body.style.background = p.fond);
    }
    R.setProperty("--c46-bord", clair ? "rgba(0,0,0,.12)" : "rgba(255,255,255,.10)");
    R.setProperty("--c46-bord2", clair ? "rgba(0,0,0,.20)" : "rgba(255,255,255,.18)");
    R.setProperty("--c-bordure", clair ? "rgba(0,0,0,.12)" : "rgba(255,255,255,.10)");
    R.setProperty("--c46-champ", clair ? "#ffffff" : "rgba(0,0,0,.28)");
    R.setProperty("--c46-ok", clair ? "#2e7d4a" : "#9fe0ad");
    R.setProperty("--c46-err", clair ? "#b3261e" : "#ff9b91");
    R.setProperty("--c46-info", clair ? "#7a5a1e" : "#e8c28f");
    document.documentElement.setAttribute("data-c46-clair", clair ? "1" : "0");
  }
  /* Applique les réglages d'apparence sans toucher aux données. Valeurs inconnues ignorées. */
  function appliquerApparence(st) {
    st = st || {};
    var T = window.Corner69Theme, R = document.documentElement;
    /* La console reprend le même thème effectif que la vitrine.
       Si aucun thème explicite n'est enregistré, utiliser la palette du secteur,
       comme le fait app.js côté boutique publique. */
    var secteur = st.infos && st.infos.secteur || "cafe";
    var profilSecteur = T && T.secteurs && (T.secteurs[secteur] || T.secteurs.cafe);
    var themeEffectif = T && T.palettes && T.palettes[st.theme] ? st.theme :
      (profilSecteur && profilSecteur.palette) || "nuit-cafe";
    if (T && T.palettes && T.palettes[themeEffectif]) T.appliquer(themeEffectif);
    var dispo = DISPOSITIONS.some(function (o) { return o[0] === st.dashboard_layout; }) ? st.dashboard_layout : "classic";
    R.setAttribute("data-dashboard-layout", dispo);
    /* V177 : présentation « Pro » (option ajoutée, jamais imposée). */
    if (dispo === "pro") R.setAttribute("data-console", "pro"); else R.removeAttribute("data-console");
    if (!(st.dashboard_palette && COULEURS_TDB[st.dashboard_palette] && COULEURS_TDB[st.dashboard_palette].fond) && document.body) document.body.style.background = "";
    appliquerCouleursTdb(st.dashboard_palette || "boutique");
    if (CATALOGUES.some(function (o) { return o[0] === st.catalogue_layout; })) R.setAttribute("data-catalog-layout", st.catalogue_layout);
  }
  /* =======================================================
     V116 — RÉGLAGES DE LA BOUTIQUE EN MODE CENTRAL
     Mêmes clés que la page Réglages historique (nom, livraison, modes, contact, accueil,
     infos.canaux_client) pour que la vitrine les lise telle quelle à son ouverture.
     ======================================================= */
  var CANAUX_PUBLICS = [
    ["whatsapp", "WhatsApp", "notif", "33612345678"], ["telegram", "Telegram (pseudo)", "vitrine", "@maboutique"],
    ["phone", "Téléphone", "vitrine", "+33 6 12 34 56 78"], ["mail", "E-mail", "notif", "boutique@exemple.fr"],
    ["site", "Site web", "vitrine", "https://maboutique.fr"], ["instagram", "Instagram", "vitrine", "@maboutique"],
    ["facebook", "Facebook", "vitrine", "maboutique"], ["tiktok", "TikTok", "vitrine", "@maboutique"],
    ["snapchat", "Snapchat (pseudo)", "vitrine", "maboutique"]
  ];
  var CANAUX_CLIENT = [["telegram", "Telegram"], ["whatsapp", "WhatsApp"], ["sms", "SMS"], ["phone", "Appel téléphonique"]];
  var LIMITE_REGLAGES = 11500; /* le serveur refuse au-delà de 12000 octets */
  function valeurCanal(st, cle) {
    var l = Array.isArray(st.contact) ? st.contact : [];
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].cle === cle) return l[i].valeur || "";
    return "";
  }
  /* Un lien peut rester enregistré tout en étant masqué de la vitrine.
     Les anciennes coordonnées sans indicateur actif restent visibles par compatibilité. */
  function canalActif(st, cle) {
    var l = Array.isArray(st.contact) ? st.contact : [];
    for (var i = 0; i < l.length; i++) {
      if (l[i] && l[i].cle === cle) return l[i].actif !== false && !!String(l[i].valeur || "").trim();
    }
    return false;
  }
  function contactPublicHtml(st, c) {
    var cle = c[0], valeur = valeurCanal(st, cle);
    return '<div class="c46-contact-config">' +
      champ46("c46-r-c-" + cle, c[1], valeur) +
      '<label class="c46-gps-optin"><input id="c46-r-c-actif-' + cle + '" type="checkbox"' +
      (canalActif(st, cle) ? " checked" : "") + (valeur ? "" : " disabled") +
      '> Afficher ce lien sur ma boutique</label></div>';
  }
  function champ46(id, label, valeur, type, aide) {
    return '<label for="' + id + '">' + escapeHtml(label) + '</label><input id="' + id + '" type="' + (type === "number" ? "text" : (type || "text")) + '"' + (type === "number" ? ' inputmode="decimal"' : "") + ' value="' + escapeHtml(valeur == null ? "" : valeur) + '">' +
      (aide ? '<p class="c46-muted">' + escapeHtml(aide) + '</p>' : "");
  }
  /* V127 : studio de modèles du tableau de bord central. Le modèle et son design sont enregistrés
     dans infos.template_id / infos.template_designs, que la vitrine centrale lit déjà. */
  var POLICES = [["system", "Système"], ["serif", "Serif"], ["sans", "Sans-serif"], ["mono", "Mono"]];
  var STYLES_BOUTON = [["rounded", "Arrondi"], ["pill", "Pilule"], ["square", "Carré"]];
  var COULEURS_STUDIO = [["primary", "Couleur principale"], ["secondary", "Couleur secondaire"], ["accent", "Accent"], ["background", "Fond"], ["text", "Texte"], ["blockBackground", "Fond des blocs"], ["blockBorder", "Bordure des blocs"]];
  var NOMBRES_STUDIO = [["titleSize", "Taille des titres (18–42 px)"], ["bodySize", "Taille du texte (10–18 px)"], ["buttonRadius", "Arrondi des boutons (0–28)"], ["blockSpacing", "Espacement des blocs (8–32)"], ["blockRadius", "Arrondi des blocs (0–24)"], ["blockMargin", "Marge des blocs (0–24)"]];
  var EMOJI_ARCH = { fashion: "👗", cafe: "☕", florist: "💐", restaurant: "🍽️", artisan: "🧵", service: "💇", grocery: "🧺", tech: "💻", home: "🛋️", sport: "⚽" };
  function mockModele(t) {
    var f = t ? t.family : "", e = t ? (EMOJI_ARCH[t.architecture] || "🛍️") : "✨", h;
    if (!t) h = '<div style="flex:1;display:flex;align-items:center;justify-content:center;font-size:34px">✨</div>' + bloc("70%", "5px", "a", "margin:0 auto");
    else if (f === "editorial") h = bloc("100%", "44px", "", "background:linear-gradient(135deg,#5b5046,#2a221b)") + '<div class="r">' + bloc("38%", "30px") + '<div class="g" style="display:flex;flex-direction:column;gap:3px">' + bloc("90%", "5px", "a") + bloc("100%", "4px") + bloc("70%", "4px") + '</div></div>';
    else if (f === "signature") {
      var SIGM = { fashion: ["#0a0a0f", "#d4f24a", "#ececef"], cafe: ["#2b211b", "#e7b77d", "#fbf6ee"], florist: ["#fbf3f1", "#b9506f", "#f6e4e3"],
        restaurant: ["#0f1f19", "#c9a45c", "#1b3329"], service: ["#faf8f4", "#1d1b19", "#f1ece4"], grocery: ["#14532d", "#d9f99d", "#ffffff"] }[t.architecture] || ["#111", "#e8a33d", "#333"];
      if (t.style === "neon") SIGM = ["#050605", "#dcff4f", "#1a1f15"]; /* V279 : modèle Néon */
      if (t.style === "lumiere") SIGM = ["#f6f5f2", "#111111", "#ffffff"]; /* V306 : modèle Lumière */
      if (t.style === "minuit") SIGM = ["#09090b", "#8b7bff", "#1c1c21"]; /* V306 : modèle Minuit */
      if (t.style === "enseigne") SIGM = ["#ffffff", "#111111", "#f5f5f5"]; /* V307 : modèle Enseigne */
      if (t.style === "enseigne-noir") SIGM = ["#000000", "#ffffff", "#161616"]; /* V307 : modèle Enseigne Noir */
      h = '<div style="flex:1;border-radius:6px;background:' + SIGM[0] + ';padding:6px;display:flex;flex-direction:column;gap:4px;border:1px solid rgba(0,0,0,.15)">' +
        '<div style="height:9px;width:70%;background:' + SIGM[1] + ';border-radius:2px"></div><div style="height:5px;width:45%;background:' + SIGM[1] + ';opacity:.55;border-radius:2px"></div>' +
        '<div style="display:flex;gap:4px;margin-top:auto"><div style="flex:1;height:26px;background:' + SIGM[2] + ';border-radius:4px"></div><div style="flex:1;height:26px;background:' + SIGM[2] + ';border-radius:4px"></div></div></div>';
    }
    else if (f === "minimal") h = '<div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:0 8px">' + bloc("50%", "5px", "a") + bloc("80%", "3px") + bloc("100%", "1px") + bloc("80%", "3px") + bloc("100%", "1px") + '</div>';
    else if (f === "immersive") h = '<div style="flex:1;border-radius:6px;background:linear-gradient(170deg,color-mix(in srgb,var(--c-accent,#e8a33d) 70%,#000),#1b1612);display:flex;flex-direction:column;justify-content:flex-end;padding:6px;gap:3px">' + bloc("60%", "6px", "", "background:#fff") + bloc("34%", "10px", "a", "border-radius:6px") + '</div>';
    else if (f === "masonry") h = '<div class="r" style="align-items:stretch;flex:1"><div class="g" style="display:flex;flex-direction:column;gap:4px">' + bloc("100%", "52px") + bloc("100%", "30px", "a", "opacity:.7") + '</div><div class="g" style="display:flex;flex-direction:column;gap:4px">' + bloc("100%", "28px", "a", "opacity:.5") + bloc("100%", "54px") + '</div></div>';
    else h = bloc("100%", "54px", "", "background:linear-gradient(135deg,#3a3129,#14100c);border:1px solid var(--c-accent,#e8a33d)") + bloc("40%", "3px", "a", "margin:2px auto") + '<div class="r">' + bloc("48%", "22px") + bloc("48%", "22px") + '</div>';
    return '<div class="c46-mock" style="position:relative">' + h + '<span style="position:absolute;top:5px;right:6px;font-size:15px">' + e + '</span></div>';
  }
  /* V189 : modèles proposés à cette boutique, réglés par ShopTavitrine dans l'administration
     (modèles retirés de la galerie, modèles conseillés, choix limité à une activité ou au modèle attribué).
     Le serveur refait la même vérification à l'enregistrement ; le modèle déjà en place reste toujours proposé. */
  function reglesModeles() {
    var m = tenant && tenant.modeles;
    if (!m || typeof m !== "object") return { autorises: "tous", attribue: "", caches: [], conseilles: [] };
    return {
      autorises: ["tous", "activite", "attribue"].indexOf(m.autorises) >= 0 ? m.autorises : "tous",
      attribue: typeof m.attribue === "string" ? m.attribue : "",
      caches: Array.isArray(m.caches) ? m.caches : [],
      conseilles: Array.isArray(m.conseilles) ? m.conseilles : []
    };
  }
  function modelePropose(t, courant) {
    if (!t || t.custom) return false;
    if (t.id === courant) return true;
    var R = reglesModeles(), TP = window.Corner69Templates, a = R.attribue && TP ? TP.get(R.attribue) : null;
    if (a && t.id === a.id) return true;
    if (R.caches.indexOf(t.id) >= 0) return false;
    if (R.autorises === "attribue" && a) return false;
    if (R.autorises === "activite" && a) return t.architecture === a.architecture;
    return true;
  }
  function activitesProposees(courant) {
    var TP = window.Corner69Templates;
    return TP ? Object.keys(TP.architectures).filter(function (a) {
      return TP.list.some(function (t) { return t.architecture === a && modelePropose(t, courant); });
    }) : [];
  }
  function rangeeModeles(arch, courant) {
    var TP = window.Corner69Templates, R = reglesModeles();
    var liste = TP ? TP.list.filter(function (t) { return t.architecture === arch && modelePropose(t, courant); }) : [];
    /* V307 : filtre « Clairs / Sombres » (le modèle en place reste toujours visible). */
    if (state.tplTon === "clair" || state.tplTon === "sombre") liste = liste.filter(function (t) { return t.ton === state.tplTon || t.id === courant; });
    liste.sort(function (x, y) { return (R.conseilles.indexOf(y.id) >= 0) - (R.conseilles.indexOf(x.id) >= 0); });
    var attribue = R.attribue && TP ? TP.get(R.attribue) : null;
    var items = [{ v: "", titre: "Automatique", desc: attribue ? "Le modèle préparé pour votre boutique" : "Le modèle conseillé pour votre activité", mock: mockModele(attribue) }].concat(liste.map(function (t) {
      return { v: t.id, titre: (R.conseilles.indexOf(t.id) >= 0 ? "⭐ " : "") + (t.signature ? "Signature · " : "") + (t.familyName || t.name), desc: R.conseilles.indexOf(t.id) >= 0 ? "Conseillé · " + (t.description || "") : (t.description || ""), mock: mockModele(t) };
    }));
    return items.map(function (it) {
      return '<button type="button" class="c46-pick" data-pick="' + escapeHtml(it.v) + '" data-pick-key="template" aria-pressed="' + (it.v === courant ? "true" : "false") + '">' + it.mock +
        '<b>' + escapeHtml(it.titre) + '</b><small>' + escapeHtml(it.desc) + '</small></button>';
    }).join("");
  }
  function choixModeles(tid, secteur) {
    var TP = window.Corner69Templates;
    if (!TP) return "";
    var actuel = tid && TP.get(tid);
    var activites = activitesProposees(tid || "");
    var attribue = reglesModeles().attribue && TP.get(reglesModeles().attribue);
    var arch = state.tplArch || (actuel && actuel.architecture) || (attribue && attribue.architecture) || TP.getSector(secteur || tenant.secteur || "");
    if (activites.length && activites.indexOf(arch) < 0) arch = activites[0];
    state.tplArch = arch;
    var chips = activites.map(function (a) {
      return '<button type="button" class="c46-chip' + (a === arch ? " on" : "") + '" data-c46-arch="' + a + '">' + (EMOJI_ARCH[a] || "") + " " + escapeHtml(TP.architectures[a].name) + '</button>';
    }).join("");
    var tons = [["", "Tous les styles"], ["clair", "☀️ Clairs"], ["sombre", "🌙 Sombres"]].map(function (o) {
      return '<button type="button" class="c46-chip' + ((state.tplTon || "") === o[0] ? " on" : "") + '" data-c46-ton="' + o[0] + '" aria-pressed="' + ((state.tplTon || "") === o[0]) + '">' + o[1] + '</button>';
    }).join("");
    return (activites.length > 1 ? '<div class="c46-chips" role="tablist" aria-label="Activité">' + chips + '</div>' : "") +
      '<div class="c46-chips c46-chips-ton" aria-label="Style">' + tons + '</div>' +
      '<div class="c46-pickrow" data-pick-for="template" id="c46-tpl-row">' + rangeeModeles(arch, tid || "") + '</div>' +
      '<p class="c46-muted">' + (activites.length > 1 ? "Faites défiler et touchez un modèle. Les pastilles au-dessus montrent les modèles d’autres activités." : "Faites défiler et touchez un modèle. Ce sont les modèles préparés pour votre boutique.") + '</p>';
  }
  /* V193 : variantes du bouton d'ajout du catalogue (le « + » des cartes produit). */
  var BOUTONS_AJOUT = [["", "Selon le modèle", ""], ["rond", "Rond", "+"], ["carre", "Carré", "+"], ["contour", "Contour", "+"],
    ["pilule", "Pilule", "+ Ajouter"], ["panier", "Panier", ""], ["plein", "Pleine largeur", "Ajouter au panier"], ["texte", "Lien", "+ Ajouter"]];
  function apercuBouton(v, lib) {
    var acc = "var(--c46-accent,#b8ff45)", txt = "#10150a", st;
    if (v === "rond") st = "width:26px;height:26px;border-radius:50%;background:" + acc + ";color:" + txt;
    else if (v === "carre") st = "width:26px;height:26px;border-radius:8px;background:" + acc + ";color:" + txt;
    else if (v === "contour") st = "width:26px;height:26px;border-radius:50%;border:1.5px solid " + acc + ";color:" + acc;
    else if (v === "pilule") st = "padding:0 10px;height:24px;border-radius:999px;background:" + acc + ";color:" + txt + ";font-size:10.5px";
    else if (v === "panier") st = "width:28px;height:28px;border-radius:50%;background:" + acc + ";color:" + txt;
    else if (v === "plein") st = "width:100%;height:24px;border-radius:8px;background:" + acc + ";color:" + txt + ";font-size:10.5px";
    else if (v === "texte") st = "color:" + acc + ";text-decoration:underline;font-size:11px";
    else st = "width:26px;height:26px;border-radius:9px;background:rgba(255,255,255,.18);color:inherit";
    var bouton = v === "panier" ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1.3 12H6.3z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>' : escapeHtml(lib || "+");
    return '<div class="c46-mock" style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:6px;padding:10px">' +
      '<b style="font-size:13px">12,90 €</b><span style="display:inline-grid;place-items:center;font-weight:800;' + st + '">' + bouton + '</span></div>';
  }
  function choixBoutonAjout(courant) {
    return '<label>Bouton d’ajout au panier (catalogue)</label><input type="hidden" id="c46-r-bouton" data-c46-apparence="bouton" value="' + escapeHtml(courant) + '">' +
      '<div class="c46-pickrow" data-pick-for="bouton">' + BOUTONS_AJOUT.map(function (b) {
        return '<button type="button" class="c46-pick" data-pick="' + b[0] + '" data-pick-key="bouton" aria-pressed="' + (b[0] === courant ? "true" : "false") + '">' + apercuBouton(b[0], b[2]) +
          '<b>' + escapeHtml(b[1]) + '</b><small>' + (b[0] ? "Sur toutes les cartes produit" : "Le bouton prévu par le modèle") + '</small></button>';
      }).join("") + '</div>';
  }
  /* V189 : retour au modèle utilisé avant le dernier changement enregistré. */
  function retourModele(infos, tid) {
    var TP = window.Corner69Templates, prec = typeof infos.template_precedent === "string" ? infos.template_precedent : null;
    if (prec === null || prec === tid || !TP) return "";
    var t = prec ? TP.get(prec) : null;
    if (prec && !modelePropose(t, tid)) return "";
    return '<div class="c46-actions"><button type="button" class="c46-secondary" data-c46-tpl-retour="' + escapeHtml(prec) + '">↩️ Revenir au modèle précédent : ' + escapeHtml(t ? t.name : "Automatique") + '</button></div>';
  }
  /* V285 : palettes des modèles Streetwear et Néon (couleurs propres au modèle, que le studio ne change pas). */
  function apercuPalette(v, nom) {
    var fond = v ? v["--c-pm-fond"] : "#0a0a0f", carte = v ? v["--c-pm-carte"] : "#14141b", acc = v ? v["--c-pm-accent"] : "#d4f24a", txt = v ? v["--c-pm-accent-texte"] : "#0b0b0b";
    return '<span class="c46-pal-mock" style="background:' + fond + '"><span class="c46-pal-mock__titre">' + escapeHtml(nom) + '<i style="color:' + acc + '">69</i></span>' +
      '<span class="c46-pal-mock__carte" style="background:' + carte + '"></span><span class="c46-pal-mock__btn" style="background:' + acc + ';color:' + txt + '">Ajouter</span></span>';
  }
  function blocPalette(tid, choix) {
    var PM = window.STVPalettesModeles;
    if (!PM || !PM.famille(tid)) return "";
    var c = PM.normaliser(choix), id = c ? c.id : "", acc = c && c.accent ? c.accent : "#ff7a1a";
    var origine = PM.ORIGINE[PM.famille(tid)];
    var nomModele = PM.famille(tid) === "neon" ? "Néon" : "Streetwear";
    var boutons = PM.PALETTES.map(function (p) {
      var v = p.id === "perso" ? PM.valeurs({ id: "perso", accent: acc }) : (p.id ? PM.valeurs({ id: p.id }) : { "--c-pm-fond": origine.fond, "--c-pm-carte": origine.carte, "--c-pm-accent": origine.accent, "--c-pm-accent-texte": PM.texteSur(origine.accent) });
      return '<button type="button" class="c46-pal" data-c46-pal="' + p.id + '" aria-pressed="' + (p.id === id ? "true" : "false") + '">' + apercuPalette(v, "ABC") +
        '<b>' + escapeHtml(p.nom) + '</b>' + (p.sous ? '<small>' + escapeHtml(p.sous) + '</small>' : '') + '</button>';
    }).join("");
    return '<p class="c46-pal-titre">🎨 Couleurs du modèle ' + nomModele + '</p><p class="c46-muted">Ce modèle a ses propres couleurs, toujours sur fond sombre. Choisissez une palette : toute votre vitrine suit (boutons, prix, menus, écran de chargement).</p>' +
      '<input type="hidden" id="c46-r-pal" value="' + escapeHtml(id) + '"><div class="c46-pal-grille" role="group" aria-label="Palette du modèle">' + boutons + '</div>' +
      '<div class="c46-pal-perso" id="c46-pal-perso"' + (id === "perso" ? "" : " hidden") + '><label for="c46-r-pal-accent">Ma couleur d’accent</label>' +
      '<input id="c46-r-pal-accent" type="color" value="' + escapeHtml(acc) + '"><p class="c46-muted" id="c46-pal-alerte" role="status">' + alertePalette(acc) + '</p></div>';
  }
  function alertePalette(acc) {
    var PM = window.STVPalettesModeles;
    return PM && !PM.lisible(acc) ? "⚠️ Cette couleur est trop sombre : elle se verra mal sur le fond noir. Choisissez une teinte plus vive ou plus claire." : "Le fond de la vitrine est légèrement teinté de cette couleur.";
  }
  function majPalettePerso() {
    var PM = window.STVPalettesModeles, champ = document.getElementById("c46-r-pal-accent"), bouton = document.querySelector('[data-c46-pal="perso"]');
    if (!PM || !champ) return;
    if (bouton) { var m = bouton.querySelector(".c46-pal-mock"); if (m) m.outerHTML = apercuPalette(PM.valeurs({ id: "perso", accent: champ.value }), "ABC"); }
    var al = document.getElementById("c46-pal-alerte"); if (al) al.textContent = alertePalette(champ.value);
  }
  function choisirPalette(id) {
    var champ = document.getElementById("c46-r-pal"); if (!champ) return;
    champ.value = id;
    Array.prototype.forEach.call(document.querySelectorAll("[data-c46-pal]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-c46-pal") === id ? "true" : "false"); });
    var perso = document.getElementById("c46-pal-perso"); if (perso) perso.hidden = id !== "perso";
    champ.dispatchEvent(new Event("change", { bubbles: true })); /* « Enregistrer les modifications » apparaît */
  }
  function studioView(st) {
    var TD = window.Corner69TemplateDesign, TP = window.Corner69Templates;
    if (!TD) return "";
    var infos = st.infos || {}, tid = infos.template_id || "";
    var modeles = TP ? TP.list.filter(function (t) { return !t.custom; }).map(function (t) { return [t.id, t.name]; }) : [];
    var enreg = infos.template_designs && tid && infos.template_designs[tid];
    var enregInactif = infos.template_designs_inactifs && tid && infos.template_designs_inactifs[tid];
    var d = TD.normalize(enreg || enregInactif || null);
    return '<h3>Modèle et studio visuel</h3><p class="c46-muted">Choisissez le modèle de votre vitrine, puis personnalisez-le. Sans personnalisation cochée, la vitrine garde la palette et le style du modèle.</p>' +
      '<div id="c46-studio-preview" class="c46-studio-preview" style="margin:10px 0 14px" aria-label="Aperçu de la vitrine" role="img"></div>' +
      '<label>Modèle de la vitrine</label><input type="hidden" id="c46-r-tpl" data-c46-apparence="template" value="' + escapeHtml(tid) + '">' + choixModeles(tid, infos.secteur) + retourModele(infos, tid) +
      '<div id="c46-pal-bloc">' + blocPalette(tid, infos.palette_modele) + '</div>' + choixBoutonAjout(typeof infos.bouton_ajout === "string" ? infos.bouton_ajout : "") +
      '<p class="c46-muted">Les modèles « Signature » ont leur propre style complet (police, mise en page, couleurs) : la personnalisation ci-dessous ne s’applique pas à eux.</p>' +
      '<label class="c46-gps-optin"><input id="c46-r-d-actif" type="checkbox"' + (enreg ? " checked" : "") + '> Personnaliser le design de ce modèle</label>' +
      '<h4>Couleurs</h4>' + COULEURS_STUDIO.map(function (c) { return '<label for="c46-r-d-' + c[0] + '">' + c[1] + '</label><input id="c46-r-d-' + c[0] + '" type="color" value="' + escapeHtml(d[c[0]]) + '">'; }).join("") +
      '<h4>Police et boutons</h4><label for="c46-r-d-font">Police</label><select id="c46-r-d-font">' + optionsListe(POLICES, d.font) + '</select>' +
      '<label for="c46-r-d-buttonStyle">Style des boutons</label><select id="c46-r-d-buttonStyle">' + optionsListe(STYLES_BOUTON, d.buttonStyle) + '</select>' +
      '<h4>Tailles et espacements</h4>' + NOMBRES_STUDIO.map(function (c) { return champ46("c46-r-d-" + c[0], c[1], d[c[0]], "number"); }).join("") +
      '<h4>Disposition</h4><label for="c46-r-d-productColumns">Colonnes de produits</label><select id="c46-r-d-productColumns">' + optionsListe([["2", "2 colonnes"], ["3", "3 colonnes"]], String(d.productColumns)) + '</select>' +
      '<label class="c46-gps-optin"><input id="c46-r-d-showWorkflow" type="checkbox"' + (d.showWorkflow ? " checked" : "") + '> Afficher le parcours de commande</label>' +
      '<label for="c46-r-d-workflowPosition">Position du parcours</label><select id="c46-r-d-workflowPosition">' + optionsListe([["before", "Avant le catalogue"], ["after", "Après le catalogue"]], d.workflowPosition) + '</select>';
  }
  /* Aperçu en direct : maquette de vitrine dessinée avec les valeurs du formulaire (rien n'est enregistré). */
  function designDuFormulaire() {
    var TD = window.Corner69TemplateDesign, v = {};
    COULEURS_STUDIO.forEach(function (c) { v[c[0]] = txt46("c46-r-d-" + c[0]); });
    NOMBRES_STUDIO.forEach(function (c) { v[c[0]] = parseFloat(String(txt46("c46-r-d-" + c[0])).replace(",", ".")); });
    v.font = txt46("c46-r-d-font"); v.buttonStyle = txt46("c46-r-d-buttonStyle"); v.productColumns = txt46("c46-r-d-productColumns");
    v.showWorkflow = ck46("c46-r-d-showWorkflow"); v.workflowPosition = txt46("c46-r-d-workflowPosition");
    return TD.normalize(v);
  }
  function majApercuStudio() {
    var zone = document.getElementById("c46-studio-preview"), TD = window.Corner69TemplateDesign;
    if (!zone || !TD || !document.getElementById("c46-r-d-actif")) return;
    if (!ck46("c46-r-d-actif")) {
      var TPm = window.Corner69Templates, tm = TPm && txt46("c46-r-tpl") ? TPm.get(txt46("c46-r-tpl")) : null;
      zone.innerHTML = '<div class="c46-tpl-big">' + mockModele(tm) + '</div><p class="c46-muted" style="margin:6px 0 0;text-align:center"><b>' + escapeHtml(tm ? tm.name : "Modèle automatique") + '</b><br>Aucune personnalisation : la vitrine garde le style du modèle. Cochez « Personnaliser » pour ajuster les couleurs et les tailles.</p>';
      return;
    }
    var d = designDuFormulaire();
    var polices = { system: "system-ui, -apple-system, sans-serif", serif: "Georgia, 'Times New Roman', serif", sans: "Arial, Helvetica, sans-serif", mono: "'Courier New', monospace" };
    var rb = d.buttonStyle === "pill" ? 999 : d.buttonStyle === "square" ? 0 : d.buttonRadius;
    var carte = function (nom, prix) {
      return '<div style="background:' + d.blockBackground + ';border:1px solid ' + d.blockBorder + ';border-radius:' + d.blockRadius + 'px;padding:10px;color:' + d.text + '">' +
        '<div style="height:44px;border-radius:' + Math.max(0, d.blockRadius - 4) + 'px;background:' + d.secondary + ';opacity:.25;margin-bottom:8px"></div>' +
        '<div style="font-size:' + d.bodySize + 'px;font-weight:600">' + nom + '</div><div style="font-size:' + d.bodySize + 'px;color:' + d.secondary + ';margin-bottom:8px">' + prix + '</div>' +
        '<span style="display:inline-block;background:' + d.accent + ';color:#fff;border-radius:' + rb + 'px;padding:5px 12px;font-size:' + d.bodySize + 'px">Ajouter</span></div>';
    };
    var parcours = d.showWorkflow ? '<div style="display:flex;gap:6px;font-size:' + d.bodySize + 'px;color:' + d.secondary + ';margin:' + d.blockSpacing + 'px 0">① Choisir → ② Commander → ③ Suivre</div>' : "";
    var grille = '<div style="display:grid;grid-template-columns:repeat(' + d.productColumns + ',1fr);gap:' + d.blockSpacing + 'px">' + carte("Produit A", "12,00 €") + carte("Produit B", "8,50 €") + (d.productColumns === "3" ? carte("Produit C", "15,00 €") : "") + '</div>';
    zone.innerHTML = '<div style="background:' + d.background + ';color:' + d.text + ';font-family:' + (polices[d.font] || polices.system) + ';padding:' + (12 + d.blockMargin) + 'px;border-radius:12px;border:1px solid ' + d.blockBorder + '">' +
      '<div style="font-size:' + d.titleSize + 'px;font-weight:700;color:' + d.primary + ';line-height:1.15;margin-bottom:6px">Ma boutique</div>' +
      (d.workflowPosition === "before" ? parcours : "") + grille + (d.workflowPosition === "after" ? parcours : "") + '</div>';
  }
  function collecterStudio(infos) {
    if (document.getElementById("c46-r-hero-titre")) { infos.hero_titre = txt46("c46-r-hero-titre").slice(0, 60); infos.pastilles = [0, 1, 2].map(function (k) { return { b: txt46("c46-r-pa" + k + "-b").slice(0, 14), s: txt46("c46-r-pa" + k + "-s").slice(0, 34) }; }); infos.hero_accent = txt46("c46-r-hero-accent").slice(0, 60); if (document.getElementById("c46-r-pa-taille")) { var paT = txt46("c46-r-pa-taille"), paP = txt46("c46-r-pa-police"), paE = txt46("c46-r-pa-effet"); infos.pastilles_style = { taille: /^(petite|normale|grande|tres-grande)$/.test(paT) ? paT : "normale", police: /^(modele|moderne|ronde|impact|epaisse|elegante|classique)$/.test(paP) ? paP : "modele", effet: /^(aucun|compteur|apparition|brillance|lueur)$/.test(paE) ? paE : "aucun" }; } var cbBandeau = document.getElementById("c46-r-bandeau"); if (cbBandeau) infos.bandeau_actif = !!cbBandeau.checked;
      /* V292 : style de la bannière — photo (comme avant), diaporama ou vidéo en fond. */
      var modeBandeau = txt46("c46-r-bandeau-mode"); if (/^(photo|diaporama|video)$/.test(modeBandeau)) infos.bandeau_mode = modeBandeau;
      var vitesse = Number(txt46("c46-r-bandeau-vitesse")); if (vitesse >= 3 && vitesse <= 10) infos.bandeau_vitesse = vitesse;
      /* V300 : aperçu du lien partagé. */
      if (document.getElementById("c46-r-apercu-texte")) infos.apercu_texte = txt46("c46-r-apercu-texte").replace(/\s+/g, " ").slice(0, 200);
      var apImg = txt46("c46-r-apercu-image"); if (/^(banniere|logo|produit)$/.test(apImg)) infos.apercu_image = apImg;
      /* V299 : cadrage des photos du catalogue. */
      var cadrage = txt46("c46-r-photo-cadrage"); if (cadrage === "remplir" || cadrage === "entiere") infos.photos_cadrage = cadrage; }
    if (!document.getElementById("c46-r-tpl")) return infos;
    var TD = window.Corner69TemplateDesign, tid = txt46("c46-r-tpl");
    var avant = typeof infos.template_id === "string" ? infos.template_id : "";
    if (tid !== avant) infos.template_precedent = avant;   /* V189 : permet « Revenir au modèle précédent » */
    infos.template_id = tid;
    /* V285 : palette du modèle (le bloc n'existe que pour Streetwear et Néon ; sinon le choix précédent est gardé). */
    if (document.getElementById("c46-r-pal") && window.STVPalettesModeles) {
      infos.palette_modele = window.STVPalettesModeles.normaliser({ id: txt46("c46-r-pal"), accent: txt46("c46-r-pal-accent") }) || null;
    }
    if (document.getElementById("c46-r-bouton")) {
      var bt = txt46("c46-r-bouton");
      if (BOUTONS_AJOUT.some(function (b) { return b[0] === bt; })) infos.bouton_ajout = bt;
    }
    var designs = Object.assign({}, infos.template_designs || {});
    var designsInactifs = Object.assign({}, infos.template_designs_inactifs || {});
    if (tid && TD && ck46("c46-r-d-actif")) {
      var v = {};
      COULEURS_STUDIO.forEach(function (c) { v[c[0]] = txt46("c46-r-d-" + c[0]); });
      NOMBRES_STUDIO.forEach(function (c) { v[c[0]] = parseFloat(String(txt46("c46-r-d-" + c[0])).replace(",", ".")); });
      v.font = txt46("c46-r-d-font"); v.buttonStyle = txt46("c46-r-d-buttonStyle"); v.productColumns = txt46("c46-r-d-productColumns");
      v.showWorkflow = ck46("c46-r-d-showWorkflow"); v.workflowPosition = txt46("c46-r-d-workflowPosition");
      designs[tid] = TD.normalize(v);
      delete designsInactifs[tid];
    } else if (tid && designs[tid]) {
      /* Désactiver masque le design sans le supprimer : il pourra être réactivé. */
      designsInactifs[tid] = designs[tid];
      delete designs[tid];
    }
    infos.template_designs = designs;
    infos.template_designs_inactifs = designsInactifs;
    return infos;
  }
  /* V161 : préchargeur personnalisé (logo ou photo du commerçant, style d'animation, tailles, couleurs). */
  var FONDS_PL = ["#000000", "#0b0908", "#111827", "#1e1b4b", "#ffffff", "#f5efe6", "#fde68a", "#fbcfe8"];
  function cochePl(id, texte, on) { return '<label class="c46-gps-optin"><input id="' + id + '" type="checkbox"' + (on ? " checked" : "") + '> ' + escapeHtml(texte) + '</label>'; }
  function curseurPl(id, label, min, max, pas, val, unite) {
    return '<div class="c46-curseur"><label for="' + id + '">' + escapeHtml(label) + ' <b data-val-for="' + id + '">' + val + ' ' + unite + '</b></label>' +
      '<div class="c46-curseur-l"><button type="button" class="c46-pas" data-pas="' + id + '" data-d="-1" aria-label="Diminuer">−</button>' +
      '<input id="' + id + '" type="range" min="' + min + '" max="' + max + '" step="' + pas + '" value="' + val + '" data-unite="' + unite + '">' +
      '<button type="button" class="c46-pas" data-pas="' + id + '" data-d="1" aria-label="Augmenter">+</button></div></div>';
  }
  function pastillesPl(cle, courant, liste, libelleDefaut, idPerso) {
    return '<input type="hidden" id="c46-r-pl-' + cle + '" value="' + escapeHtml(courant) + '"><div class="c46-pl-pastilles" data-pl-groupe="' + cle + '">' +
      '<button type="button" class="c46-pl-past c46-pl-past--auto" data-pl-val="" data-pl-cible="' + cle + '" aria-pressed="' + (!courant) + '">' + escapeHtml(libelleDefaut) + '</button>' +
      liste.map(function (c) { return '<button type="button" class="c46-pl-past" data-pl-val="' + c + '" data-pl-cible="' + cle + '" style="background:' + c + '" aria-pressed="' + (courant === c) + '" aria-label="' + c + '"></button>'; }).join("") +
      '<label class="c46-pl-past c46-pl-past--perso" title="Autre couleur">🎨<input id="' + idPerso + '" data-pl-cible="' + cle + '" type="color" value="' + (courant || "#e8a33d") + '"></label></div>';
  }
  function prechargeurView(st) {
    var P = window.STVPrechargeur;
    if (!P) return "";
    var brut = st.prechargeur || {}, c = P.normaliser(brut);
    var img = brut.image && typeof brut.image === "object" && brut.image.path ? { path: brut.image.path, url: brut.image.url } : null;
    return '<h3>Préchargeur</h3><div class="c46-live" data-live="prechargeur" aria-label="Aperçu du préchargeur"></div>' +
      '<p class="c46-muted">L’écran qui s’affiche pendant l’ouverture de votre boutique. Déposez votre logo ou une photo, choisissez une animation et réglez les tailles.</p>' +
      cochePl("c46-r-pl-actif", "Activer mon préchargeur", c.actif) +
      '<input type="hidden" id="c46-r-pl-image" value="' + escapeHtml(img ? JSON.stringify(img) : "") + '">' +
      '<div class="c46-upload"><label class="c46-upload-btn" for="c46-pl-file">📷 Déposer mon logo ou ma photo</label>' +
      '<input id="c46-pl-file" class="c46-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif">' +
      '<button type="button" class="c46-upload-btn" data-c46="pl-retirer"' + (img ? '' : ' hidden') + '>🗑️ Retirer l’image</button></div>' +
      '<p class="c46-muted">Sans image, l’initiale de votre boutique est affichée. Une image carrée donne le meilleur rendu.</p>' +
      '<h4>Logo sur la boutique</h4><p class="c46-muted">Ces trois interrupteurs utilisent le logo déposé ci-dessus. Ils sont désactivés tant que vous ne les cochez pas.</p>' +
      cochePl("c46-r-logo-fond", "Mettre mon logo en arrière-plan de la boutique", ((st.infos || {}).logo_fond === true)) +
      cochePl("c46-r-logo-theme", "Adapter les couleurs du site à mon logo", ((st.infos || {}).theme_logo === true)) +
      cochePl("c46-r-logo-banniere", "Afficher une bannière avec mon logo en haut de l’accueil", ((st.infos || {}).banniere_logo === true)) +
      '<p class="c46-muted">Le fond affiche votre logo en filigrane discret. La bannière montre votre logo, le nom et le slogan de la boutique dans la carte d’accueil. L’adaptation reprend la couleur dominante de votre logo pour les boutons, les prix et les fonds, en gardant votre choix clair ou sombre. Pensez à enregistrer.</p>' +
      '<h4>Animation</h4><input type="hidden" id="c46-r-pl-style" value="' + escapeHtml(c.style) + '">' +
      '<div class="c46-pickrow c46-pl-styles" data-live="prechargeur-styles" role="listbox" aria-label="Styles de préchargeur"></div>' +
      '<label for="c46-r-pl-forme">Forme du logo</label><select id="c46-r-pl-forme">' + optionsListe(P.FORMES, c.forme) + '</select>' +
      curseurPl("c46-r-pl-tl", "Taille du logo", 40, 240, 4, c.taille_logo, "px") +
      curseurPl("c46-r-pl-ta", "Taille de l’animation", 50, 200, 5, c.taille, "%") +
      '<label>Couleur de l’animation</label>' + pastillesPl("couleur", c.couleur, P.COULEURS, "Couleur de la boutique", "c46-pl-couleur-perso") +
      '<label>Fond de l’écran</label>' + pastillesPl("fond", c.fond, FONDS_PL, "Fond de la boutique", "c46-pl-fond-perso") +
      cochePl("c46-r-pl-nom", "Afficher le nom de la boutique sous le logo", c.nom) +
      '<div class="c46-actions"><button type="button" data-c46="pl-plein">▶ Voir en plein écran</button></div>';
  }
  function cfgPrechargeurForm() {
    var img = null; try { img = JSON.parse(valChamp("c46-r-pl-image") || "null"); } catch (e) { img = null; }
    return {
      actif: valChamp("c46-r-pl-actif") === true, style: valChamp("c46-r-pl-style") || "anneau", forme: valChamp("c46-r-pl-forme") || "arrondi",
      image: img && img.path ? { path: String(img.path).slice(0, 300), url: String(img.url || "").slice(0, 500) } : null,
      taille_logo: Number(valChamp("c46-r-pl-tl")) || 112, taille: Number(valChamp("c46-r-pl-ta")) || 100,
      couleur: valChamp("c46-r-pl-couleur"), fond: valChamp("c46-r-pl-fond"), nom: valChamp("c46-r-pl-nom") === true
    };
  }
  /* V289 : son de la boutique — dépôt d'un son, volume, durée, déclenchements, boucle, une fois par visite.
     Enregistré dans infos.son ; joué sur la vitrine par son-boutique.js (bouton pour couper toujours proposé au client). */
  var DECLENCHEURS_SON = [["arrivee", "À l’arrivée sur la boutique"], ["panier", "Quand un article est ajouté au panier"],
    ["fiche", "Quand une fiche produit s’ouvre"], ["commande", "Quand une commande est validée"]];
  var DUREES_SON = [["0", "Son entier"], ["3", "3 secondes"], ["5", "5 secondes"], ["10", "10 secondes"], ["15", "15 secondes"], ["20", "20 secondes"],
    ["30", "30 secondes"], ["45", "45 secondes"], ["60", "1 minute"], ["90", "1 min 30"], ["120", "2 minutes"]];
  var SON_MAX_OCTETS = 10 * 1024 * 1024;
  var SON_TYPES = /^audio\/(mpeg|mp4|x-m4a|aac|ogg|wav|x-wav|webm)$/i;
  function sonView(st) {
    var s = (st.infos || {}).son || {};
    var fich = s.url ? { url: s.url, path: s.path || "", nom: s.nom || "" } : null;
    var dec = Array.isArray(s.declencheurs) ? s.declencheurs : ["arrivee"];
    var duree = DUREES_SON.some(function (d) { return d[0] === String(s.duree || 0); }) ? String(s.duree || 0) : "0";
    return '<h3>Son de la boutique</h3>' +
      '<p class="c46-muted">Un jingle à l’arrivée, une musique d’ambiance ou un petit son quand un client ajoute un article. Sur la boutique, un bouton 🔊 permet toujours au client de couper le son.</p>' +
      cochePl("c46-r-son-actif", "Activer le son sur ma boutique", s.actif === true) +
      '<input type="hidden" id="c46-r-son" value="' + escapeHtml(fich ? JSON.stringify(fich) : "") + '">' +
      '<div class="c46-son-fichier"><span class="c46-son-ico" aria-hidden="true">🎵</span><span id="c46-son-nom">' + (fich ? escapeHtml(fich.nom || "Mon son") : "Aucun son déposé") + '</span></div>' +
      '<div class="c46-upload c46-son-actions"><label class="c46-upload-btn" for="c46-son-file">🎵 ' + (fich ? "Remplacer mon son" : "Déposer mon son") + '</label>' +
      '<input id="c46-son-file" class="c46-file" type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/x-wav,audio/webm,.mp3,.m4a,.aac,.ogg,.wav">' +
      '<button type="button" class="c46-upload-btn" data-c46="son-ecouter"' + (fich ? '' : ' hidden') + '>▶ Écouter avec ces réglages</button>' +
      '<button type="button" class="c46-upload-btn" data-c46="son-retirer"' + (fich ? '' : ' hidden') + '>🗑️ Retirer le son</button></div>' +
      '<p class="c46-muted">MP3, M4A, AAC, OGG ou WAV, 10 Mo maximum. Utilisez un son dont vous avez les droits : votre propre musique ou un son libre de droits.</p>' +
      '<p class="c46-son-titre">Quand jouer le son ?</p>' +
      DECLENCHEURS_SON.map(function (d) { return cochePl("c46-r-son-d-" + d[0], d[1], dec.indexOf(d[0]) >= 0); }).join("") +
      '<p class="c46-muted">À l’arrivée, le son démarre dès que le client touche l’écran : les téléphones bloquent le son avant ce premier geste.</p>' +
      curseurPl("c46-r-son-volume", "Volume", 5, 100, 5, Math.min(100, Math.max(5, Number(s.volume) || 60)), "%") +
      '<label for="c46-r-son-duree">Durée de lecture</label><select id="c46-r-son-duree">' + optionsListe(DUREES_SON, duree) + '</select>' +
      cochePl("c46-r-son-boucle", "Musique d’ambiance : rejouer en boucle tant que le client est sur la boutique (son d’arrivée, durée « Son entier »)", s.boucle === true) +
      cochePl("c46-r-son-une-fois", "Son d’arrivée une seule fois par visite", s.une_fois !== false) +
      cochePl("c46-r-son-fondu", "Baisser le son en douceur à la fin", s.fondu !== false);
  }
  function cfgSonForm() {
    var f = null; try { f = JSON.parse(valChamp("c46-r-son") || "null"); } catch (e) { f = null; }
    var dec = DECLENCHEURS_SON.map(function (d) { return d[0]; }).filter(function (k) { return valChamp("c46-r-son-d-" + k) === true; });
    return {
      actif: valChamp("c46-r-son-actif") === true && !!(f && f.url), url: f && f.url ? String(f.url).slice(0, 500) : "", path: f && f.path ? String(f.path).slice(0, 300) : "",
      nom: f && f.nom ? String(f.nom).slice(0, 80) : "", volume: Math.min(100, Math.max(5, Number(valChamp("c46-r-son-volume")) || 60)),
      duree: Number(valChamp("c46-r-son-duree")) || 0, declencheurs: dec,
      boucle: valChamp("c46-r-son-boucle") === true, une_fois: valChamp("c46-r-son-une-fois") === true, fondu: valChamp("c46-r-son-fondu") === true
    };
  }
  /* Envoi du son : directement vers le stockage avec une autorisation à usage unique (comme les vidéos).
     Démonstration : le son reste sur cet appareil le temps de la visite. */
  function envoyerSon(file) {
    if (!SON_TYPES.test(file.type || "")) return Promise.reject(new Error("Format non reconnu : déposez un fichier MP3, M4A, AAC, OGG ou WAV."));
    if (file.size > SON_MAX_OCTETS) return Promise.reject(new Error("Son trop lourd : 10 Mo maximum. Raccourcissez-le ou choisissez un MP3."));
    if (tenant.localDemo) return Promise.resolve({ media: { type: "audio", url: URL.createObjectURL(file), path: "demo/son", name: file.name || "son" } });
    return mediaCall("sign", { scope: "sound", type: file.type, size: String(file.size), name: file.name || "son" }).then(function (r) {
      if (!r || !r.upload || !r.upload.url || !r.media) throw new Error("Envoi du son impossible. Réessayez.");
      var form = new FormData();
      form.append("cacheControl", "31536000");
      form.append("", file, file.name || "son");
      return fetch(r.upload.url, { method: "PUT", headers: { "x-upsert": "false" }, body: form }).then(function (response) {
        if (response.ok) return r;
        if (response.status === 413) throw new Error("Son trop lourd : 10 Mo maximum.");
        throw new Error("Envoi du son interrompu (" + response.status + "). Vérifiez votre connexion et réessayez.");
      });
    });
  }
  var ecouteSon = null;
  function ecouterSon(bouton) {
    var c = cfgSonForm(), f = null; try { f = JSON.parse(valChamp("c46-r-son") || "null"); } catch (e) {}
    if (ecouteSon && !ecouteSon.paused) { ecouteSon.pause(); ecouteSon = null; if (bouton) bouton.textContent = "▶ Écouter avec ces réglages"; return; }
    if (!f || !f.url) return;
    ecouteSon = new Audio(f.url); ecouteSon.volume = c.volume / 100;
    var a = ecouteSon, fin = function () { if (bouton) bouton.textContent = "▶ Écouter avec ces réglages"; };
    a.addEventListener("ended", fin);
    var p = a.play(); if (p && p.catch) p.catch(function () { message("Lecture impossible sur cet appareil.", "error"); fin(); });
    if (bouton) bouton.textContent = "⏹ Arrêter l’écoute";
    if (c.duree > 0) setTimeout(function () { if (ecouteSon === a) { a.pause(); fin(); } }, c.duree * 1000);
  }
  function nomPrechargeur() { return valChamp("c46-r-nom") || (state.settings && state.settings.nom) || tenant.nom || ""; }
  function boutiqueView() {
    var st = state.settings || {}, l = st.livraison || {}, m = st.modes || { meetup: true, livraison: true, envoi: false, lieu_meetup: "" };
    var ac = st.accueil || {}, infos = st.infos || {}, pa = st.parrainage || {};
    var studio = studioView(st);
    var actifs = Array.isArray(infos.canaux_client) ? infos.canaux_client : CANAUX_CLIENT.map(function (c) { return c[0]; });
    function coche(id, texte, on) { return '<label class="c46-gps-optin"><input id="' + id + '" type="checkbox"' + (on ? " checked" : "") + '> ' + escapeHtml(texte) + '</label>'; }
    return '<h3>Identité</h3>' + '<div class="c46-live c46-live-sticky" data-live="identite" data-replie="1" aria-label="Aperçu en direct de votre page d’accueil"></div>' +
      champ46("c46-r-nom", "Nom de la boutique", st.nom) + champ46("c46-r-slogan", "Slogan", st.slogan) +
      champ46("c46-r-baseline", "Ligne d’horaires", st.baseline, "text", "Affichée dans la page Infos de la boutique.") +
      '<h4>Textes de la page d’accueil</h4>' +
      champ46("c46-r-accroche", "Accroche d’accueil", st.accroche, "text", (function () { /* V279 : astuce propre au modèle Néon */
        var tp = window.Corner69Templates && window.Corner69Templates.get((st.infos || {}).template_id || "");
        return tp && tp.style === "neon" ? "Modèle Néon : entourez des mots de deux étoiles pour les surligner, par exemple **différents horizons**." : "";
      })()) +
      champ46("c46-r-hero-titre", "Titre de la page d’accueil (1re ligne)", (st.infos || {}).hero_titre, "text", "Vide = texte proposé selon votre activité.") +
      champ46("c46-r-hero-accent", "Titre de la page d’accueil (2e ligne, en couleur)", (st.infos || {}).hero_accent) +
      '<label for="c46-r-bandeau" style="display:flex;gap:10px;align-items:flex-start;margin:14px 0"><input id="c46-r-bandeau" type="checkbox"' + (((st.infos || {}).bandeau_actif === true) ? " checked" : "") + ' style="width:auto;margin-top:3px"><span>Afficher mes médias du catalogue en bannière sur l’accueil<br><small class="c46-muted">Décoché : aucune bannière n’est ajoutée automatiquement.</small></span></label>' +
      (function () {
        var inf = st.infos || {}, mode = /^(photo|diaporama|video)$/.test(inf.bandeau_mode || "") ? inf.bandeau_mode : "photo";
        var vit = [3, 4, 5, 6, 8, 10].indexOf(Number(inf.bandeau_vitesse)) >= 0 ? Number(inf.bandeau_vitesse) : 5;
        var med = Array.isArray(st.catalogue_medias) ? st.catalogue_medias : [];
        var nbP = med.filter(function (m) { return m && m.type === "image"; }).length, aV = med.some(function (m) { return m && m.type === "video"; });
        /* V292 : trois styles de bannière, pour tous les modèles. */
        return '<div class="c46-bandeau-mode"><p class="c46-son-titre">Style de la bannière</p><div class="c46-choix-ban" role="radiogroup" aria-label="Style de la bannière">' +
          [["photo", "🖼️", "Photo", "Votre première photo en grand"], ["diaporama", "🎞️", "Diaporama", "Vos photos défilent toutes seules"], ["video", "🎬", "Vidéo", "Votre vidéo en fond, en boucle, sans son"]].map(function (o) {
            return '<label class="c46-ban-opt"><input type="radio" name="c46-ban-mode" value="' + o[0] + '"' + (o[0] === mode ? " checked" : "") + '><span class="c46-ban-ico" aria-hidden="true">' + o[1] + '</span><b>' + o[2] + '</b><small>' + o[3] + '</small></label>';
          }).join("") + '</div><input type="hidden" id="c46-r-bandeau-mode" value="' + mode + '">' +
          '<label for="c46-r-bandeau-vitesse">Diaporama : une photo toutes les</label><select id="c46-r-bandeau-vitesse">' +
          [3, 4, 5, 6, 8, 10].map(function (x) { return '<option value="' + x + '"' + (x === vit ? " selected" : "") + '>' + x + ' secondes</option>'; }).join("") + '</select>' +
          '<p class="c46-muted" id="c46-ban-aide">Vos photos et votre vidéo s’ajoutent dans Produits → « Bannières du catalogue » (' + nbP + ' photo' + (nbP > 1 ? 's' : '') + (aV ? ', 1 vidéo' : ', aucune vidéo') + ' pour l’instant). ' +
          'Vidéo conseillée : 5 à 15 secondes, sans texte important, moins de 15 Mo. Sans vidéo, c’est la photo qui s’affiche.</p></div>';
      })() +
      (function () { /* V299 : cadrage des photos du catalogue */
        var cad = ((st.infos || {}).photos_cadrage === "entiere") ? "entiere" : "remplir";
        return '<div class="c46-photos-cadrage"><p class="c46-son-titre">Photos du catalogue</p><div class="c46-choix-ban c46-choix-cadrage" role="radiogroup" aria-label="Photos du catalogue">' +
          [["remplir", "🔲", "Remplir le cadre", "La photo occupe tout le cadre, sans bord. Ses bords peuvent être un peu coupés."],
           ["entiere", "🖼️", "Photo entière", "Le produit se voit en entier. Les côtés vides sont remplis par la photo floutée."]].map(function (o) {
            return '<label class="c46-ban-opt"><input type="radio" name="c46-photo-cadrage" value="' + o[0] + '"' + (o[0] === cad ? " checked" : "") + '><span class="c46-ban-ico" aria-hidden="true">' + o[1] + '</span><b>' + o[2] + '</b><small>' + o[3] + '</small></label>';
          }).join("") + '</div><input type="hidden" id="c46-r-photo-cadrage" value="' + cad + '">' +
          '<p class="c46-muted">Conseil : prenez vos photos au même format (par exemple carrées) pour un catalogue bien aligné.</p></div>';
      })() +
      (function () { /* V300 : aperçu du lien partagé */
        var inf = st.infos || {}, ch = ["banniere", "logo", "produit"].indexOf(inf.apercu_image) >= 0 ? inf.apercu_image : "banniere";
        var med = Array.isArray(st.catalogue_medias) ? st.catalogue_medias : [];
        var ban = (med.filter(function (m) { return m && m.type === "image" && m.url; })[0] || {}).url || "";
        var logo = (st.prechargeur && st.prechargeur.image && st.prechargeur.image.url) || "";
        var img = ch === "logo" ? (logo || ban) : (ban || logo);
        var nomB = st.nom || tenant.nom || "Ma boutique";
        return '<div class="c46-apercu-lien"><p class="c46-son-titre">Lien de votre boutique</p>' +
          '<p class="c46-muted">Envoyez ce lien à vos clients (WhatsApp, Instagram, SMS…) : il s’affiche avec le nom, le texte et la photo de votre boutique.</p>' +
          '<div class="c46-lien-partage"><code data-lien-partage>' + escapeHtml(urlPartage()) + '</code><button type="button" class="c46-primary" data-c46="partager-lien">Partager</button></div>' +
          '<div class="c46-apercu-carte" aria-label="Aperçu du lien">' + (img ? '<img src="' + escapeHtml(img) + '" alt="" data-apercu-img>' : '<span class="c46-apercu-vide" data-apercu-img>🛍️</span>') +
          '<div><b>' + escapeHtml(nomB) + '</b><small data-apercu-txt>' + escapeHtml(inf.apercu_texte || st.slogan || ("Découvrez " + nomB + " : commandez en ligne et suivez votre commande.")) + '</small><span class="c46-apercu-site">' + escapeHtml(location.host || "shoptavitrine.com") + '</span></div></div>' +
          champ46("c46-r-apercu-texte", "Texte sous le lien", inf.apercu_texte, "text", "200 caractères maximum. Vide = votre slogan, ou un texte automatique.") +
          '<label for="c46-r-apercu-image">Photo du lien</label><select id="c46-r-apercu-image">' +
          [["banniere", "Ma photo de bannière"], ["logo", "Mon logo"], ["produit", "La photo d’un de mes produits"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === ch ? " selected" : "") + '>' + o[1] + '</option>'; }).join("") + '</select>' +
          '<p class="c46-muted">Après un changement, l’aperçu se met à jour en 15 à 30 minutes. WhatsApp peut garder l’ancien aperçu d’un lien déjà envoyé dans une conversation.</p></div>';
      })() +
      '<h4>Pastilles de la page d’accueil</h4><p class="c46-muted">Trois petites cartes sous le titre. Laissez vide pour un texte automatique selon vos modes de service.</p>' +
      [0, 1, 2].map(function (k) { var pa = ((st.infos || {}).pastilles || [])[k] || {}; return champ46("c46-r-pa" + k + "-b", "Pastille " + (k + 1) + " : valeur (ex. 24 h)", pa.b) + champ46("c46-r-pa" + k + "-s", "Pastille " + (k + 1) + " : texte (ex. Livraison rapide)", pa.s); }).join("") +
      (function () { /* V304 : style des pastilles — taille, police, effet */
        var ps = (st.infos || {}).pastilles_style || {};
        var sel = function (id, lab, val, opts) { return '<label for="' + id + '">' + lab + '</label><select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === val ? " selected" : "") + '>' + o[1] + '</option>'; }).join("") + '</select>'; };
        return '<div class="c46-pastilles-style"><p class="c46-son-titre">Style des pastilles</p>' +
          sel("c46-r-pa-taille", "Taille", ps.taille || "normale", [["petite", "Petite"], ["normale", "Normale"], ["grande", "Grande"], ["tres-grande", "Très grande"]]) +
          sel("c46-r-pa-police", "Police des valeurs", ps.police || "modele", [["modele", "Celle de mon modèle"], ["moderne", "Moderne (nette)"], ["ronde", "Ronde (douce)"], ["impact", "Impact (haute et serrée)"], ["epaisse", "Épaisse (très grasse)"], ["elegante", "Élégante (italique)"], ["classique", "Classique (avec empattements)"]]) +
          sel("c46-r-pa-effet", "Effet", ps.effet || "aucun", [["aucun", "Aucun"], ["compteur", "Compteur : les chiffres défilent jusqu’à leur valeur"], ["apparition", "Apparition : les pastilles montent une à une"], ["brillance", "Brillance : un reflet passe sur les valeurs"], ["lueur", "Lueur : les valeurs brillent doucement"]]) +
          '<p class="c46-muted">Les effets se jouent à l’arrivée sur la page. Ils sont coupés pour les clients qui ont demandé moins d’animations sur leur téléphone.</p></div>';
      })() +
      '<h3>Livraison</h3>' + '<div class="c46-live" data-live="livraison" aria-label="Aperçu du panier client"></div>' +
      champ46("c46-r-zone", "Zone desservie", l.zone) + champ46("c46-r-frais", "Frais de livraison (€)", l.frais, "number") +
      champ46("c46-r-seuil", "Livraison offerte dès (€)", l.gratuiteAPartirDe, "number", "0 = pas de franchise.") +
      champ46("c46-r-minimum", "Minimum de commande (€)", l.minimum, "number") +
      champ46("c46-r-creneaux", "Créneaux (séparés par des virgules)", (l.creneaux || []).join(", ")) +
      '<h3>Modes de service</h3>' + '<div class="c46-live" data-live="modes" aria-label="Aperçu du choix proposé au client"></div>' +
      coche("c46-r-m-meetup", "Retrait / meet-up", m.meetup) + coche("c46-r-m-livraison", "Livraison à domicile", m.livraison) + coche("c46-r-m-envoi", "Envoi de colis", m.envoi) +
      champ46("c46-r-lieu", "Lieu de rendez-vous (meet-up)", m.lieu_meetup) +
      '<h3>Règlement des envois de colis</h3><p class="c46-muted">Affiché au client après sa commande d’envoi (crypto, virement). Un champ vide n’est pas affiché : le client est alors invité à vous contacter.</p>' +
      champ46("c46-r-crypto-adresse", "Adresse crypto de réception", st.crypto_adresse) + champ46("c46-r-crypto-reseau", "Réseau (ex. USDT TRC20)", st.crypto_reseau) +
      champ46("c46-r-iban", "IBAN pour virement", st.iban) + champ46("c46-r-titulaire", "Titulaire du compte", st.titulaire) +
      '<h3>Affichage du catalogue</h3><p class="c46-muted">Ajoute une mention devant le prix des cartes produits. Le prix réel, les variantes et le total de commande restent inchangés.</p>' +
      '<label for="c46-r-prix-prefixe-mode">Mention devant les prix du catalogue</label><select id="c46-r-prix-prefixe-mode">' +
        optionsListe([["", "Aucune mention"], ["a-partir-de", "« À partir de » devant le prix"], ["des", "« Dès » devant le prix"]], infos.prix_prefixe_actif === true ? (infos.prix_prefixe_libelle === "des" ? "des" : "a-partir-de") : "") + '</select>' +
      '<label for="c46-r-bouton-variantes">Bouton des produits à variantes (catalogue)</label><select id="c46-r-bouton-variantes">' +
        optionsListe([["choisir", "Choisir"], ["voir", "Voir produit"], ["fiche", "Fiche produit"]], (["voir", "fiche"].indexOf(infos.bouton_variantes) >= 0) ? infos.bouton_variantes : "choisir") + '</select>' +
      '<p class="c46-muted">Un produit à plusieurs variantes (couleur, taille…) ouvre sa fiche produit : choisissez le texte de son bouton.</p>' +
      studio +
      '<h3>Parrainage</h3><div class="c46-live" data-live="parrainage" aria-label="Aperçu du parrainage"></div><p class="c46-muted">Le filleul (nouveau client) reçoit une remise sur sa première commande ; le gain du parrain est acquis à la livraison et reste visible dans l’onglet « Avis et parrainage ». Les montants sont toujours recalculés automatiquement.</p>' +
      coche("c46-r-p-actif", "Activer le parrainage", pa.actif === true) +
      '<label for="c46-r-p-type">Type de remise</label><select id="c46-r-p-type">' + optionsListe([["pct", "Pourcentage (%)"], ["fixe", "Montant fixe (€)"]], pa.type === "fixe" ? "fixe" : "pct") + '</select>' +
      champ46("c46-r-p-filleul", "Remise du filleul", pa.filleul, "number") + champ46("c46-r-p-parrain", "Gain du parrain", pa.parrain, "number") +
      champ46("c46-r-p-minimum", "Sous-total minimum (€)", pa.minimum, "number") + champ46("c46-r-p-max", "Remise maximale (€, 0 = aucune limite)", pa.max_remise, "number") +
      '<label for="c46-r-p-jours">Validité de l’avoir du parrain</label><select id="c46-r-p-jours">' + optionsListe(DUREES_AVOIR, dureeAvoir(pa.avoir_jours)) + '</select>' +
      '<p class="c46-muted">Le gain du parrain devient un avoir déduit de sa prochaine commande. Au-delà de cette durée, l’avoir non utilisé est perdu. Un changement ne s’applique qu’aux nouveaux gains.</p>' +
      '<h3>Canaux proposés au client à la commande</h3><div class="c46-live" data-live="canaux" aria-label="Aperçu du choix du client"></div><p class="c46-muted">Le client choisit comment être prévenu et recontacté. Cochez ce que vous assurez.</p>' +
      CANAUX_CLIENT.map(function (c) { return coche("c46-r-cc-" + c[0], c[1], actifs.indexOf(c[0]) !== -1); }).join("") +
      questionsView(st) + vocabulaireView(st) + messagesBotView(st) + rendezVousView(st) + verificationView(st) +
      '<h3>Coordonnées affichées au client</h3><div class="c46-live" data-live="contact" aria-label="Aperçu de la page Infos"></div><p class="c46-muted">Un champ vide n’est pas affiché.</p>' +
      CANAUX_PUBLICS.map(function (c) { return contactPublicHtml(st, c); }).join("") +
      legalView(st) +
      prechargeurView(st) + sonView(st) +
      '<h3>Fenêtre « Ajouter à l’écran d’accueil »</h3>' + '<div class="c46-live" data-live="accueil" aria-label="Aperçu de la fenêtre"></div>' +
      coche("c46-r-a-actif", "Activer la fenêtre", ac.actif !== false) +
      champ46("c46-r-a-titre", "Titre", ac.titre) + champ46("c46-r-a-commentaire", "Commentaire", ac.commentaire) + champ46("c46-r-a-bouton", "Bouton", ac.bouton) +
      '<label for="c46-r-a-freq">Fréquence d’apparition</label><select id="c46-r-a-freq">' +
        optionsListe([["once", "Une seule fois"], ["session", "Une fois par session"], ["day", "Une fois par jour"], ["always", "À chaque visite"]], ac.frequence || "once") + '</select>';
  }
  /* V172 : vérification d'identité d'un nouveau client. */
  function bandeauVerification(o) {
    var v = o.client && o.client.verification;
    if (v === "verifiee") return '<p class="c46-muted">🪪 Identité du client vérifiée.</p>';
    if (v === "refusee") return '<p class="c46-muted">🪪 Vérification refusée.</p>';
    if (v !== "a_faire") return "";
    /* V230 : la pièce et le selfie déposés dans la boutique se regardent ici (liens de 10 minutes, jamais pour l'assistance). */
    var ref = String(o.ref || ""), vus = (state.verifMedias || {})[ref];
    var medias = modeAssistance() ? '<p class="c46-muted">Les documents d’identité ne sont visibles que par le commerçant.</p>'
      : vus ? (vus.length ? '<div class="c46-verif-medias">' + vus.map(function (f) {
          return '<figure><figcaption>' + (f.kind === "piece" ? "📷 Pièce d’identité" : "🤳 Selfie vidéo") + '</figcaption>' +
            (/^video\//.test(f.mime || "") ? '<video src="' + escapeHtml(f.url) + '" controls playsinline preload="metadata"></video>' : '<img src="' + escapeHtml(f.url) + '" alt="Pièce d’identité du client">') + '</figure>';
        }).join("") + '</div>' + (vus.length < 2 ? '<p class="c46-muted">Il manque encore ' + (vus.some(function (f) { return f.kind === "piece"; }) ? "le selfie vidéo" : "la photo de la pièce d’identité") + '.</p>' : '')
        : '<p class="c46-muted">Le client n’a encore rien envoyé depuis la boutique. Il le fait juste après sa commande ; vous serez prévenu.</p>')
      : '<button data-c46="verif-voir" data-ref="' + escapeHtml(ref) + '">👀 Voir la pièce et le selfie</button>';
    return '<div class="c46-ocontact c46-verif" style="flex-direction:column;align-items:stretch;border:1px solid var(--c-accent,#d7a86e);border-radius:12px;padding:10px;margin:8px 0">' +
      '<div><b>🪪 Nouveau client : vérification à faire</b><small>Il vous envoie depuis la boutique une photo de sa pièce d’identité et un selfie vidéo où il dit votre texte. Vérifiez que le visage et le nom correspondent, puis décidez. Les documents sont effacés dès votre décision.</small></div>' +
      '<div class="c46-verif-zone">' + medias + '</div>' +
      '<div class="c46-actions" style="margin-top:8px"><button class="c46-primary" data-c46="verif-client" data-id="' + escapeHtml(o.id) + '" data-v="1">✅ Identité vérifiée</button> ' +
      '<button data-c46="verif-client" data-id="' + escapeHtml(o.id) + '" data-v="0">❌ Refuser et annuler</button></div></div>';
  }
  /* Parcours par métier : réponses du client (destinataire, carte, date, allergies, personnalisation). */
  function demandesClient(client) {
    var P = window.STVParcours, l = P ? P.lignes(client && client.metier) : [];
    if (!l.length) return "";
    return '<div class="c46-ocontact c46-demandes"><div><b>Demandes du client</b>' + l.map(function (x) {
      return '<small>' + x.emoji + ' <b>' + escapeHtml(x.libelle) + ' :</b> ' + escapeHtml(x.texte) + '</small>';
    }).join("") + '</div></div>';
  }
  function resumeDemandes(client) {
    var m = client && client.metier;
    if (!m || typeof m !== "object") return "";
    var r = "";
    if (m.offrir) r += " · 🎁";
    if (m.date && window.STVParcours) { var p = String(m.date).split("-"); if (p.length === 3) r += " · 📅 " + p[2] + "/" + p[1]; }
    if (m.allergies) r += " · ⚠️";
    if (m.perso) r += " · ✍️";
    return escapeHtml(r);
  }
  /* V171 : agenda des rendez-vous (par jour, demandes à valider, actions et messages prêts à envoyer). */
  function rdvVisible() {
    var r = state.settings && state.settings.rendez_vous;
    return !!(r && r.actif === true) || (state.products || []).some(function (p) { return p.contenu && p.contenu.rdv && p.contenu.rdv.actif === true; }) || (state.bookings || []).length > 0;
  }
  function rdvEnAttente() { return (state.bookings || []).filter(function (b) { return b.statut === "demande"; }).length; }
  function chargerRdv() { return call("bookings", "list").then(function (r) { state.bookings = r.items || []; }); }
  function jourParis(iso) { try { return new Date(iso).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); } catch (e) { return String(iso).slice(0, 10); } }
  function heureParis(iso) { try { return new Date(iso).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function quandParis(iso) { try { return new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  var LIB_RDV = { demande: ["À valider", "#e8a33d"], confirmee: ["Confirmé", "#4cc38a"], annulee: ["Annulé", "#e5736a"], terminee: ["Terminé", "#8f857a"], absent: ["Absent", "#b58ae6"] };
  function messageRdv(b) {
    var nom = (state.settings && state.settings.nom) || tenant.nom || "", p = b.prestation || {}, q = quandParis(b.debut);
    var t = b.statut === "confirmee" ? "📅 Votre rendez-vous « " + (p.nom || "") + " » le " + q + " est confirmé. À bientôt !"
      : b.statut === "annulee" ? "❌ Votre rendez-vous « " + (p.nom || "") + " » du " + q + " est annulé. N’hésitez pas à en reprendre un autre."
      : b.statut === "demande" ? "⏳ Nous avons bien reçu votre demande de rendez-vous « " + (p.nom || "") + " » le " + q + "." : "";
    return t ? (nom ? nom + " — " : "") + t : "";
  }
  function bookingsView() {
    var liste = state.bookings || [], auj = jourParis(new Date().toISOString());
    var jours = [];
    for (var k = 0; k < 8; k++) jours.push(jourParis(new Date(Date.now() + k * 86400000).toISOString()));
    var choix = state.rdvJour || (rdvEnAttente() ? "attente" : auj);
    var nb = function (j) { return liste.filter(function (b) { return jourParis(b.debut) === j && b.statut !== "annulee"; }).length; };
    var chips = '<button type="button" class="c46-chip' + (choix === "attente" ? " on" : "") + '" data-c46="rdv-jour" data-jour="attente">⏳ À valider (' + rdvEnAttente() + ')</button>' +
      jours.map(function (j, i) {
        var d = new Date(j + "T12:00:00"), lib = i === 0 ? "Aujourd’hui" : i === 1 ? "Demain" : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });
        return '<button type="button" class="c46-chip' + (choix === j ? " on" : "") + '" data-c46="rdv-jour" data-jour="' + j + '">' + escapeHtml(lib) + (nb(j) ? ' · ' + nb(j) : '') + '</button>';
      }).join("") +
      '<button type="button" class="c46-chip' + (choix === "tous" ? " on" : "") + '" data-c46="rdv-jour" data-jour="tous">À venir</button>';
    var filtre = choix === "attente" ? function (b) { return b.statut === "demande"; }
      : choix === "tous" ? function (b) { return new Date(b.fin).getTime() >= Date.now() && (b.statut === "demande" || b.statut === "confirmee"); }
      : function (b) { return jourParis(b.debut) === choix; };
    var cartes = liste.filter(filtre).map(function (b) {
      var c = b.client || {}, p = b.prestation || {}, lib = LIB_RDV[b.statut] || [b.statut, "#8f857a"], inter = numeroInternational(c.tel), msg = messageRdv(b);
      var bouton = function (st, texte, prim) { return '<button type="button"' + (prim ? ' class="c46-primary"' : '') + ' data-c46="rdv-status" data-id="' + escapeHtml(b.id) + '" data-statut="' + st + '">' + texte + '</button>'; };
      var actions = b.statut === "demande" ? bouton("confirmee", "✅ Confirmer", true) + ' ' + bouton("annulee", "Refuser")
        : b.statut === "confirmee" ? bouton("terminee", "✔️ Terminé", true) + ' ' + bouton("absent", "Absent") + ' ' + bouton("annulee", "Annuler") : "";
      return '<div class="c46-order" data-rdv="' + escapeHtml(b.ref) + '" style="border-left-color:' + lib[1] + '">' +
        '<div class="c46-otop"><div><b>' + escapeHtml(heureParis(b.debut)) + ' → ' + escapeHtml(heureParis(b.fin)) + '</b> <small>' + escapeHtml(choix === "attente" || choix === "tous" ? quandParis(b.debut) : "") + '</small></div>' +
        '<span style="display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:700;color:#14100c;background:' + lib[1] + '">' + escapeHtml(lib[0]) + '</span></div>' +
        '<div class="c46-omid"><div><span>' + escapeHtml(p.nom || "Prestation") + '</span><small>' + escapeHtml((c.nom || "Client") + (c.tel ? " · " + c.tel : "")) + ' · ' + escapeHtml(libDuree(p.duree)) + '</small>' +
        (c.note ? '<small>📝 ' + escapeHtml(c.note) + '</small>' : '') + '</div><b>' + escapeHtml(euros(p.prix)) + '</b></div>' +
        '<div class="c46-oact">' + actions + '</div>' +
        (msg && inter && c.contact_canal !== "telegram" ? '<div class="c46-ocontact"><div><small>Message prêt : « ' + escapeHtml(msg) + ' »</small></div>' +
          '<a class="c46-obtn" target="_blank" rel="noopener noreferrer" href="' + escapeHtml((c.contact_canal === "sms" ? "sms:+" + inter + "?&body=" : "https://wa.me/" + inter + "?text=") + encodeURIComponent(msg)) + '">' +
          (c.contact_canal === "sms" ? "💬 Prévenir par SMS" : "🟢 Prévenir sur WhatsApp") + '</a></div>' : '') +
        (c.contact_canal === "telegram" ? '<p class="c46-muted">✈️ Le client est prévenu automatiquement sur Telegram.</p>' : '') +
        '</div>';
    }).join("");
    var off = !(state.settings && state.settings.rendez_vous && state.settings.rendez_vous.actif === true);
    return '<div class="c46-card"><h2>Mes rendez-vous</h2><p class="c46-muted">Consultez les demandes, confirmez les créneaux et tenez vos clients informés. Commencez par les demandes à valider.</p>' +
      (off ? '<p class="c46-message" data-type="info">La prise de rendez-vous est coupée : vos clients ne peuvent pas réserver. Activez-la dans Réglages → Rendez-vous.</p>' : '') +
      '<p class="c46-muted" style="margin:8px 0 4px">Afficher :</p><div class="c46-chips" style="margin-top:6px">' + chips + '</div>' +
      (cartes ? '<div class="c46-orders">' + cartes + '</div>' : '<div class="c46-empty">' + (choix === "attente" ? "Aucune demande à valider. 🎉" : "Aucun rendez-vous ce jour-là.") + '</div>') + '</div>';
  }
  /* V172 : vérification d'identité des nouveaux clients (pièce d'identité + selfie vidéo envoyés à la boutique). */
  var TEXTE_VERIF_DEFAUT = "Je suis {nom}. Je commande chez {boutique}, commande {ref}.";
  function verificationView(st) {
    var v = st.verification_clients && typeof st.verification_clients === "object" ? st.verification_clients : {};
    var canaux = Array.isArray(v.canaux) && v.canaux.length ? v.canaux : ["whatsapp"];
    var contact = Array.isArray(st.contact) ? st.contact : [];
    return '<h3>Vérification des nouveaux clients</h3><p class="c46-muted">À sa première commande, le client prend une photo de sa pièce d’identité et un selfie vidéo où il dit le texte ci-dessous, <b>directement depuis votre boutique</b>, sans changer d’application. ' +
      'Vous les regardez sur la commande, dans un espace privé que vous seul voyez ; ils sont effacés dès votre décision (au plus tard 7 jours). Une fois vérifié, le client ne le refait plus.</p>' +
      cochePl("c46-r-vc-actif", "Demander une vérification d’identité aux nouveaux clients", v.actif === true) +
      '<label for="c46-r-vc-texte">Texte à dire dans le selfie vidéo</label><textarea id="c46-r-vc-texte" class="c46-texte" rows="2" maxlength="200">' + escapeHtml(v.texte || TEXTE_VERIF_DEFAUT) + '</textarea>' +
      '<p class="c46-muted">Vous pouvez écrire {nom} (nom du client), {ref} (référence de la commande) et {boutique} (nom de votre boutique) : ils seront remplacés pour chaque client.</p>' +
      '<label>En secours, si l’envoi depuis la boutique échoue, le client peut aussi vous les envoyer sur</label>' +
      /* V211 : vérification guidée par le bot de la boutique (vidéo puis pièce d'identité, boutons Vérifiée / Refuser). */
      cochePl("c46-r-vc-bot", "🤖 Votre bot Telegram : vidéo guidée puis pièce d’identité, vous validez d’un bouton (recommandé)", canaux.indexOf("bot") !== -1) +
      cochePl("c46-r-vc-whatsapp", "WhatsApp", canaux.indexOf("whatsapp") !== -1) +
      /* V183 : le numéro et l'identifiant se saisissent ici ; ils restent les mêmes que dans « Coordonnées affichées au client ». */
      '<div class="c46-vc-lien" data-vc-pour="whatsapp"><label for="c46-r-vc-wa">Votre numéro WhatsApp</label><input id="c46-r-vc-wa" type="tel" inputmode="tel" placeholder="ex. 06 12 34 56 78" data-vc-miroir="c46-r-c-whatsapp" value="' + escapeHtml(valeurCanal(st, "whatsapp") || "") + '"></div>' +
      cochePl("c46-r-vc-telegram", "Telegram", canaux.indexOf("telegram") !== -1) +
      '<div class="c46-vc-lien" data-vc-pour="telegram"><label for="c46-r-vc-tg">Votre identifiant Telegram</label><input id="c46-r-vc-tg" type="text" autocomplete="off" placeholder="ex. @maboutique" data-vc-miroir="c46-r-c-telegram" value="' + escapeHtml(valeurCanal(st, "telegram") || "") + '"></div>' +
      '<p class="c46-muted">Ces boutons n’apparaissent au client que si l’envoi depuis la boutique ne passe pas. Vous pouvez tous les décocher.</p>' +
      '<p class="c46-muted">Tant que vous n’avez pas touché « Identité vérifiée » sur la commande (ici ou dans le bot), elle ne peut pas être confirmée. La vérification n’est demandée qu’à la première commande d’un client sur votre boutique.</p>';
  }
  /* V175 : informations légales du vendeur (mentions légales, CGV et confidentialité de la vitrine). */
  function legalView(st) {
    var L = window.STVLegal; if (!L) return "";
    var m = L.nettoyer(st.mentions_legales), manque = L.manquants(st.mentions_legales);
    return '<h3>Informations légales</h3><p class="c46-muted">Elles remplissent automatiquement les pages « Mentions légales », « CGV » et « Confidentialité » de votre boutique, obligatoires pour vendre en ligne.</p>' +
      (manque.length ? '<p class="c46-muted" data-legal-manque>⚠️ À compléter : ' + escapeHtml(manque.join(", ")) + '.</p>' : '<p class="c46-muted" data-legal-manque>✅ Informations légales complètes.</p>') +
      '<label for="c46-r-l-statut">Vous vendez en tant que</label><select id="c46-r-l-statut">' +
        optionsListe([["entrepreneur", "Entrepreneur individuel (dont micro-entreprise)"], ["societe", "Société"]], m.statut) + '</select>' +
      champ46("c46-r-l-nom", "Nom et prénom, ou dénomination sociale", m.nom) +
      champ46("c46-r-l-forme", "Forme juridique (ex. EI, SARL, SAS)", m.forme) +
      champ46("c46-r-l-capital", "Capital social (sociétés)", m.capital) +
      champ46("c46-r-l-siret", "SIRET", m.siret) +
      champ46("c46-r-l-rcs", "Immatriculation (ex. RCS Lorient, RNE)", m.rcs) +
      champ46("c46-r-l-adresse", "Adresse du siège ou de l’établissement", m.adresse) +
      champ46("c46-r-l-email", "E-mail de contact", m.email, "email") +
      champ46("c46-r-l-telephone", "Téléphone", m.telephone, "tel") +
      cochePl("c46-r-l-franchise", "Franchise en base de TVA (TVA non applicable, art. 293 B du CGI)", m.franchise_tva) +
      champ46("c46-r-l-tva", "N° de TVA intracommunautaire (si vous facturez la TVA)", m.tva) +
      champ46("c46-r-l-directeur", "Responsable de la publication (vide = vous)", m.directeur) +
      champ46("c46-r-l-mediateur", "Médiateur de la consommation (nom)", m.mediateur_nom, "text", "Obligatoire pour vendre aux particuliers : vous devez adhérer à un médiateur et indiquer ses coordonnées.") +
      champ46("c46-r-l-mediateur-site", "Site du médiateur (https://…)", m.mediateur_site);
  }
  function collecterLegal(d) {
    if (!document.getElementById("c46-r-l-nom") || !window.STVLegal) return "";
    var brut = { statut: txt46("c46-r-l-statut"), nom: txt46("c46-r-l-nom"), forme: txt46("c46-r-l-forme"), capital: txt46("c46-r-l-capital"),
      siret: txt46("c46-r-l-siret"), rcs: txt46("c46-r-l-rcs"), adresse: txt46("c46-r-l-adresse"), email: txt46("c46-r-l-email"),
      telephone: txt46("c46-r-l-telephone"), franchise_tva: ck46("c46-r-l-franchise"), tva: txt46("c46-r-l-tva"), directeur: txt46("c46-r-l-directeur"),
      mediateur_nom: txt46("c46-r-l-mediateur"), mediateur_site: txt46("c46-r-l-mediateur-site") };
    if (brut.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(brut.email)) return "Informations légales : l’e-mail n’est pas valide.";
    if (brut.siret && brut.siret.replace(/\s/g, "").length !== 14) return "Informations légales : le SIRET compte 14 chiffres.";
    if (brut.mediateur_site && !/^https?:\/\//i.test(brut.mediateur_site)) return "Informations légales : le site du médiateur doit commencer par https://.";
    d.mentions_legales = window.STVLegal.nettoyer(brut);
    return "";
  }
  function collecterVerification(d) {
    if (!document.getElementById("c46-r-vc-actif")) return "";
    var canaux = []; if (ck46("c46-r-vc-bot")) canaux.push("bot"); if (ck46("c46-r-vc-whatsapp")) canaux.push("whatsapp"); if (ck46("c46-r-vc-telegram")) canaux.push("telegram");
    var actif = ck46("c46-r-vc-actif");
    /* V230 : en ligne, le client dépose ses documents dans la boutique (canaux = secours, facultatifs) ; en démo locale, un canal reste nécessaire. */
    if (actif && !canaux.length && tenant.localDemo) return "Vérification des nouveaux clients : choisissez votre bot, WhatsApp et/ou Telegram.";
    var texte = txt46("c46-r-vc-texte").slice(0, 200);
    if (actif && texte.length < 5) return "Vérification des nouveaux clients : écrivez le texte à dire dans le selfie vidéo.";
    d.verification_clients = { actif: actif, texte: texte || TEXTE_VERIF_DEFAUT, canaux: canaux }; /* V230 : canaux = secours, peut être vide */
    return "";
  }
  /* V171 : réglages des rendez-vous (horaires par jour avec pause, capacité, délais, confirmation). */
  var JOURS_RDV = [["1", "Lundi"], ["2", "Mardi"], ["3", "Mercredi"], ["4", "Jeudi"], ["5", "Vendredi"], ["6", "Samedi"], ["7", "Dimanche"]];
  var HORAIRES_RDV_DEFAUT = { "1": [["09:00", "12:00"], ["14:00", "19:00"]], "2": [["09:00", "12:00"], ["14:00", "19:00"]], "3": [["09:00", "12:00"], ["14:00", "19:00"]],
    "4": [["09:00", "12:00"], ["14:00", "19:00"]], "5": [["09:00", "12:00"], ["14:00", "19:00"]], "6": [["09:00", "12:00"], ["14:00", "18:00"]], "7": [] };
  function rendezVousView(st) {
    var r = st.rendez_vous && typeof st.rendez_vous === "object" ? st.rendez_vous : {}, h = r.horaires && typeof r.horaires === "object" ? r.horaires : null, hi = r.horaires_inactifs && typeof r.horaires_inactifs === "object" ? r.horaires_inactifs : {};
    var heure = function (id, v) { return '<input id="' + id + '" type="time" step="300" value="' + escapeHtml(v || "") + '" style="flex:1;min-width:0">'; };
    var jours = JOURS_RDV.map(function (j) {
      var plagesActives = h ? (Array.isArray(h[j[0]]) ? h[j[0]].map(function (p) { return [p.debut, p.fin]; }) : []) : HORAIRES_RDV_DEFAUT[j[0]];
      var plagesMemo = Array.isArray(hi[j[0]]) ? hi[j[0]].map(function (p) { return [p.debut, p.fin]; }) : [];
      var plages = plagesActives.length ? plagesActives : (plagesMemo.length ? plagesMemo : plagesActives);
      var p1 = plages[0] || ["", ""], p2 = plages[1] || ["", ""], id = "c46-r-rdv-j" + j[0];
      return '<div class="c46-rdv-jour" style="border-top:1px solid var(--c46-bord,#443a31);padding:8px 0">' + cochePl(id + "-on", j[1], plagesActives.length > 0) +
        '<div class="c46-inline" style="gap:6px;align-items:center">' + heure(id + "-d1", p1[0]) + '<span>→</span>' + heure(id + "-f1", p1[1]) + '</div>' +
        '<div class="c46-inline" style="gap:6px;align-items:center;margin-top:4px"><small class="c46-muted" style="flex:0 0 auto">puis</small>' + heure(id + "-d2", p2[0]) + '<span>→</span>' + heure(id + "-f2", p2[1]) + '</div></div>';
    }).join("");
    var num = function (v, d) { return v === undefined || v === null || v === "" ? d : Number(v); };
    return '<h3>Rendez-vous</h3><p class="c46-muted">Pour les prestations sur rendez-vous (cochez « Prestation sur rendez-vous » dans la fiche du produit). Le client choisit un jour et un créneau libre ; il règle sur place.</p>' +
      cochePl("c46-r-rdv-actif", "Proposer la prise de rendez-vous", r.actif === true) +
      '<label for="c46-r-rdv-confirmation">Confirmation</label><select id="c46-r-rdv-confirmation">' +
        optionsListe([["auto", "Automatique : le créneau est confirmé tout de suite"], ["manuelle", "Je valide chaque demande"]], r.confirmation === "manuelle" ? "manuelle" : "auto") + '</select>' +
      '<label for="c46-r-rdv-capacite">Clients reçus en même temps</label><select id="c46-r-rdv-capacite">' +
        optionsListe([1, 2, 3, 4, 5, 6, 8, 10].map(function (n) { return [String(n), n === 1 ? "1 (un seul à la fois)" : String(n) + " (postes ou employés en parallèle)"]; }), String(num(r.capacite, 1))) + '</select>' +
      '<label for="c46-r-rdv-pas">Un créneau toutes les</label><select id="c46-r-rdv-pas">' +
        optionsListe([10, 15, 20, 30, 60].map(function (n) { return [String(n), n + " minutes"]; }), String(num(r.pas, 30))) + '</select>' +
      '<h4>Horaires d’ouverture</h4><p class="c46-muted">Une ou deux plages par jour (la seconde permet une pause déjeuner). Décochez un jour pour le fermer.</p>' + jours +
      '<h4>Délais et annulation</h4>' +
      '<label for="c46-r-rdv-max">Réservation possible jusqu’à</label><select id="c46-r-rdv-max">' +
        optionsListe([7, 14, 30, 60, 90].map(function (n) { return [String(n), n + " jours à l’avance"]; }), String(num(r.delai_max_jours, 30))) + '</select>' +
      '<label for="c46-r-rdv-min">Délai minimum avant un rendez-vous</label><select id="c46-r-rdv-min">' +
        optionsListe([[0, "Aucun"], [1, "1 heure"], [2, "2 heures"], [4, "4 heures"], [12, "12 heures"], [24, "24 heures"], [48, "48 heures"]].map(function (x) { return [String(x[0]), x[1]]; }), String(num(r.delai_min_heures, 2))) + '</select>' +
      cochePl("c46-r-rdv-annul", "Le client peut annuler lui-même en ligne", r.annulation_client !== false) +
      '<label for="c46-r-rdv-annul-h">Jusqu’à</label><select id="c46-r-rdv-annul-h">' +
        optionsListe([2, 6, 12, 24, 48, 72].map(function (n) { return [String(n), n + " heures avant le rendez-vous"]; }), String(num(r.annulation_heures, 24))) + '</select>';
  }
  /* Lit la rubrique Rendez-vous ; renvoie un message d'erreur ou "". */
  function collecterRendezVous(d) {
    if (!document.getElementById("c46-r-rdv-actif")) return "";
    var horaires = {}, horairesInactifs = Object.assign({}, (d.rendez_vous && d.rendez_vous.horaires_inactifs) || {}), erreur = "";
    var mn = function (v) { var m = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(v || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
    JOURS_RDV.forEach(function (j) {
      var id = "c46-r-rdv-j" + j[0], l = [];
      [["-d1", "-f1"], ["-d2", "-f2"]].forEach(function (p, i) {
        var a = txt46(id + p[0]), b = txt46(id + p[1]);
        if (!a && !b) return;
        if (mn(a) < 0 || mn(b) < 0 || mn(b) <= mn(a)) { erreur = erreur || (j[1] + " : l’heure de fin doit suivre l’heure de début."); return; }
        if (i === 1 && l.length && mn(a) < mn(l[0].fin)) { erreur = erreur || (j[1] + " : la seconde plage doit commencer après la première."); return; }
        l.push({ debut: a, fin: b });
      });
      if (ck46(id + "-on")) {
        if (!l.length) erreur = erreur || (j[1] + " : indiquez au moins une plage horaire, ou décochez le jour.");
        horaires[j[0]] = l; delete horairesInactifs[j[0]];
      } else {
        horaires[j[0]] = [];
        if (l.length) horairesInactifs[j[0]] = l;
      }
    });
    if (erreur) return erreur;
    d.rendez_vous = {
      actif: ck46("c46-r-rdv-actif"), confirmation: txt46("c46-r-rdv-confirmation") === "manuelle" ? "manuelle" : "auto",
      capacite: parseInt(txt46("c46-r-rdv-capacite"), 10) || 1, pas: parseInt(txt46("c46-r-rdv-pas"), 10) || 30,
      delai_max_jours: parseInt(txt46("c46-r-rdv-max"), 10) || 30, delai_min_heures: parseInt(txt46("c46-r-rdv-min"), 10) || 0,
      annulation_client: ck46("c46-r-rdv-annul"), annulation_heures: parseInt(txt46("c46-r-rdv-annul-h"), 10) || 24, horaires: horaires, horaires_inactifs: horairesInactifs
    };
    return "";
  }
  /* V171 : prestation sur rendez-vous (durée) dans la fiche produit. */
  var DUREES_RDV = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240];
  function libDuree(m) { m = Number(m) || 0; var h = Math.floor(m / 60), r = m % 60; return h ? h + " h" + (r ? " " + (r < 10 ? "0" : "") + r : "") : m + " min"; }
  function champRdvProduit(content) {
    var rdv = content && content.rdv && content.rdv.actif === true ? content.rdv : null, duree = rdv ? Number(rdv.duree) || 30 : 30;
    if (DUREES_RDV.indexOf(duree) === -1) DUREES_RDV.push(duree);
    return '<label class="c46-gps-optin"><input id="c46-rdv-on" type="checkbox"' + (rdv ? " checked" : "") + '> 📅 Prestation sur rendez-vous</label>' +
      '<label for="c46-rdv-duree">Durée de la prestation</label><select id="c46-rdv-duree">' +
      optionsListe(DUREES_RDV.map(function (m) { return [String(m), libDuree(m)]; }), String(duree)) + '</select>' +
      '<p class="c46-muted">Le client choisit un jour et un créneau au lieu d’ajouter au panier. Vos horaires se règlent dans Réglages → Rendez-vous.</p>';
  }
  /* Parcours par métier (étape 2) : choix du vocabulaire des étapes. */
  function vocabulaireView(st) {
    var P = window.STVParcours;
    if (!P) return "";
    var secteur = (st.infos && st.infos.secteur) || tenant.secteur || "", conseil = P.vocabulaireDefaut(secteur);
    var opts = [["auto", "Selon mon métier (" + P.VOCABULAIRES[conseil].nom.toLowerCase() + " : " + P.VOCABULAIRES[conseil].exemple + ")"]].concat(
      ["standard", "cuisine", "confection"].map(function (k) { return [k, P.VOCABULAIRES[k].nom + " : " + P.VOCABULAIRES[k].exemple]; }));
    return '<h3>Noms des étapes</h3><p class="c46-muted">Les mots affichés dans vos commandes, le suivi du client et les messages « Prévenir ». Les étapes restent les mêmes.</p>' +
      '<label for="c46-r-vocab">Vocabulaire</label><select id="c46-r-vocab">' + optionsListe(opts, st.vocabulaire && P.VOCABULAIRES[st.vocabulaire] ? st.vocabulaire : "auto") + '</select>';
  }
  /* Parcours par métier : questions posées au client à la commande (proposées selon le métier, modifiables). */
  function questionsView(st) {
    var P = window.STVParcours;
    if (!P) return "";
    var secteur = (st.infos && st.infos.secteur) || tenant.secteur || "";
    var actives = P.actives(st, secteur), conseil = P.parDefaut(secteur);
    var T = window.Corner69Theme, nomMetier = T && T.secteurs && T.secteurs[secteur] ? T.secteurs[secteur].nom : "";
    return '<h3>Questions au client</h3><p class="c46-muted">Des questions ajoutées au formulaire de commande. Les réponses apparaissent dans la fiche de la commande et dans vos notifications.' +
      (conseil.length ? ' Conseillées pour votre métier' + (nomMetier ? ' (' + escapeHtml(nomMetier) + ')' : '') + ' : ' + conseil.map(function (k) { return P.QUESTIONS[k].titre.toLowerCase(); }).join(", ") + '.' : '') + '</p>' +
      P.ORDRE.map(function (k) {
        var q = P.QUESTIONS[k];
        return cochePl("c46-r-q-" + k, q.emoji + " " + q.titre, actives.indexOf(k) !== -1) + '<p class="c46-muted" style="margin:-4px 0 10px 28px">' + escapeHtml(q.aide) + '</p>';
      }).join("");
  }
  /* V159 : durée de validité de l'avoir de parrainage, choisie par le commerçant (0 = sans limite). */
  var DUREES_AVOIR = [["0", "Sans limite de durée"], ["30", "30 jours"], ["60", "60 jours"], ["90", "3 mois"], ["180", "6 mois"], ["365", "1 an"]];
  function dureeAvoir(v) {
    var n = Math.trunc(Number(v)) || 0;
    if (n <= 0) return "0";
    n = Math.min(n, 3650);
    if (!DUREES_AVOIR.some(function (d) { return d[0] === String(n); })) DUREES_AVOIR.push([String(n), n + " jours"]);
    return String(n);
  }
  function texteDureeAvoir(v) { var n = Math.trunc(Number(v)) || 0, d = DUREES_AVOIR.filter(function (x) { return x[0] === String(n); })[0]; return n > 0 ? (d ? d[1] : n + " jours") : ""; }
  function num46(id) { var v = parseFloat(String((document.getElementById(id) || {}).value || "").replace(",", ".")); return isFinite(v) && v >= 0 ? v : 0; }
  function txt46(id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; }
  function ck46(id) { var e = document.getElementById(id); return !!(e && e.checked); }
  /* Écrit les champs du formulaire dans « donnees » ; renvoie un message d'erreur ou "". */
  function collecterBoutique(d) {
    if (!document.getElementById("c46-r-nom")) return "";
    d.nom = txt46("c46-r-nom"); d.slogan = txt46("c46-r-slogan"); d.baseline = txt46("c46-r-baseline"); d.accroche = txt46("c46-r-accroche");
    d.livraison = Object.assign({}, d.livraison || {}, {
      zone: txt46("c46-r-zone"), frais: num46("c46-r-frais"), gratuiteAPartirDe: num46("c46-r-seuil"), minimum: num46("c46-r-minimum"),
      creneaux: txt46("c46-r-creneaux").split(",").map(function (x) { return x.trim(); }).filter(Boolean)
    });
    var modes = { meetup: ck46("c46-r-m-meetup"), livraison: ck46("c46-r-m-livraison"), envoi: ck46("c46-r-m-envoi"), lieu_meetup: txt46("c46-r-lieu") };
    if (!modes.meetup && !modes.livraison && !modes.envoi) return "Laissez au moins un mode de service ouvert.";
    d.modes = modes;
    d.crypto_adresse = txt46("c46-r-crypto-adresse").slice(0, 120); d.crypto_reseau = txt46("c46-r-crypto-reseau").slice(0, 60);
    d.iban = txt46("c46-r-iban").replace(/\s+/g, " ").slice(0, 60); d.titulaire = txt46("c46-r-titulaire").slice(0, 80);
    var ptype = txt46("c46-r-p-type") === "fixe" ? "fixe" : "pct", pfil = num46("c46-r-p-filleul"), ppar = num46("c46-r-p-parrain");
    if (ptype === "pct" && (pfil > 100 || ppar > 100)) return "Un pourcentage de parrainage ne peut pas dépasser 100.";
    d.parrainage = { actif: ck46("c46-r-p-actif"), type: ptype, filleul: pfil, parrain: ppar, minimum: num46("c46-r-p-minimum"), max_remise: num46("c46-r-p-max"), avoir_jours: Math.min(3650, Math.trunc(num46("c46-r-p-jours"))) };
    d.infos = collecterStudio(Object.assign({}, d.infos || {}, { canaux_client: CANAUX_CLIENT.filter(function (c) { return ck46("c46-r-cc-" + c[0]); }).map(function (c) { return c[0]; }) }));
    if (document.getElementById("c46-r-prix-prefixe-mode")) {
      var modePrefixe = txt46("c46-r-prix-prefixe-mode");
      d.infos.prix_prefixe_actif = modePrefixe === "des" || modePrefixe === "a-partir-de";
      d.infos.prix_prefixe_libelle = modePrefixe === "des" ? "des" : "a-partir-de";
    }
    if (document.getElementById("c46-r-bouton-variantes")) {
      var bv = txt46("c46-r-bouton-variantes");
      d.infos.bouton_variantes = bv === "voir" || bv === "fiche" ? bv : "choisir";
    }
    if (document.getElementById("c46-r-vocab")) d.vocabulaire = txt46("c46-r-vocab") || "auto";
    collecterMessagesBot(d);
    var errRdv = collecterRendezVous(d); if (errRdv) return errRdv;
    var errVc = collecterVerification(d); if (errVc) return errVc;
    var errLg = collecterLegal(d); if (errLg) return errLg;
    if (window.STVParcours && document.getElementById("c46-r-q-offrir")) {
      d.questions_client = {};
      window.STVParcours.ORDRE.forEach(function (k) { d.questions_client[k] = ck46("c46-r-q-" + k); });
    }
    var tel = function (v) { return String(v).replace(/[^\d]/g, ""); };
    d.contact = CANAUX_PUBLICS.map(function (c) {
      var v = txt46("c46-r-c-" + c[0]);
      if (c[0] === "whatsapp") { v = tel(v); if (/^0[1-9]\d{8}$/.test(v)) v = "33" + v.slice(1); else if (/^00\d{8,15}$/.test(v)) v = v.slice(2); } /* V183 : 06… → 336… pour que WhatsApp ouvre la bonne conversation */
      else if (c[0] === "phone") v = v.replace(/[^\d+ ]/g, "").trim();
      else if (c[0] === "telegram") v = v.replace(/^https?:\/\/(www\.)?t\.me\//i, "").replace(/^@/, "").replace(/\/+$/, "");
      else if (c[0] === "snapchat") v = v.replace(/^https?:\/\/(www\.)?snapchat\.com\/add\//i, "").replace(/^@/, "").replace(/\/+$/, "");
      return { cle: c[0], nom: c[1].replace(/ \(.*\)/, ""), famille: c[2], valeur: v,
        actif: !!v && ck46("c46-r-c-actif-" + c[0]), type: c[0] };
    }).filter(function (c) { return c.valeur; });
    var url = d.contact.filter(function (c) { return c.cle === "site"; })[0];
    if (url && url.actif && !/^https?:\/\//i.test(url.valeur)) return "Le site web doit commencer par http:// ou https://.";
    var mail = d.contact.filter(function (c) { return c.cle === "mail"; })[0];
    if (mail && mail.actif && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail.valeur)) return "L’adresse e-mail n’est pas valide.";
    var wa = d.contact.filter(function (c) { return c.cle === "whatsapp"; })[0];
    if (wa && wa.actif && (wa.valeur.length < 8 || wa.valeur.length > 15)) return "Le numéro WhatsApp doit comporter 8 à 15 chiffres (indicatif compris).";
    if (document.getElementById("c46-r-pl-style")) d.prechargeur = cfgPrechargeurForm();
    if (document.getElementById("c46-r-son-actif")) {
      d.infos = Object.assign({}, d.infos || {});
      d.infos.son = cfgSonForm();
      if (valChamp("c46-r-son-actif") === true && !d.infos.son.url) return "Déposez d’abord un son, ou décochez « Activer le son sur ma boutique ».";
      if (d.infos.son.actif && !d.infos.son.declencheurs.length) return "Choisissez au moins un moment où jouer le son.";
    }
    if (document.getElementById("c46-r-logo-fond")) {
      d.infos = Object.assign({}, d.infos || {});
      d.infos.logo_fond = ck46("c46-r-logo-fond");
      d.infos.theme_logo = ck46("c46-r-logo-theme");
      d.infos.banniere_logo = ck46("c46-r-logo-banniere");
    }
    d.accueil = Object.assign({}, d.accueil || {}, {
      actif: ck46("c46-r-a-actif"), titre: txt46("c46-r-a-titre"), commentaire: txt46("c46-r-a-commentaire"), bouton: txt46("c46-r-a-bouton"),
      frequence: txt46("c46-r-a-freq") || "once"
    });
    if (document.getElementById("c46-r-a-emoji")) d.accueil.emoji_suivi = (txt46("c46-r-a-emoji").match(/[\s\S]/gu) || []).slice(0, 4).join("");
    if (JSON.stringify(d).length > LIMITE_REGLAGES) return "Les réglages dépassent la taille autorisée : retirez des médias de catalogue ou raccourcissez les textes.";
    return "";
  }
  var ICONES_RUBRIQUES = { "Préchargeur": "⏳", "Son de la boutique": "🔊", "Suivi GPS": "📍", "Identité": "🏷️", "Livraison": "🚚", "Modes de service": "🤝", "Règlement": "💳", "Parrainage": "🎁", "Canaux": "💬", "Questions": "📝", "Noms des étapes": "🏷️", "Rendez-vous": "📅", "Vérification": "🪪", "Coordonnées": "📞", "Fenêtre": "📲", "Apparence": "🎨", "Modèle": "🖌️", "Notifications": "🔔", "Variantes": "🧩", "Informations légales": "⚖️", "Messages envoyés": "✉️", "Comment vos clients": "💡", "Sur ce téléphone": "📱", "Assistance": "🛟" };
  /* V203 : icônes personnelles des rubriques. Un fichier déposé dans docs/icones/ (ex. ma-boutique.svg ou identite.png)
     remplace l'émoji de la rubrique du même nom ; sans fichier, l'émoji reste. Les essais sont gardés en mémoire le temps de la page. */
  var ICONES_PERSO = {};
  /* V263 : normalise les libellés avant de chercher les fichiers de docs/icones/. */
  function nomIcone(nom) {
    /* V276 : accents vraiment retirés (avant, l'expression était mal écrite : « Prévenir » donnait « pre-venir »). */
    var cle = String(nom || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (cle.indexOf("telegram") >= 0 || cle === "tg") return "telegram";
    if (cle.indexOf("whatsapp") >= 0 || cle === "wa" || cle.indexOf("what-s-app") >= 0) return "whatsapp";
    if (cle.indexOf("coordonnees") >= 0 || cle.indexOf("appel") >= 0 || cle.indexOf("telephone") >= 0 || cle === "phone" || cle === "tel" || cle === "call") return "appel";
    return cle;
  }
  function trouverIcone(nom) {
    if (!ICONES_PERSO[nom]) ICONES_PERSO[nom] = new Promise(function (ok) {
      var ext = ["svg", "png", "webp", "jpg", "jpeg"], k = 0;
      (function essai() {
        if (k >= ext.length) { ok(""); return; }
        var src = new URL("/icones/" + nom + "." + ext[k++], location.origin).href, im = new Image();
        im.onload = function () { ok(src); }; im.onerror = essai; im.src = src;
      })();
    });
    return ICONES_PERSO[nom];
  }
  function appliquerIcones() {
    Array.prototype.forEach.call(root.querySelectorAll("[data-icone]:not([data-icone-ok])"), function (el) {
      el.setAttribute("data-icone-ok", "1");
      var nom = el.getAttribute("data-icone"); if (!nom) return;
      trouverIcone(nom).then(function (src) {
        if (!src) return;
        var img = document.createElement("img"); img.src = src; img.alt = ""; img.className = "c46-ico-perso";
        el.textContent = ""; el.appendChild(img);
      });
    });
  }
  /* Découpe le contenu à chaque titre <h3> et range chaque rubrique dans un bloc repliable. */
  function accordeon(html) {
    var morceaux = html.split("<h3>").slice(1);
    return morceaux.map(function (m, i) {
      var fin = m.indexOf("</h3>");
      var titre = m.slice(0, fin), corps = m.slice(fin + 5);
      var cle = titre.replace(/<[^>]*>/g, "").trim();
      var icone = "•", cleIcone = cle;
      Object.keys(ICONES_RUBRIQUES).forEach(function (k) { if (cle.indexOf(k) === 0) { icone = ICONES_RUBRIQUES[k]; cleIcone = k; } });
      var ouvert = state.accOpen[cle] !== undefined ? state.accOpen[cle] : i === 0;
      var parts = corps.split("<h4>");
      corps = parts[0] + parts.slice(1).map(function (sp) {
        var f = sp.indexOf("</h4>"), st = sp.slice(0, f), cs = cle + " / " + st.replace(/<[^>]*>/g, "").trim();
        var o = state.accOpen[cs] === true;
        return '<details class="c46-acc c46-sub" data-acc="' + escapeHtml(cs) + '"' + (o ? " open" : "") + '><summary>' + st + '</summary><div class="c46-acc-body">' + sp.slice(f + 5) + '</div></details>';
      }).join("");
      return '<details class="c46-acc" data-acc="' + escapeHtml(cle) + '"' + (ouvert ? " open" : "") + '><summary><span class="c46-sico" data-icone="' + nomIcone(cleIcone) + '">' + icone + '</span> ' + titre + '</summary><div class="c46-acc-body">' + corps + '</div></details>';
    }).join("");
  }
  /* Les rubriques des réglages sont rangées en quatre familles repliables (au lieu d'une longue liste).
     Tout reste dans la page : l'enregistrement lit les champs de toutes les familles, ouvertes ou non. */
  /* V222 : rangement pensé pour le commerçant — « être prévenu » (moi) et « prévenir mes clients » sont séparés,
     et tout ce qui touche au bot Telegram et à WhatsApp est au même endroit. */
  var GROUPES_REGLAGES = [
    ["boutique", "🏪", "Ma boutique", "Modifiez les informations, le style et l’accueil de votre vitrine.", ["Identité", "Modèle", "Apparence", "Préchargeur", "Son de la boutique", "Fenêtre", "Assistance"]],
    ["prevenu", "🔔", "Être prévenu de mes commandes", "Choisissez où recevoir une alerte quand une commande arrive.", ["Sur ce téléphone", "Sur Telegram"]],
    ["clients", "💬", "Prévenir mes clients", "Choisissez les canaux et les messages envoyés automatiquement ou manuellement.", ["Comment vos clients", "Canaux", "Messages envoyés", "Votre bot", "Noms des étapes", "Coordonnées"]],
    ["ventes", "🛒", "Ventes et livraison", "Configurez les modes de commande, les paiements, les rendez-vous et le suivi GPS.", ["Livraison", "Modes de service", "Règlement", "Rendez-vous", "Parrainage", "Suivi GPS"]],
    ["securite", "🪪", "Clients et informations légales", "Gérez les demandes d’informations et les protections liées aux clients.", ["Questions", "Vérification", "Informations légales"]]
  ];
  function reglagesGroupes(html) {
    var sections = html.split("<h3>").slice(1).map(function (m) { return "<h3>" + m; });
    var paquets = {};
    sections.forEach(function (sec) {
      var titre = sec.slice(4, sec.indexOf("</h3>")).replace(/<[^>]*>/g, "").trim();
      var g = GROUPES_REGLAGES.filter(function (x) { return x[4].some(function (p) { return titre.indexOf(p) === 0; }); })[0] || GROUPES_REGLAGES[0];
      (paquets[g[0]] = paquets[g[0]] || []).push(sec);
    });
    return GROUPES_REGLAGES.filter(function (g) { return paquets[g[0]]; }).map(function (g) {
      var cle = "groupe:" + g[0];
      return '<details class="c46-acc c46-groupe" data-acc="' + cle + '" data-groupe="' + g[0] + '"' + (state.accOpen[cle] ? " open" : "") + '>' +
        '<summary><span class="c46-gico" data-icone="' + nomIcone(g[2]) + '">' + g[1] + '</span><span class="c46-gtxt">' + escapeHtml(g[2]) + '<small>' + escapeHtml(g[3]) + '</small></span></summary>' +
        '<div class="c46-acc-body">' + accordeon(paquets[g[0]].join("")) + '</div></details>';
    }).join("");
  }
  function settingsView() {
    var gps = '<h3>Suivi GPS du livreur</h3>' +
      '<label class="c46-gps-optin"><input id="c46-gps-optin" type="checkbox"' + (state.settings && state.settings.suivi_gps_client === true ? ' checked' : '') + '> Autoriser le suivi GPS du livreur pour mes clients</label>' +
      '<p class="c46-muted">Désactivé par défaut. Quand cette option est coupée, la position du livreur n’est pas accessible au client. Le livreur doit aussi accepter le partage depuis son téléphone.</p>';
    /* V277 : liste façon « Réglages » du téléphone — une rubrique s'ouvre en plein écran (retour « ‹ Réglages »),
       et le bouton d'enregistrement ne flotte au-dessus du contenu que lorsqu'il y a des modifications. */
    return '<div class="c46-card c46-reglages"><h2>Réglages de la boutique</h2><p class="c46-muted">Touchez une rubrique, modifiez ce dont vous avez besoin, puis enregistrez.</p>' +
      etatAlertesView() +
      reglagesGroupes(boutiqueView() + gps + apparenceView() + telegramView() + pushView() + commentPrevenusView() + assistanceView()) +
      '<div class="c46-actions c46-sticky"><span class="c46-modif-info" aria-hidden="true">Modifications non enregistrées</span><button class="c46-primary" data-c46="save-settings">Enregistrer les réglages</button></div></div>';
  }
  /* V222 : en haut des réglages, l'essentiel en un coup d'œil — où arrivent MES commandes, avec un bouton pour activer. */
  function telegramRelie() { var t = state.telegram; return !!(t && t !== false && (t.mode === "own" || t.mode === "shared") && t.chat_id); }
  function etatAlertesView() {
    if ((!tenant.localDemo && offreActuelle() === "essentielle") || modeAssistance()) return "";
    setTimeout(majEtatAlertes, 0);
    var tg = telegramRelie();
    return '<div class="c46-alertes-etat"><p class="c46-alertes-etat__titre">Où arrivent vos nouvelles commandes ?</p>' +
      '<div class="c46-alertes-etat__ligne"><span>📱 Sur ce téléphone</span><b data-etat-push>…</b><button type="button" data-c46="ouvrir-reglage" data-groupe="prevenu" data-sous="Sur ce téléphone" data-etat-push-btn hidden>Activer</button></div>' +
      '<div class="c46-alertes-etat__ligne"><span>✈️ Sur Telegram</span><b class="' + (tg ? "ok" : "") + '">' + (tg ? "✅ Activé" : "Pas encore") + '</b>' +
        (tg ? '' : '<button type="button" data-c46="ouvrir-reglage" data-groupe="prevenu" data-sous="Sur Telegram">Activer</button>') + '</div>' +
      '<p class="c46-muted">Un seul des deux suffit. Les deux, c’est encore mieux.</p></div>';
  }
  function majEtatAlertes() {
    var b = document.querySelector("[data-etat-push]"), bt = document.querySelector("[data-etat-push-btn]");
    if (!b) return;
    if (!window.STVPush) { b.textContent = "Non disponible ici"; return; }
    window.STVPush.etat().then(function (e) {
      b.className = e === "actif" ? "ok" : "";
      b.textContent = e === "actif" ? "✅ Activé" : e === "refuse" ? "🔕 Bloqué" : e === "ios-installer" ? "Installer l’icône d’abord" : e === "indisponible" ? "Non disponible ici" : "Pas encore";
      if (bt) bt.hidden = e === "actif" || e === "indisponible";
    });
  }
  /* V222 : comment chaque client est prévenu, selon le moyen qu'il a choisi. Le commerçant n'a plus à deviner. */
  function commentPrevenusView() {
    return '<h3>Comment vos clients sont prévenus</h3><div class="c46-prevenus">' +
      '<div><span>✈️</span><p><b>Telegram</b> — automatique. À chaque étape, le bot envoie le message au client. Vous n’avez rien à faire.</p></div>' +
      '<div><span>🔔</span><p><b>Notification sur son téléphone</b> — automatique, si le client l’a activée après sa commande.</p></div>' +
      '<div><span>🟢</span><p><b>WhatsApp ou SMS</b> — en un appui. Dans la commande, touchez <b>« Prévenir »</b> : le message est déjà écrit, il ne reste qu’à l’envoyer.</p></div>' +
      '<div><span>📞</span><p><b>Appel</b> — le numéro du client est dans la commande, touchez-le pour appeler.</p></div>' +
      '</div><p class="c46-muted">Choisissez ci-dessous les moyens proposés à vos clients, et les messages qu’ils reçoivent.</p>' +
      emojiSuiviView();
  }
  /* V226 : emoji affiché en grand dans la fenêtre « Suivez votre commande » qui s'ouvre chez le client juste après sa commande. */
  var EMOJIS_SUIVI = ["👑", "🔥", "💎", "⭐", "🛵", "🍔", "🌿", "☕", "🌸", "🎁"];
  function emojiSuiviView() {
    var e = ((state.settings || {}).accueil || {}).emoji_suivi || "";
    return '<h4>Votre emoji sur la fenêtre de suivi</h4>' +
      '<p class="c46-muted">Juste après sa commande, votre client voit une fenêtre « Suivez votre commande en direct ». Choisissez l’emoji qui y apparaît en grand. Vide : le logo de votre boutique.</p>' +
      '<div class="c46-emojis" role="group" aria-label="Emojis proposés">' + EMOJIS_SUIVI.map(function (x) {
        return '<button type="button" data-c46="emoji-suivi" data-emoji="' + x + '" aria-pressed="' + (x === e ? "true" : "false") + '">' + x + '</button>'; }).join("") +
      '<button type="button" data-c46="emoji-suivi" data-emoji="" aria-pressed="' + (e ? "false" : "true") + '">Logo</button></div>' +
      '<label for="c46-r-a-emoji">Ou tapez le vôtre</label><input id="c46-r-a-emoji" maxlength="8" autocomplete="off" placeholder="ex. 👑" value="' + escapeHtml(e) + '">';
  }
  /* V224 : accès assistance. Le commerçant autorise l'équipe ShopTavitrine pour 24 h, 7 jours ou 30 jours, sans donner
     ses identifiants ; il peut arrêter à tout moment et voit chaque modification faite. Le serveur vérifie tout. */
  function modeAssistance() { return !!(state.assistance && state.assistance.role === "assistance"); }
  function dateHeureFr(v) {
    try { return new Date(v).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }); } catch (e) { return String(v || ""); }
  }
  var NOMS_JOURNAL = { products: "produits", categories: "catégories", orders: "commandes", settings: "réglages", drivers: "livreurs", payments: "paiements",
    reviews: "avis", notifications: "notifications", bookings: "rendez-vous", photos: "photos", livreurs: "livreurs" };
  function assistanceView() {
    if (tenant.localDemo || modeAssistance()) return "";
    var a = state.assistance || {}, actif = !!a.fin;
    var j = (a.journal || []).slice(0, 8);
    return '<h3>Assistance ShopTavitrine</h3><p class="c46-muted">Besoin d’aide pour installer ou modifier votre boutique ? Autorisez l’équipe ShopTavitrine à intervenir, <b>sans donner vos identifiants</b>. Vous pouvez arrêter à tout moment.</p>' +
      (actif
        ? '<p class="c46-tg-ok">🛟 Assistance autorisée jusqu’au ' + escapeHtml(dateHeureFr(a.fin)) + '.</p><div class="c46-actions"><button data-c46="assist-off">Arrêter l’accès maintenant</button></div>'
        : '<p class="c46-muted">Aucun accès autorisé pour le moment.</p>') +
      '<div class="c46-actions"><button class="c46-primary" data-c46="assist-on" data-heures="24">' + (actif ? "Prolonger 24 h" : "Autoriser 24 h") + '</button>' +
      '<button data-c46="assist-on" data-heures="168">7 jours</button><button data-c46="assist-on" data-heures="720">30 jours</button></div>' +
      (j.length ? '<p class="c46-muted" style="margin-top:12px"><b>Dernières interventions</b></p><ul class="c46-journal">' + j.map(function (x) {
        return '<li>' + escapeHtml(dateHeureFr(x.cree_le)) + ' · ' + escapeHtml(NOMS_JOURNAL[x.ressource] || x.ressource) + '</li>';
      }).join("") + '</ul>' : '');
  }
  /* V122 : notifications Telegram de la boutique, deux modes au choix. */
  /* V186 — notifications sur ce téléphone (même application fermée), en plus ou à la place de Telegram.
     L'état réel (activé, bloqué, iPhone à installer…) est lu après l'affichage. */
  function pushView() {
    if (modeAssistance()) return '<h3>Sur ce téléphone</h3><p class="c46-muted">🛟 À activer par le commerçant sur son propre téléphone.</p>';
    var h = '<h3>Sur ce téléphone</h3><p class="c46-muted">Chaque nouvelle commande fait sonner ce téléphone, même quand la gestion est fermée. À activer sur chaque téléphone ou ordinateur qui doit sonner.</p>';
    if (tenant.localDemo) return h + '<p class="c46-message" data-type="info">🧪 Démonstration : aucune notification n’est envoyée depuis la démo. L’activation se fait depuis votre vraie boutique.</p>';
    if (offreActuelle() === "essentielle") return h + verrouComplete("Les notifications sur téléphone");
    setTimeout(majPushEtat, 0);
    return h + '<p class="c46-muted" data-push-etat>Vérification…</p><div class="c46-actions" data-push-actions hidden>' +
      '<button class="c46-primary" data-c46="push-on">🔔 Recevoir les commandes sur ce téléphone</button> <button data-c46="push-off" hidden>Arrêter sur ce téléphone</button></div>';
  }
  function majPushEtat() {
    var zone = document.querySelector("[data-push-etat]"), act = document.querySelector("[data-push-actions]");
    if (!zone || !act) return;
    if (!window.STVPush) { zone.textContent = "Indisponible sur ce navigateur."; return; }
    window.STVPush.etat().then(function (e) {
      var on = act.querySelector('[data-c46="push-on"]'), off = act.querySelector('[data-c46="push-off"]');
      var txt = { indisponible: "Ce navigateur ne permet pas les notifications. Essayez avec Chrome, Edge, Firefox ou Safari à jour.",
        "ios-installer": "Sur iPhone : touchez Partager → « Sur l’écran d’accueil », ouvrez la gestion depuis cette icône, puis revenez ici.",
        refuse: "🔕 Notifications bloquées pour ce site : autorisez-les dans les réglages du téléphone ou du navigateur.",
        actif: "✅ Notifications activées sur ce téléphone.", inactif: "Pas encore activé sur ce téléphone." }[e] || "";
      zone.textContent = txt;
      var visible = e === "actif" || e === "inactif";
      act.hidden = !visible;
      if (on) { on.disabled = false; on.textContent = e === "actif" ? "🔔 Vérifier l’abonnement de ce téléphone" : "🔔 Recevoir les commandes sur ce téléphone"; }
      if (off) off.hidden = e !== "actif";
    });
  }
  /* V188 : messages envoyés aux clients par le bot (et par les notifications), réglables étape par étape.
     Variables : {client} {ref} {boutique} {total}. Laisser vide = message par défaut. Décocher = étape en silence. */
  var ETAPES_BOT = [
    ["confirmee", "✅ Commande confirmée", "✅ Commande confirmée"],
    ["preparee", "📦 Commande prête", "📦 Votre commande est prête, elle part bientôt en livraison."],
    ["expediee", "🚚 En route", "🚚 Votre commande est en route."],
    ["livree", "🎯 Livrée", "🎯 Commande livrée. Merci de votre confiance !"],
    ["annulee", "❌ Annulée", "❌ Commande annulée"]
  ];
  function messagesBotView(st) {
    var h = '<h3>Messages envoyés à vos clients</h3>';
    if (!tenant.localDemo && offreActuelle() === "essentielle") return h + verrouComplete("Les messages de suivi envoyés à vos clients");
    var bot = st.bot && typeof st.bot === "object" ? st.bot : {}, msgs = bot.messages || {}, muets = Array.isArray(bot.muets) ? bot.muets : [];
    h = botVitrineView(bot) + h;
    h += '<p class="c46-muted">Ce que reçoivent vos clients à chaque étape (Telegram et notification sur téléphone). Laissez vide pour garder le message par défaut. ' +
      'Vous pouvez écrire <code>{client}</code>, <code>{ref}</code>, <code>{boutique}</code> ou <code>{total}</code> : ils seront remplacés automatiquement.</p>';
    ETAPES_BOT.forEach(function (e) {
      h += '<div class="c46-bot-etape">' + cochePl("c46-bot-on-" + e[0], "Prévenir le client : " + e[1], muets.indexOf(e[0]) === -1) +
        '<textarea id="c46-bot-m-' + e[0] + '" maxlength="300" rows="2" aria-label="Message pour l’étape ' + escapeHtml(e[1]) + '" placeholder="' + escapeHtml(e[2]) + '">' + escapeHtml(msgs[e[0]] || "") + '</textarea></div>';
    });
    h += champ46("c46-bot-signature", "Signature (ajoutée à la fin de chaque message)", bot.signature || "", "text", "Ex. — L’équipe du Café du Port ☕");
    return h + '<div class="c46-live" data-live="bot" aria-label="Aperçu du message"></div>';
  }
  function collecterMessagesBot(d) {
    if (!document.getElementById("c46-bot-accueil")) return;
    var messages = {}, muets = [];
    ETAPES_BOT.forEach(function (e) {
      var v = txt46("c46-bot-m-" + e[0]).slice(0, 300); if (v) messages[e[0]] = v;
      if (!ck46("c46-bot-on-" + e[0])) muets.push(e[0]);
    });
    var img = null; try { img = JSON.parse(txt46("c46-bot-image") || "null"); } catch (e) { img = null; }
    d.bot = { accueil: txt46("c46-bot-accueil").slice(0, 400), signature: txt46("c46-bot-signature").slice(0, 120), messages: messages, muets: muets,
      image: img && img.path ? { path: String(img.path).slice(0, 300), url: String(img.url || "").slice(0, 500) } : null,
      menu: menuBotForm(), relais: ck46("c46-bot-relais"), annuaire: ck46("c46-bot-annuaire") };
  }
  /* V211 : vitrine de la boutique dans le bot Telegram (accueil, image, menu, messages des clients).
     Le lien t.me/<bot>?start=b_<boutique> ouvre directement CETTE boutique, même sur le bot partagé. */
  var TYPES_MENU_BOT = [["boutique", "🛍️ Voir la boutique", "Ouvre votre boutique dans Telegram"], ["suivi", "📦 Suivre ma commande", "Ouvre la page de suivi"],
    ["texte", "ℹ️ Infos", "Affiche votre texte (horaires, zone, FAQ…)"], ["whatsapp", "💬 WhatsApp", "Votre numéro WhatsApp des coordonnées"], ["telephone", "📞 Appeler", "Affiche votre numéro de téléphone"]];
  function lienBotVitrine() {
    var T = window.CORNER69_TENANT || {}, t = state.telegram || {};
    var bot = String(T.telegram_bot || (t.mode === "own" ? t.bot_username : t.mode === "shared" ? t.partage_bot : "") || "").replace(/^@/, "");
    return /^[A-Za-z0-9_]{5,64}$/.test(bot) && /^[a-z0-9][a-z0-9-]{1,48}$/.test(tenant.slug || "") ? "https://t.me/" + bot + "?start=b_" + tenant.slug : "";
  }
  function ligneMenuBot(m) {
    m = m || { type: "boutique" };
    var type = TYPES_MENU_BOT.some(function (x) { return x[0] === m.type; }) ? m.type : "boutique";
    return '<div class="c46-bm" data-bm>' +
      '<select class="c46-bm-type" aria-label="Type de bouton">' + TYPES_MENU_BOT.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === type ? " selected" : "") + '>' + escapeHtml(x[1]) + '</option>'; }).join("") + '</select>' +
      '<input class="c46-bm-lib" maxlength="40" aria-label="Texte du bouton" placeholder="Texte du bouton (facultatif)" value="' + escapeHtml(m.libelle || "") + '">' +
      '<button type="button" class="c46-bm-x" data-c46="bm-retirer" aria-label="Retirer ce bouton">✕</button>' +
      '<textarea class="c46-bm-texte" maxlength="500" rows="3" aria-label="Texte affiché" placeholder="Ex. Ouvert du mardi au samedi, 10 h – 19 h. Livraison à Marseille et alentours."' + (type === "texte" ? "" : " hidden") + '>' + escapeHtml(m.texte || "") + '</textarea>' +
      '<small class="c46-muted c46-bm-aide">' + escapeHtml((TYPES_MENU_BOT.filter(function (x) { return x[0] === type; })[0] || [])[2] || "") + '</small></div>';
  }
  function menuBotForm() {
    return Array.prototype.slice.call(root.querySelectorAll("[data-bm]"), 0, 6).map(function (r) {
      var o = { type: r.querySelector(".c46-bm-type").value, libelle: String(r.querySelector(".c46-bm-lib").value || "").trim().slice(0, 40) };
      if (o.type === "texte") o.texte = String(r.querySelector(".c46-bm-texte").value || "").trim().slice(0, 500);
      return o;
    }).filter(function (o) { return o.type !== "texte" || (o.libelle && o.texte); });
  }
  function botVitrineView(bot) {
    var lien = lienBotVitrine(), img = bot.image && bot.image.path ? bot.image : null;
    var menu = Array.isArray(bot.menu) ? bot.menu : [{ type: "boutique" }, { type: "suivi" }];
    return '<h3>Votre bot Telegram : accueil et menu</h3>' +
      '<p class="c46-muted">Ce que voit un client qui ouvre votre bot : votre image, votre message d’accueil et vos boutons. Chaque client reste rattaché à votre boutique : ses commandes et ses messages ne se mélangent jamais avec ceux d’une autre boutique.</p>' +
      (lien ? '<div class="c46-botlien"><code data-bot-lien>' + escapeHtml(lien) + '</code><div class="c46-actions"><button type="button" data-c46="bot-copier">📋 Copier le lien</button>' +
        '<a target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(lien) + '">📤 Partager</a><a target="_blank" rel="noopener" href="' + escapeHtml(lien) + '">▶ Essayer</a></div>' +
        '<p class="c46-muted">Mettez ce lien en story, en bio ou sur vos flyers : le client arrive directement chez vous dans le bot.</p></div>'
        : '<p class="c46-muted">🔗 Votre lien de bot apparaîtra ici dès que Telegram sera activé (Réglages → Être prévenu de mes commandes → Sur Telegram).</p>') +
      '<div class="c46-live" data-live="botvitrine" aria-label="Aperçu de votre bot"></div>' +
      '<input type="hidden" id="c46-bot-image" value="' + escapeHtml(img ? JSON.stringify({ path: img.path, url: img.url }) : "") + '">' +
      '<div class="c46-upload"><label class="c46-upload-btn" for="c46-bot-file">🖼️ Image d’accueil</label>' +
      '<input id="c46-bot-file" class="c46-file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif">' +
      '<button type="button" class="c46-upload-btn" data-c46="bot-img-retirer"' + (img ? '' : ' hidden') + '>🗑️ Retirer l’image</button></div>' +
      '<label for="c46-bot-accueil">Message d’accueil</label><textarea id="c46-bot-accueil" maxlength="400" rows="3" placeholder="Bonjour 👋 Bienvenue chez nous ! Commandez en un geste et suivez votre commande ici.">' + escapeHtml(bot.accueil || "") + '</textarea>' +
      '<h4>Boutons du menu</h4><div id="c46-bot-menu">' + menu.slice(0, 6).map(ligneMenuBot).join("") + '</div>' +
      '<div class="c46-actions"><button type="button" data-c46="bm-ajouter">➕ Ajouter un bouton</button></div>' +
      '<p class="c46-muted">Jusqu’à 6 boutons. Le bouton WhatsApp utilise le numéro de vos coordonnées.</p>' +
      cochePl("c46-bot-relais", "Recevoir dans Telegram les messages de mes clients (je réponds en citant leur message)", bot.relais !== false) +
      cochePl("c46-bot-annuaire", "Apparaître dans la liste « Nos boutiques » du bot ShopTavitrine", bot.annuaire === true) +
      '<h4>Messages de suivi</h4>';
  }
  function apercuBotVitrine() {
    var nomB = valChamp("c46-r-nom") || tenant.nom || "Votre boutique", img = null;
    try { img = JSON.parse(valChamp("c46-bot-image") || "null"); } catch (e) { img = null; }
    var acc = valChamp("c46-bot-accueil") || "Bonjour 👋 Bienvenue !", relais = valChamp("c46-bot-relais") === true;
    var bts = menuBotForm().map(function (m) { return escapeHtml(m.libelle || ((TYPES_MENU_BOT.filter(function (x) { return x[0] === m.type; })[0] || [])[1] || "")); });
    return '<div class="c46-tgbulle c46-tgvitrine">' + (img && img.url ? '<img src="' + escapeHtml(img.url) + '" alt="">' : '') +
      '<b>🏪 ' + escapeHtml(nomB) + '</b><br><br>' + escapeHtml(acc).replace(/\n/g, "<br>") +
      (relais ? '<br><br>💬 Écrivez votre message ici : il est transmis directement à la boutique.' : '') +
      '<br>🪪 Votre identifiant Telegram : <code>123456789</code></div>' +
      '<div class="c46-tgclavier">' + bts.map(function (b) { return '<span>' + b + '</span>'; }).join("") + '</div>' +
      '<p class="c46-live-legend">Aperçu Telegram · ce que voit un client qui ouvre votre lien</p>';
  }
  /* V246 : protection d'entrée du bot propre (captcha, canal à rejoindre) avant le menu d'accueil des clients. */
  function gardeView(t) {
    var g = t.garde || {};
    return '<div class="c46-tg-option"><b>🛡️ Protection d’entrée du bot</b>' +
      '<p class="c46-muted">Avant d’atteindre le menu d’accueil, vos clients passent ce contrôle une seule fois. Vous n’y êtes jamais soumis vous-même : pour l’essayer, ouvrez votre bot avec un autre compte Telegram.</p>' +
      cochePl("c46-tg-captcha", "Captcha : un petit calcul à valider", g.captcha === true) +
      '<label for="c46-tg-canal">Canal à rejoindre (facultatif)</label><input id="c46-tg-canal" maxlength="40" autocomplete="off" placeholder="@moncanal" value="' + escapeHtml(g.canal || "") + '">' +
      '<label for="c46-tg-lien">Lien d’invitation du canal (obligatoire pour un canal privé)</label><input id="c46-tg-lien" maxlength="100" autocomplete="off" placeholder="https://t.me/+…" value="' + escapeHtml(g.lien || "") + '">' +
      '<p class="c46-muted">Pour vérifier que vos clients ont bien rejoint le canal, ajoutez votre bot comme <b>administrateur</b> du canal (Telegram : votre canal → Administrateurs → Ajouter). Enregistrer refuse le canal tant que ce n’est pas fait. Si Telegram ne permet plus de vérifier, vos clients ne sont pas bloqués.</p></div>';
  }
  function telegramView() {
    if (modeAssistance()) return '<h3>Sur Telegram</h3><p class="c46-muted">🛟 La liaison Telegram se fait par le commerçant, depuis son propre Telegram.</p>';
    var t = state.telegram;
    if (t === undefined || t === null) return '<h3>Sur Telegram</h3><p class="c46-muted">Chargement…</p>';
    if (t === false) return '<h3>Sur Telegram</h3><p class="c46-muted">Indisponible pour le moment.</p>';
    /* V187 : formule Essentielle → le bot fait partie de la Complète. */
    if (!tenant.localDemo && (t.offre === "essentielle" || offreActuelle() === "essentielle")) return '<h3>Sur Telegram</h3>' + verrouComplete("Le bot Telegram de suivi");
    var opts = [["off", "Désactivées"], ["own", "Mon propre bot (je crée mon bot avec @BotFather)"]];
    if (t.partage_disponible) opts.push(["shared", "Bot de la plateforme (aucun bot à créer)"]);
    var h = '<h3>Sur Telegram</h3><p class="c46-muted">Recevez chaque nouvelle commande et chaque paiement déclaré. Vos clients qui choisissent Telegram sont prévenus à chaque étape.</p>' +
      (tenant.localDemo ? '<p class="c46-message" data-type="info">🧪 Démonstration : aucun message Telegram n’est envoyé depuis la démo. Les réglages s’enregistrent sur cet appareil pour vous montrer le fonctionnement ; la liaison et l’envoi réels se font depuis votre vraie boutique.</p>' : '') +
      '<label for="c46-tg-mode">Mode</label><select id="c46-tg-mode">' + optionsListe(opts, t.mode) + '</select>' +
      '<div data-tg-bloc="actif"' + (t.mode === "own" || t.mode === "shared" ? '' : ' hidden') + '>' +
      champ46("c46-tg-chat", "Identifiant de votre chat Telegram", t.chat_id, "text", "Un nombre (négatif pour un groupe).");
    /* V160 : chaque bloc n'apparaît que pour le mode choisi dans la liste. */
    h += '<div data-tg-bloc="own"' + (t.mode === "own" ? '' : ' hidden') + '>' +
      '<label for="c46-tg-token">Token de votre bot</label><input id="c46-tg-token" type="password" autocomplete="off" placeholder="' +
      (t.token_enregistre ? 'Enregistré ✓ — laissez vide pour le conserver' : '123456789:AA…') + '">' +
      '<p class="c46-muted">Créez votre bot avec @BotFather dans Telegram, puis collez ici le token qu’il vous donne. Il est chiffré et n’est jamais ré-affiché.</p>' +
      /* V188 : votre bot fait tout comme celui de la plateforme (menu, suivi, avancer / revenir), relié en un geste. */
      (t.mode === "own" && t.token_enregistre && t.bot_username ? (function () {
        var co = state.tgCode && state.tgCode.propre ? state.tgCode : null;
        var l = co ? "https://t.me/" + encodeURIComponent(t.bot_username) + "?start=" + encodeURIComponent(co.code) : "";
        return '<div class="c46-tg-option"><b>🤖 Votre bot @' + escapeHtml(t.bot_username) + '</b>' +
          (t.chat_id ? '<p class="c46-tg-ok">✅ Relié : vos commandes arrivent sur votre bot, avec le menu 📋 Commandes · 🆕 Nouvelles · 📊 Aujourd’hui · 🔎 Chercher.</p>' : '') +
          (l ? '<a class="c46-tg-ouvrir" href="' + escapeHtml(l) + '" target="_blank" rel="noopener noreferrer">✈️ Ouvrir mon bot</a>' +
               '<p class="c46-muted">Touchez <b>« Démarrer »</b> dans Telegram. <span class="c46-tg-attente">En attente de Telegram…</span> Sinon, envoyez à votre bot : <code>/start ' + escapeHtml(co.code) + '</code></p>'
             : '<div class="c46-actions"><button class="c46-primary" data-c46="tg-link-own">🔗 ' + (t.chat_id ? 'Relier à nouveau ce téléphone à mon bot' : 'Relier mon bot en un geste') + '</button></div>') +
          '<p class="c46-muted">Vos clients qui écrivent à votre bot reçoivent votre message d’accueil et leur identifiant ; ils ne voient jamais vos commandes.</p></div>';
      })() : '') + (t.mode === "own" && t.token_enregistre ? gardeView(t) : '') + '</div>';
    if (t.partage_disponible) {
      /* V165 : liaison en un geste — Telegram s'ouvre avec le code déjà rempli ; l'identifiant revient tout seul. */
      var c = state.tgCode, lien = c && t.partage_bot ? "https://t.me/" + encodeURIComponent(t.partage_bot) + "?start=" + encodeURIComponent(c.code) : "";
      h += '<div data-tg-bloc="shared"' + (t.mode === "shared" ? '' : ' hidden') + '>' +
        (t.chat_id ? '<p class="c46-tg-ok">✅ Telegram relié' + (t.partage_bot ? ' à @' + escapeHtml(t.partage_bot) : '') + '.</p>' : '') +
        '<div class="c46-tg-option"><b>⚡ Recevoir sur le Telegram de ce téléphone</b>' +
        (lien
          ? '<a class="c46-tg-ouvrir" href="' + escapeHtml(lien) + '" target="_blank" rel="noopener noreferrer">✈️ Ouvrir Telegram</a>' +
            '<p class="c46-muted">Dans Telegram, touchez <b>« Démarrer »</b> : votre identifiant se remplit tout seul ici. <span class="c46-tg-attente">En attente de Telegram…</span></p>' +
            '<p class="c46-muted">Si rien ne se passe, envoyez au bot ce message : <code>/start ' + escapeHtml(c.code) + '</code> (valable ' + escapeHtml(c.valable_minutes) + ' min).</p>'
          : '<div class="c46-actions"><button class="c46-primary" data-c46="tg-link">🔗 ' + (t.chat_id ? 'Relier à nouveau le Telegram de ce téléphone' : 'Relier mon Telegram en un geste') + '</button></div>' +
            '<p class="c46-muted">Vos commandes vous seront envoyées par ' + (t.partage_bot ? '<b>@' + escapeHtml(t.partage_bot) + '</b>' : 'le bot de la plateforme') + '. Le plus simple : pas besoin de chercher ni de copier votre identifiant. Telegram s’ouvre, vous touchez « Démarrer », c’est tout.</p>') +
        '</div></div>';
    }
    /* V165 : identifiant d'un autre compte ou d'un groupe — disponible dans les deux modes, avec son explication. */
    h += '<div class="c46-tg-option"><b>🔎 Trouver un identifiant particulier</b>' +
      '<p class="c46-muted">À utiliser si les commandes doivent arriver sur un autre compte Telegram que celui de ce téléphone (un associé, un groupe d’équipe…), ou avec votre propre bot. Telegram s’ouvre : touchez « Démarrer » depuis le compte concerné, le robot répond avec un nombre. Collez-le dans le champ « Identifiant » ci-dessus, puis enregistrez.</p>' +
      '<a class="c46-tg-trouver" href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer">🔎 Trouver un identifiant</a></div>';
    return h + '</div><div class="c46-actions"><button class="c46-primary" data-c46="tg-save">Enregistrer les notifications</button> <button data-c46="tg-test"' + (t.mode === "own" || t.mode === "shared" ? '' : ' hidden') + '>Envoyer un message de test</button></div>';
  }
  /* V165 : après « Relier », on interroge le serveur toutes les 3 s jusqu'à ce que le bot ait reçu « Démarrer »
     (15 minutes au plus, durée de validité du code). */
  var minuteurTg = null;
  function attendreLiaisonTelegram() {
    if (minuteurTg) clearInterval(minuteurTg);
    var avant = (state.telegram && state.telegram.chat_id) || "", debut = Date.now();
    minuteurTg = setInterval(function () {
      if (Date.now() - debut > 15 * 60000 || !document.getElementById("c46-tg-mode")) { clearInterval(minuteurTg); minuteurTg = null; return; }
      call("telegram", "get").then(function (r) {
        var t = r && r.telegram;
        if (t && t.chat_id && (t.chat_id !== avant || !state.tgCode)) {
          clearInterval(minuteurTg); minuteurTg = null;
          state.telegram = t; state.tgCode = null; render();
          message("✅ Telegram relié : vous recevrez ici les nouvelles commandes.", "success");
        }
      }).catch(function () {});
    }, 3000);
  }
  function donneesLisibles(d) {
    d = d && typeof d === "object" ? d : {};
    return Object.keys(d).map(function (k) {
      var v = d[k];
      if (v && typeof v === "object") v = Array.isArray(v) ? v.join(", ") : Object.keys(v).map(function (x) { return x + " : " + v[x]; }).join(" · ");
      return escapeHtml(k.replace(/_/g, " ")) + " : " + escapeHtml(String(v));
    }).join("<br>");
  }
  /* =========================================================
     V280 : STATISTIQUES et SAUVEGARDE DES DONNÉES
     Les chiffres viennent du serveur sans nom, téléphone ni adresse (une empreinte suffit pour compter les clients).
     La période en cours est comparée à la précédente de même durée. Les annulées ne comptent pas dans les ventes.
     ========================================================= */
  var PERIODES_STATS = [[7, "7 jours"], [30, "30 jours"], [365, "12 mois"]];
  function chargerStats() {
    var j = state.statsJours || 30;
    state.statsErreur = "";
    return call("orders", "stats", { data: { jours: j * 2 } }).then(function (r) { state.statsItems = r.items || []; state.statsComplet = r.complet !== false; state.statsPour = j; })
      .catch(function (e) { state.statsItems = []; state.statsErreur = (e && e.message) || "Statistiques indisponibles pour le moment."; });
  }
  function calculStats(items, jours) {
    var fin = Date.now(), debut = fin - jours * 86400000, avant = debut - jours * 86400000;
    function bloc(de, a) {
      var l = items.filter(function (o) { var t = Date.parse(o.cree_le); return t >= de && t < a; });
      var ok = l.filter(function (o) { return o.statut !== "annulee"; });
      var ca = ok.reduce(function (x, o) { return x + (Number(o.total) || 0); }, 0);
      var parClient = Object.create(null);
      ok.forEach(function (o) { if (o.client) parClient[o.client] = (parClient[o.client] || 0) + 1; });
      var clients = Object.keys(parClient), fideles = clients.filter(function (c) { return parClient[c] > 1; }).length;
      return { liste: ok, ca: ca, nb: ok.length, annulees: l.length - ok.length, panier: ok.length ? ca / ok.length : 0, clients: clients.length, fideles: fideles };
    }
    return { now: bloc(debut, fin + 60000), avant: bloc(avant, debut), debut: debut };
  }
  function evolution(a, b) {
    if (!b) return a ? '<small class="c46-st-evo c46-st-evo--plus">nouveau</small>' : '';
    var p = Math.round((a - b) / b * 100);
    return '<small class="c46-st-evo ' + (p > 0 ? "c46-st-evo--plus" : p < 0 ? "c46-st-evo--moins" : "") + '">' + (p > 0 ? "+" : "") + p + ' %</small>';
  }
  function barres(valeurs, libelles, format, accent) {
    var max = Math.max.apply(null, valeurs.concat([0])) || 1;
    return '<div class="c46-st-barres" style="--n:' + valeurs.length + '">' + valeurs.map(function (v, i) {
      return '<div class="c46-st-col' + (accent === i ? ' on' : '') + '" title="' + escapeHtml(libelles[i] + " : " + format(v)) + '"><i style="height:' + Math.max(v ? 4 : 1, Math.round(v / max * 100)) + '%"></i><small>' + escapeHtml(valeurs.length > 12 && valeurs.length !== 24 ? ((valeurs.length - 1 - i) % 5 === 0 ? libelles[i] : "") : libelles[i]) + '</small></div>';
    }).join("") + '</div>';
  }
  function statsView() {
    var j = state.statsJours || 30;
    var choix = '<div class="c46-st-periodes" role="group" aria-label="Période">' + PERIODES_STATS.map(function (x) {
      return '<button type="button" data-c46="stats-periode" data-j="' + x[0] + '" aria-pressed="' + (x[0] === j) + '">' + x[1] + '</button>'; }).join("") + '</div>';
    var tete = '<div class="c46-card"><h2>Statistiques</h2><p class="c46-muted">Vos ventes sur la période, comparées à la période précédente. Les commandes annulées ne comptent pas.</p>' + choix + '</div>';
    if (state.statsErreur) return tete + '<div class="c46-card"><p class="c46-muted">' + escapeHtml(state.statsErreur) + '</p></div>' + sauvegardeView();
    if (!state.statsItems || state.statsPour !== j) return tete + '<div class="c46-card"><p class="c46-muted">Calcul en cours…</p></div>';
    var S = calculStats(state.statsItems, j), n = S.now, a = S.avant;
    var tuiles = '<div class="c46-grid c46-st-tuiles">' +
      '<div class="c46-card"><small>Ventes</small><b>' + euros(n.ca) + '</b>' + evolution(n.ca, a.ca) + '</div>' +
      '<div class="c46-card"><small>Commandes</small><b>' + n.nb + '</b>' + evolution(n.nb, a.nb) + '</div>' +
      '<div class="c46-card"><small>Panier moyen</small><b>' + euros(n.panier) + '</b>' + evolution(n.panier, a.panier) + '</div>' +
      '<div class="c46-card"><small>Clients</small><b>' + n.clients + '</b><small class="c46-st-sous">' + (n.clients ? n.fideles + ' revenu' + (n.fideles > 1 ? 's' : '') + ' plusieurs fois' : '—') + '</small></div></div>';
    if (!n.nb) return tete + tuiles + '<div class="c46-card"><p class="c46-muted">Aucune commande sur cette période. Les graphiques apparaîtront avec vos premières ventes.</p></div>' + sauvegardeView();
    /* Ventes dans le temps : par jour (7 / 30 jours) ou par mois (12 mois). */
    var vals = [], libs = [], i, d0 = new Date();
    if (j <= 31) {
      for (i = j - 1; i >= 0; i--) { var d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - i); vals.push(0); libs.push(j <= 7 ? d.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "") : String(d.getDate())); d._k = d.toDateString(); (vals._k = vals._k || []).push(d._k); }
      n.liste.forEach(function (o) { var k = new Date(o.cree_le).toDateString(), x = vals._k.indexOf(k); if (x >= 0) vals[x] += Number(o.total) || 0; });
    } else {
      for (i = 11; i >= 0; i--) { var m = new Date(d0.getFullYear(), d0.getMonth() - i, 1); vals.push(0); libs.push(m.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")); (vals._k = vals._k || []).push(m.getFullYear() + "-" + m.getMonth()); }
      n.liste.forEach(function (o) { var t = new Date(o.cree_le), x = vals._k.indexOf(t.getFullYear() + "-" + t.getMonth()); if (x >= 0) vals[x] += Number(o.total) || 0; });
    }
    var courbe = '<div class="c46-card"><h3>Ventes ' + (j <= 31 ? "par jour" : "par mois") + '</h3>' + barres(vals.slice(), libs, euros, vals.length - 1) + '</div>';
    /* Produits les plus vendus (en chiffre d'affaires). */
    var prod = Object.create(null);
    n.liste.forEach(function (o) { (o.lignes || []).forEach(function (l) { var k = l.nom || "—"; prod[k] = prod[k] || { q: 0, v: 0 }; prod[k].q += Number(l.qte) || 1; prod[k].v += (Number(l.qte) || 1) * (Number(l.prix) || 0); }); });
    var top = Object.keys(prod).sort(function (x, y) { return prod[y].v - prod[x].v || prod[y].q - prod[x].q; }).slice(0, 5), maxV = top.length ? prod[top[0]].v || 1 : 1;
    var produits = '<div class="c46-card"><h3>Produits les plus vendus</h3>' + (top.length ? '<ol class="c46-st-top">' + top.map(function (k) {
      return '<li><span>' + escapeHtml(k) + '</span><b>' + euros(prod[k].v) + '</b><small>' + prod[k].q + ' vendu' + (prod[k].q > 1 ? 's' : '') + '</small><i style="width:' + Math.max(4, Math.round(prod[k].v / maxV * 100)) + '%"></i></li>'; }).join("") + '</ol>' : '<p class="c46-muted">—</p>') + '</div>';
    /* Moments forts : heures et jours de la semaine (nombre de commandes). */
    var h = [], hl = [], jsem = [0, 0, 0, 0, 0, 0, 0], jl = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
    for (i = 0; i < 24; i++) { h.push(0); hl.push(i + "h"); }
    n.liste.forEach(function (o) { var t = new Date(o.cree_le); if (isNaN(t)) return; h[t.getHours()]++; jsem[(t.getDay() + 6) % 7]++; });
    var hMax = h.indexOf(Math.max.apply(null, h)), jMax = jsem.indexOf(Math.max.apply(null, jsem));
    var unite = function (v) { return v + " commande" + (v > 1 ? "s" : ""); };
    var moments = '<div class="c46-card"><h3>Vos moments forts</h3><p class="c46-muted">Le plus de commandes : <b>' + ["le lundi", "le mardi", "le mercredi", "le jeudi", "le vendredi", "le samedi", "le dimanche"][jMax] + '</b>, vers <b>' + hMax + ' h</b>.</p>' +
      '<h4>Par heure</h4>' + barres(h, hl.map(function (x, k) { return k % 3 === 0 ? x : ""; }), unite, hMax) + '<h4>Par jour de la semaine</h4>' + barres(jsem, jl, unite, jMax) + '</div>';
    /* Répartition par mode de service. */
    var NOMS = { livraison: "🛵 Livraison", meetup: "🤝 Retrait", envoi: "📦 Envoi" }, modes = Object.create(null);
    n.liste.forEach(function (o) { var k = o.mode || "autre"; modes[k] = (modes[k] || 0) + 1; });
    var rep = '<div class="c46-card"><h3>Comment vos clients commandent</h3><div class="c46-st-modes">' + Object.keys(modes).sort(function (x, y) { return modes[y] - modes[x]; }).map(function (k) {
      var p = Math.round(modes[k] / n.nb * 100); return '<div><span>' + escapeHtml(NOMS[k] || "Autre") + '</span><b>' + p + ' %</b><i style="width:' + p + '%"></i></div>'; }).join("") + '</div>' +
      (n.annulees ? '<p class="c46-muted">' + n.annulees + ' commande' + (n.annulees > 1 ? 's annulées' : ' annulée') + ' sur la période (non comptée' + (n.annulees > 1 ? 's' : '') + ').</p>' : '') + '</div>';
    var note = state.statsComplet === false ? '<p class="c46-muted">Seules les 20 000 commandes les plus récentes sont prises en compte.</p>' : '';
    return tete + tuiles + courbe + produits + moments + rep + note + sauvegardeView();
  }
  /* Sauvegarde : fichiers ouverts par Excel, Numbers ou Google Sheets (séparateur « ; », virgule décimale), et une copie complète. */
  function sauvegardeView() {
    if (modeAssistance()) return '<div class="c46-card"><h3>💾 Sauvegarder mes données</h3><p class="c46-muted">Le téléchargement des données est réservé au commerçant.</p></div>';
    var b = function (k, ico, t, d) { return '<button type="button" class="c46-st-dl" data-c46="sauvegarde" data-quoi="' + k + '"><span aria-hidden="true">' + ico + '</span><span><b>' + t + '</b><small>' + d + '</small></span></button>'; };
    return '<div class="c46-card c46-st-sauve"><h3>💾 Sauvegarder mes données</h3><p class="c46-muted">Téléchargez vos données à tout moment. Les tableaux s’ouvrent avec Excel, Numbers ou Google Sheets.</p>' +
      '<div class="c46-st-dls">' + b("commandes", "📦", "Mes commandes", "Une ligne par commande") + b("clients", "👥", "Mes clients", "Coordonnées et total dépensé") +
      b("produits", "🛍️", "Mes produits", "Prix, rayon, stock") + b("complete", "🗄️", "Sauvegarde complète", "Tout, dans un seul fichier") + '</div></div>';
  }
  function csv(lignes) {
    return "\ufeff" + lignes.map(function (l) { return l.map(function (v) {
      var t = v === null || v === undefined ? "" : typeof v === "number" ? String(Math.round(v * 100) / 100).replace(".", ",") : String(v);
      if (/^[=+\-@]/.test(t) && typeof v !== "number") t = "'" + t; /* jamais de formule exécutée à l'ouverture */
      return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    }).join(";"); }).join("\r\n");
  }
  function telecharger(nom, contenu, type) {
    var blob = new Blob([contenu], { type: type }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = nom; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function lancerSauvegarde(quoi, bouton) {
    if (bouton) { bouton.disabled = true; bouton.setAttribute("aria-busy", "true"); }
    var fin = function () { if (bouton) { bouton.disabled = false; bouton.removeAttribute("aria-busy"); } };
    return call("orders", "export").then(function (r) {
      var jour = new Date().toISOString().slice(0, 10), base = (tenant.slug || "boutique") + "-" + jour, cmds = r.commandes || [];
      var dateFr = function (s) { var d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("fr-FR") + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
      var c = function (o) { return o.client && typeof o.client === "object" ? o.client : {}; };
      if (quoi === "commandes") {
        telecharger("commandes-" + base + ".csv", csv([["Référence", "Date", "Statut", "Client", "Téléphone", "Mode", "Adresse", "Code postal", "Ville", "Articles", "Sous-total (€)", "Frais (€)", "Total (€)", "Paiement"]].concat(cmds.map(function (o) {
          var k = c(o), t = o.totaux || {};
          return [o.ref, dateFr(o.cree_le), libelleStatut(o.statut, o), k.nom || "", k.tel || "", (ICONE_MODE[k.mode] || k.mode || "").replace(/^\S+\s/, ""), k.adresse || "", k.code_postal || "", k.ville || "",
            (o.lignes || []).map(function (l) { return (Number(l.qte) || 1) + " × " + (l.nom || "") + (l.option_nom ? " (" + l.option_nom + ")" : ""); }).join(" | "),
            Number(t.sous_total) || 0, Number(t.frais) || 0, totalCommande(o), k.paiement || ""];
        }))), "text/csv;charset=utf-8");
      } else if (quoi === "clients") {
        var parC = Object.create(null);
        cmds.forEach(function (o) { var k = c(o), cle = String(k.tel || "").replace(/\D/g, "") || String(k.contact_valeur || k.nom || "").toLowerCase(); if (!cle) return;
          var x = parC[cle] = parC[cle] || { nom: k.nom || "", tel: k.tel || "", contact: k.contact_valeur || "", ville: k.ville || "", nb: 0, total: 0, premier: o.cree_le, dernier: o.cree_le };
          if (o.statut !== "annulee") { x.nb++; x.total += totalCommande(o); }
          if (String(o.cree_le) < String(x.premier)) x.premier = o.cree_le; if (String(o.cree_le) > String(x.dernier)) { x.dernier = o.cree_le; x.nom = k.nom || x.nom; x.ville = k.ville || x.ville; } });
        var liste = Object.keys(parC).map(function (k) { return parC[k]; }).sort(function (x, y) { return y.total - x.total; });
        telecharger("clients-" + base + ".csv", csv([["Client", "Téléphone", "Autre contact", "Ville", "Commandes", "Total dépensé (€)", "Première commande", "Dernière commande"]].concat(liste.map(function (x) {
          return [x.nom, x.tel, x.contact, x.ville, x.nb, x.total, dateFr(x.premier), dateFr(x.dernier)]; }))), "text/csv;charset=utf-8");
      } else if (quoi === "produits") {
        var cats = Object.create(null); (r.categories || []).forEach(function (k) { cats[k.id] = k.nom; });
        telecharger("produits-" + base + ".csv", csv([["Produit", "Rayon", "Prix (€)", "Variantes", "En vente", "Stock"]].concat((r.produits || []).map(function (p) {
          var ct = p.contenu || {}, st = p.stock && typeof p.stock === "object" ? p.stock : {};
          return [p.nom, cats[p.rayon] || p.rayon || "", Number(p.prix) || 0, (ct.options || []).map(function (x) { return x.nom + (x.prix !== undefined ? " " + String(x.prix).replace(".", ",") + " €" : ""); }).join(" | "),
            p.actif === false ? "non" : "oui", st.etat === "rupture" || p.stock === "rupture" ? "épuisé" : "disponible"];
        }))), "text/csv;charset=utf-8");
      } else {
        telecharger("sauvegarde-" + base + ".json", JSON.stringify(r, null, 2), "application/json");
      }
      message(r.complet === false ? "Fichier prêt (les 20 000 commandes les plus récentes)." : "Fichier téléchargé.", "success");
      fin();
    }).catch(function (e) { fin(); message((e && e.message) || "Téléchargement impossible pour le moment.", "error"); });
  }
  function businessView() {
    var resources = ["reviews", "referrals"];
    var labels = { reviews: "Avis clients", referrals: "Parrainage" };
    var avis = state.businessResource === "reviews";
    var rows = state.businessItems.map(function (item) {
      var d = item.donnees || {};
      if (avis) {
        var note = Math.min(5, Math.max(0, Number(d.note) || 0));
        var publie = d.statut === "publie";
        return '<tr><td><strong>' + escapeHtml(d.auteur || "Client") + '</strong><br><small>' + "★".repeat(note) + "☆".repeat(5 - note) + '</small></td>' +
          '<td>' + escapeHtml(d.texte || "") + '</td><td>' + (publie ? "Publié" : "En attente") + '</td>' +
          '<td><button data-c46="toggle-review" data-id="' + escapeHtml(item.id) + '">' + (publie ? "Masquer" : "Publier") + '</button> ' +
          '<button data-c46="delete-business" data-id="' + escapeHtml(item.id) + '">Supprimer</button></td></tr>';
      }
      return '<tr><td><strong>' + escapeHtml(item.id) + '</strong></td><td>' + donneesLisibles(d) + '</td></tr>';
    }).join("");
    var entete = avis ? '<th>Client</th><th>Avis</th><th>État</th><th>Action</th>' : '<th>Référence</th><th>Détail</th>';
    return '<div class="c46-card"><h2>' + labels[state.businessResource] + '</h2>' +
      '<p class="c46-muted">' + (avis
        ? 'Un avis client arrive « en attente » : touchez Publier pour qu’il apparaisse sur votre boutique, ou Supprimer pour l’écarter.'
        : 'Suivi du parrainage, alimenté automatiquement par les commandes de vos clients.') + '</p>' +
      '<div class="c46-actions">' + resources.map(function (r) {
        return '<button data-business-resource="' + r + '"' + (r === state.businessResource ? ' class="c46-primary"' : '') + '>' + labels[r] + '</button>';
      }).join("") + '</div></div>' +
      (rows
        ? '<div class="c46-card c46-table" style="margin-top:14px"><table><thead><tr>' + entete + '</tr></thead><tbody>' + rows + '</tbody></table></div>'
        /* V179 : état vide lisible au lieu d'un tableau vide. */
        : '<div class="c46-card c46-vide" style="margin-top:14px"><span aria-hidden="true">' + (avis ? "⭐" : "🎁") + '</span><b>' +
            (avis ? "Aucun avis pour le moment" : "Aucun parrainage pour le moment") + '</b><p class="c46-muted">' +
            (avis ? "Les avis arrivent ici quand un client note une commande livrée." : "Les parrainages apparaissent dès qu’un client utilise un code.") + '</p></div>');
  }
  /* ---------- Aperçus en direct : le commerçant voit sa boutique pendant qu'il écrit ---------- */
  var CHAMP_VERS_APERCU = { "c46-r-nom": "nom", "c46-r-slogan": "slogan", "c46-r-baseline": "baseline", "c46-r-accroche": "accroche",
    "c46-r-hero-titre": "t1", "c46-r-hero-accent": "t2", "c46-r-pa0-b": "pa0", "c46-r-pa0-s": "pa0", "c46-r-pa1-b": "pa1", "c46-r-pa1-s": "pa1", "c46-r-pa2-b": "pa2", "c46-r-pa2-s": "pa2" };
  function valChamp(id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : String(e.value || "").trim()) : ""; }
  function paletteVitrine() {
    var T = window.Corner69Theme, st = state.settings || {}, champ = document.getElementById("c46-theme");
    var cle = (champ && champ.value) || st.theme || "nuit-cafe";
    return (T && T.palettes && (T.palettes[cle] || T.palettes["nuit-cafe"])) || { fond: "#0b0908", carte: "#171310", carte2: "#201a15", texte: "#fdf8f3", doux: "#b6a898", accent: "#e8a33d", aTexte: "#1a1206" };
  }
  function varsPalette(p) {
    return "--p-fond:" + p.fond + ";--p-carte:" + p.carte + ";--p-carte2:" + (p.carte2 || p.carte) + ";--p-texte:" + p.texte + ";--p-doux:" + p.doux + ";--p-accent:" + p.accent + ";--p-atexte:" + (p.aTexte || "#111");
  }
  function vide(v, defaut) { return v ? escapeHtml(v) : '<em class="c46-auto">' + escapeHtml(defaut) + '</em>'; }
  function euroTxt(v) { var n = Number(String(v || "").replace(",", ".")); return Number.isFinite(n) && String(v).trim() !== "" ? n.toFixed(2).replace(".", ",") + " €" : ""; }
  function majApercusLive() {
    var zones = root.querySelectorAll("[data-live]");
    if (!zones.length) return;
    var st = state.settings || {}, T = window.Corner69Theme, p = paletteVitrine(), style = varsPalette(p);
    var sect = T && T.secteurs ? T.secteurs[(st.infos || {}).secteur || tenant.secteur || ""] : null;
    Array.prototype.forEach.call(zones, function (z) {
      var k = z.getAttribute("data-live"), h = "";
      if (k === "identite") {
        var pills = [0, 1, 2].map(function (i) {
          var b = valChamp("c46-r-pa" + i + "-b"), t = valChamp("c46-r-pa" + i + "-s");
          return '<span class="c46-ph-pill" data-k="pa' + i + '"><b>' + vide(b, "auto") + '</b><small>' + vide(t, "Automatique") + '</small></span>';
        }).join("");
        /* V303 : l'aperçu se replie en une fine barre (il prenait la moitié de l'écran du téléphone pendant tout le défilement
           des réglages) ; il s'ouvre tout seul sur les champs qu'il montre, ou d'un geste. */
        var ouvert = z.getAttribute("data-replie") !== "1";
        h = '<button type="button" class="c46-live-bascule" data-c46="live-bascule" aria-expanded="' + ouvert + '"><span>👁 Aperçu de votre page d’accueil</span><b>' + (ouvert ? "Réduire ▴" : "Afficher ▾") + '</b></button>' +
          '<div class="c46-phone" style="' + style + '"><div class="c46-ph-notch"></div>' +
          '<div class="c46-ph-top"><span class="c46-ph-logo">' + escapeHtml((valChamp("c46-r-nom") || tenant.nom || "B").charAt(0).toUpperCase()) + '</span><div><b data-k="nom">' + vide(valChamp("c46-r-nom"), tenant.nom || "Nom de la boutique") + '</b><small data-k="slogan">' + vide(valChamp("c46-r-slogan"), "Votre slogan") + '</small></div></div>' +
          '<div class="c46-ph-hero"><div class="c46-ph-t1" data-k="t1">' + vide(valChamp("c46-r-hero-titre"), (sect && sect.hero) || "Votre titre") + '</div>' +
          '<div class="c46-ph-t2" data-k="t2">' + vide(valChamp("c46-r-hero-accent"), (sect && sect.accent) || "en couleur") + '</div>' +
          '<p data-k="accroche">' + vide(valChamp("c46-r-accroche"), "Votre accroche d’accueil apparaît ici.") + '</p>' +
          '<div class="c46-ph-pills">' + pills + '</div><span class="c46-ph-cta">Voir le catalogue</span></div>' +
          '<div class="c46-ph-foot" data-k="baseline">🕘 ' + vide(valChamp("c46-r-baseline"), "Vos horaires") + '</div></div>' +
          '<p class="c46-live-legend">Aperçu en direct · touchez un champ pour voir où il s’affiche</p>';
      } else if (k === "botvitrine") {
        h = apercuBotVitrine();
      } else if (k === "bot") {
        /* V188 : aperçu du message reçu par le client (étape « prête »), variables remplies avec un exemple. */
        var nomB = valChamp("c46-r-nom") || tenant.nom || "Votre boutique";
        var brut = valChamp("c46-bot-m-preparee") || "📦 Votre commande est prête, elle part bientôt en livraison.";
        var rempli = escapeHtml(brut).replace(/\{client\}/g, "Léa").replace(/\{ref\}/g, "AB12CD").replace(/\{boutique\}/g, escapeHtml(nomB)).replace(/\{total\}/g, "24,50 €");
        var sig = valChamp("c46-bot-signature");
        var muet = document.getElementById("c46-bot-on-preparee") && !document.getElementById("c46-bot-on-preparee").checked;
        h = '<div class="c46-tgbulle">' + (muet ? '<em>🔕 Étape « prête » en silence : le client ne reçoit rien.</em>'
          : rempli + '<br>Commande <code>AB12CD</code>' + (sig ? '<br><br>' + escapeHtml(sig) : '') + '<span class="c46-tgbtn">📦 Suivre ma commande</span>') + '</div>' +
          '<p class="c46-live-legend">Aperçu Telegram · exemple pour l’étape « Commande prête »</p>';
      } else if (k === "livraison") {
        var frais = euroTxt(valChamp("c46-r-frais")), seuil = euroTxt(valChamp("c46-r-seuil")), mini = euroTxt(valChamp("c46-r-minimum"));
        var creneaux = valChamp("c46-r-creneaux").split(",").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 6);
        var nSeuil = Number(String(valChamp("c46-r-seuil")).replace(",", ".")) || 0;
        h = '<div class="c46-sheet" style="' + style + '"><div class="c46-sheet-h">🛒 Votre panier</div>' +
          '<div class="c46-sheet-row"><span>Zone</span><b>' + vide(valChamp("c46-r-zone"), "Non précisée") + '</b></div>' +
          '<div class="c46-sheet-row"><span>Livraison</span><b>' + (frais ? (frais === "0,00 €" ? "Offerte" : frais) : '<em class="c46-auto">à définir</em>') + '</b></div>' +
          (nSeuil > 0 ? '<div class="c46-sheet-bar"><i style="width:62%"></i></div><small class="c46-sheet-note">Plus que quelques euros pour la livraison offerte (dès ' + seuil + ')</small>' : '') +
          (mini && mini !== "0,00 €" ? '<div class="c46-sheet-row"><span>Minimum de commande</span><b>' + mini + '</b></div>' : '') +
          (creneaux.length ? '<div class="c46-sheet-chips">' + creneaux.map(function (c, i) { return '<span' + (i === 0 ? ' class="on"' : '') + '>' + escapeHtml(c) + '</span>'; }).join("") + '</div>' : '<small class="c46-sheet-note">Ajoutez des créneaux : le client en choisira un.</small>') +
          '</div><p class="c46-live-legend">Ce que voit votre client dans son panier</p>';
      } else if (k === "modes") {
        var modes = [["c46-r-m-meetup", "🤝", "Retrait", valChamp("c46-r-lieu") || "Lieu à préciser"], ["c46-r-m-livraison", "🛵", "Livraison", "À domicile"], ["c46-r-m-envoi", "📦", "Envoi", "Colis"]];
        h = '<div class="c46-sheet" style="' + style + '"><div class="c46-sheet-h">Comment souhaitez-vous recevoir votre commande ?</div><div class="c46-modes">' +
          modes.map(function (m, i) { var on = valChamp(m[0]); return '<span class="c46-mode' + (on ? "" : " off") + (on && i === 0 ? " sel" : "") + '"><i>' + m[1] + '</i><b>' + m[2] + '</b><small>' + escapeHtml(on ? m[3] : "Non proposé") + '</small></span>'; }).join("") +
          '</div></div><p class="c46-live-legend">Les modes décochés disparaissent pour le client</p>';
      } else if (k === "produit") {
        var nomPr = valChamp("c46-pname"), prixPr = euroTxt(valChamp("c46-price")), descPr = valChamp("c46-description");
        var selC = document.getElementById("c46-category"), catTxt = selC && selC.selectedIndex >= 0 ? selC.options[selC.selectedIndex].text : "";
        var imgEl = root.querySelector("#c46-product-media-list img");
        var vars = Array.prototype.map.call(root.querySelectorAll("#c46-options-list .c46-option-row"), function (r) {
          return { n: r.querySelector(".c46-opt-nom").value.trim(), p: Number(String(r.querySelector(".c46-opt-prix").value).replace(",", ".")) };
        }).filter(function (v) { return v.n; });
        var prixMin = vars.length ? Math.min.apply(null, vars.map(function (v) { return Number.isFinite(v.p) ? v.p : Infinity; })) : NaN;
        h = '<div class="c46-sheet c46-pcard" style="' + style + '"><div class="c46-pcard-img">' + (imgEl ? '<img src="' + escapeHtml(imgEl.getAttribute("src")) + '" alt="">' : '<span>📷</span>') + '</div>' +
          '<div class="c46-pcard-body"><small>' + escapeHtml(catTxt || "Sans catégorie") + '</small><b>' + vide(nomPr, "Nom du produit") + '</b>' +
          (descPr ? '<p>' + escapeHtml(descPr.slice(0, 110)) + (descPr.length > 110 ? "…" : "") + '</p>' : '') +
          '<div class="c46-pcard-foot"><span class="c46-pcard-prix">' + (Number.isFinite(prixMin) && prixMin !== Infinity ? prixMin.toFixed(2).replace(".", ",") + " €" : (prixPr || '<em class="c46-auto">Prix</em>')) + '</span><span class="c46-ph-cta">Ajouter</span></div></div></div>' +
          '<p class="c46-live-legend">Votre fiche telle que le client la verra</p>';
      } else if (k === "contact") {
        var ICO = { whatsapp: "💬", telegram: "✈️", phone: "📞", mail: "✉️", site: "🌐", instagram: "📸", facebook: "👍", tiktok: "🎵", snapchat: "👻" };
        var remplis = CANAUX_PUBLICS.filter(function (c) { return valChamp("c46-r-c-" + c[0]) && valChamp("c46-r-c-actif-" + c[0]); });
        h = '<div class="c46-sheet" style="' + style + '"><div class="c46-sheet-h">Nous contacter</div>' +
          (remplis.length ? '<div class="c46-contacts">' + remplis.map(function (c) {
            var logo = window.Corner69Contacts && window.Corner69Contacts.logo
              ? window.Corner69Contacts.logo(c[0], 22) : (ICO[c[0]] || "•");
            return '<span class="c46-contact" data-k="c-' + c[0] + '"><i>' + logo + '</i><b>' + escapeHtml(c[1].replace(/ \(.*\)$/, "")) + '</b><small>' + escapeHtml(valChamp("c46-r-c-" + c[0])) + '</small></span>';
          }).join("") + '</div>' : '<small class="c46-sheet-note">Aucune coordonnée pour l’instant : remplissez un champ ci-dessous, le bouton apparaît ici.</small>') +
          '</div><p class="c46-live-legend">La page Infos de votre boutique</p>';
      } else if (k === "canaux") {
        var choix = CANAUX_CLIENT.filter(function (c) { return valChamp("c46-r-cc-" + c[0]); });
        var COULEUR_CANAL = { telegram: "#229ED9", whatsapp: "#25D366", sms: "#4A90E2", phone: "var(--p-texte)" };
        h = '<div class="c46-sheet" style="' + style + '"><div class="c46-sheet-h">Comment voulez-vous être prévenu ?</div>' +
          (choix.length ? '<div class="c46-sheet-chips">' + choix.map(function (c, i) {
            var logo = window.Corner69Contacts && window.Corner69Contacts.logo ? window.Corner69Contacts.logo(c[0], 16) : "";
            return '<span' + (i === 0 ? ' class="on"' : '') + '><i style="color:' + (COULEUR_CANAL[c[0]] || "currentColor") + '">' + logo + '</i>' + escapeHtml(c[1]) + '</span>';
          }).join("") + '</div>'
            : '<small class="c46-sheet-note">Aucun canal coché : le client ne pourra pas choisir comment être prévenu.</small>') +
          '</div><p class="c46-live-legend">Le choix proposé au client pendant sa commande</p>';
      } else if (k === "prechargeur" || k === "prechargeur-styles") {
        var PL = window.STVPrechargeur;
        if (!PL) return;
        PL.injecterCss();
        var cf = cfgPrechargeurForm(), nomPl = nomPrechargeur();
        var base = { image: cf.image && cf.image.url, couleur: cf.couleur, forme: cf.forme, actif: true };
        if (k === "prechargeur-styles") {
          h = PL.STYLES.map(function (st2) {
            return '<button type="button" class="c46-pick c46-pl-tuile" data-pl-pick="' + st2[0] + '" aria-pressed="' + (st2[0] === cf.style) + '">' +
              '<span class="c46-pl-mini" style="background:' + (cf.fond || p.fond) + ';--c-accent:' + p.accent + ';--c-texte:' + p.texte + '">' + PL.html(Object.assign({}, base, { style: st2[0], taille_logo: 40, taille: 55, nom: false }), nomPl) + '</span>' +
              '<b>' + escapeHtml(st2[1]) + '</b></button>';
          }).join("");
        } else {
          h = '<div class="c46-pl-phone' + (cf.actif ? '' : ' off') + '" style="' + style + ';--c-accent:' + p.accent + ';--c-texte:' + p.texte + ';background:' + (cf.fond || p.fond) + '">' +
            '<div class="c46-pl-zoom">' + PL.html(Object.assign({}, cf, base), nomPl) + '</div></div>' +
            '<p class="c46-live-legend">' + (cf.actif ? "Ce que voient vos clients pendant l’ouverture de la boutique" : "Préchargeur désactivé : vos clients voient une simple barre de chargement") + '</p>';
        }
        z.innerHTML = h;
        Array.prototype.forEach.call(root.querySelectorAll("[data-val-for]"), function (b2) {
          var inp = document.getElementById(b2.getAttribute("data-val-for")); if (inp) b2.textContent = inp.value + " " + (inp.getAttribute("data-unite") || "");
        });
        return;
      } else if (k === "parrainage") {
        var on = valChamp("c46-r-p-actif"), fixe = valChamp("c46-r-p-type") === "fixe";
        var fmt = function (id) { var n = Number(String(valChamp(id)).replace(",", ".")); return Number.isFinite(n) && n > 0 ? (fixe ? n.toFixed(2).replace(".", ",") + " €" : String(n).replace(".", ",") + " %") : ""; };
        var fil = fmt("c46-r-p-filleul"), par = fmt("c46-r-p-parrain"), min = euroTxt(valChamp("c46-r-p-minimum")), max = euroTxt(valChamp("c46-r-p-max"));
        h = '<div class="c46-sheet c46-gift' + (on ? "" : " off") + '" style="' + style + '"><div class="c46-gift-ico">🎁</div><div class="c46-sheet-h">Parrainez vos proches</div>' +
          '<p>Votre filleul reçoit <b>' + (fil || '<em class="c46-auto">sa remise</em>') + '</b> sur sa première commande' + (min && min !== "0,00 €" ? ' (dès ' + min + ' d’achat)' : '') + '.</p>' +
          '<p>Vous gagnez <b>' + (par || '<em class="c46-auto">votre gain</em>') + '</b> dès que sa commande est livrée' + (max && max !== "0,00 €" ? ' (remise plafonnée à ' + max + ')' : '') + '.</p>' +
          (texteDureeAvoir(valChamp("c46-r-p-jours")) ? '<p>Votre avoir reste valable <b>' + escapeHtml(texteDureeAvoir(valChamp("c46-r-p-jours"))) + '</b>.</p>' : '') +
          '<span class="c46-ph-cta">Partager mon code</span></div>' +
          '<p class="c46-live-legend">' + (on ? "Ce que voit votre client" : "Parrainage désactivé : vos clients ne le verront pas") + '</p>';
      } else if (k === "accueil") {
        var actif = valChamp("c46-r-a-actif");
        h = '<div class="c46-phone c46-phone-short' + (actif ? "" : " off") + '" style="' + style + '"><div class="c46-ph-notch"></div><div class="c46-ph-dim"></div>' +
          '<div class="c46-ph-popup"><div class="c46-ph-app">' + escapeHtml((valChamp("c46-r-nom") || tenant.nom || "B").charAt(0).toUpperCase()) + '</div><b>' + vide(valChamp("c46-r-a-titre"), "Installez notre boutique") + '</b>' +
          '<small>' + vide(valChamp("c46-r-a-commentaire"), "Un raccourci sur votre écran d’accueil, en un geste.") + '</small><span class="c46-ph-cta">' + vide(valChamp("c46-r-a-bouton"), "Ajouter") + '</span></div></div>' +
          '<p class="c46-live-legend">' + (actif ? "La fenêtre telle que vos clients la verront" : "Fenêtre désactivée : vos clients ne la verront pas") + '</p>';
      }
      z.innerHTML = h;
    });
    surbrillance(document.activeElement);
  }
  function surbrillance(el) {
    Array.prototype.forEach.call(root.querySelectorAll(".c46-hl"), function (x) { x.classList.remove("c46-hl"); });
    var k = el && el.id && CHAMP_VERS_APERCU[el.id];
    if (!k) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-live] [data-k="' + k + '"]'), function (x) { x.classList.add("c46-hl"); });
  }
  function filtrerCommandes() {
    var q = String(state.ordersQuery || "").trim().toLowerCase();
    Array.prototype.forEach.call(root.querySelectorAll(".c46-order"), function (c) { c.style.display = !q || (c.getAttribute("data-q") || "").indexOf(q) >= 0 ? "" : "none"; });
  }
  function centrerChoix(zone) {
    Array.prototype.forEach.call((zone || document).querySelectorAll(".c46-pickrow"), function (row) {
      var sel = row.querySelector('.c46-pick[aria-pressed="true"]');
      if (sel && row.clientWidth) row.scrollLeft = sel.offsetLeft - (row.clientWidth - sel.offsetWidth) / 2;
    });
  }
  function render() {
    var content = state.tab === "home" ? homeView() : state.tab === "orders" ? ordersView() : state.tab === "settings" ? settingsView() : state.tab === "bookings" ? bookingsView() :
      state.tab === "business" ? businessView() : state.tab === "couriers" ? couriersView() : state.tab === "categories" ? categoriesView() : state.tab === "stats" ? statsView() : productsView();
    shell(content);
    filtrerCommandes();
    centrerChoix();
    majApercusLive();
    majApercuStudio();
    appliquerIcones();
    /* V179 : sur téléphone, l'onglet actif reste visible dans la barre défilante. */
    var actif = root.querySelector(".c46-tabs button.active");
    if (actif && actif.parentNode.scrollWidth > actif.parentNode.clientWidth) {
      var barre = actif.parentNode;
      barre.scrollLeft = Math.max(0, actif.offsetLeft - (barre.clientWidth - actif.offsetWidth) / 2);
    }
  }
  function loadAll() {
    shell('<div class="c46-empty">Chargement des données de la boutique…</div>');
    message("Chargement…");
    return Promise.all([
      call("products", "list"),
      call("categories", "list"),
      call("orders", "list"),
      call("settings", "get"),
      /* Chargé AVANT le premier affichage : aucun re-rendu tardif ne vient effacer une saisie. */
      call("telegram", "get").then(function (r) { return r.telegram; }).catch(function () { return false; }),
      call("bookings", "list").then(function (r) { return r.items || []; }).catch(function () { return []; }),
      /* V176 : abonnement de la boutique (absent pour les boutiques créées par l'administrateur). */
      billingCall("etat").catch(function () { return null; }),
      /* V224 : rôle (commerçant ou assistance) et autorisation d'assistance. */
      tenant.localDemo ? Promise.resolve(null) : call("assistance", "get").then(function (r) { return r.assistance; }).catch(function () { return null; })
    ]).then(function (results) {
      state.assistance = results[7] || null;
      state.billing = results[6] && results[6].ok ? results[6] : null;
      state.bookings = results[5];
      state.telegram = results[4];
      state.products = results[0].items || [];
      state.categories = results[1].items || [];
      state.orders = results[2].items || [];
      state.settings = (results[3].settings && results[3].settings.donnees) || {};
      appliquerApparence(state.settings);
      render();
      var retourAbo = new URLSearchParams(location.search).get("paiement") || new URLSearchParams(location.search).get("abonnement");
      if (retourAbo === "ok") message("Merci ! Votre paiement est enregistré. Votre offre se met à jour sous quelques instants.", "success");
      else if (retourAbo === "annule") message("Paiement annulé : rien n’a été prélevé.", "info");
      else message("Données à jour.", "success");
    }).catch(function (error) {
      shell('<div class="c46-empty">Impossible de charger vos données pour le moment. Réessayez dans un instant ou reconnectez-vous.</div>');
      message(error.message, "error");
      throw error;
    });
  }
  function refreshCurrent() {
    if (state.tab === "products") return call("products", "list").then(function (r) { state.products = r.items || []; });
    if (state.tab === "categories") return call("categories", "list").then(function (r) { state.categories = r.items || []; });
    if (state.tab === "home") return Promise.all([call("orders", "list"), call("settings", "get")]).then(function (r) { state.orders = r[0].items || []; state.settings = (r[1].settings && r[1].settings.donnees) || {}; appliquerApparence(state.settings); });
    if (state.tab === "orders") return call("orders", "list").then(function (r) { state.orders = r.items || []; });
    if (state.tab === "couriers") return loadCouriers();
    if (state.tab === "bookings") return chargerRdv();
    if (state.tab === "business") return call(state.businessResource, "list").then(function (r) { state.businessItems = r.items || []; });
    if (state.tab === "stats") return chargerStats();
    return call("settings", "get").then(function (r) { state.settings = r.settings.donnees || {}; appliquerApparence(state.settings); });
  }

  if (!root || !tenant || !tenant.slug || !cfg.centralUrl || !cfg.centralPublishableKey) {
    if (root) root.textContent = "Cette boutique n’est pas encore prête. Réessayez plus tard.";
    return;
  }

  root.addEventListener("toggle", function (event) {
    var d = event.target;
    if (d && d.classList && d.classList.contains("c46-acc")) { state.accOpen[d.getAttribute("data-acc")] = d.open; if (d.open) centrerChoix(d); }
  }, true);
  /* V277 : sur téléphone, un appui sur une famille des réglages ferme les autres et l'affiche en haut de l'écran
     (seulement au toucher : une ouverture faite par le programme ne ferme rien). */
  root.addEventListener("click", function (e) {
    var s = e.target && e.target.closest ? e.target.closest("details.c46-groupe>summary") : null;
    if (!s || !(window.matchMedia && window.matchMedia("(max-width:700px)").matches)) return;
    var d = s.parentNode;
    if (d.open) return;
    Array.prototype.forEach.call(root.querySelectorAll("details.c46-groupe[open]"), function (x) { if (x !== d) { x.open = false; state.accOpen[x.getAttribute("data-acc")] = false; } });
    var carte = d.closest(".c46-reglages");
    if (carte && carte.scrollIntoView) setTimeout(function () { try { carte.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (err) { carte.scrollIntoView(); } }, 30);
  });
  /* V277 : modifications non enregistrées → le bouton « Enregistrer » apparaît en bas de l'écran (sinon il reste à sa place). */
  function marquerReglagesModifies(el) {
    var carte = el && el.closest && el.closest(".c46-reglages");
    if (carte && !carte.classList.contains("c46-modifie")) {
      carte.classList.add("c46-modifie");
      var b = carte.querySelector('[data-c46="save-settings"]'); if (b) b.textContent = "Enregistrer les modifications";
    }
  }
  root.addEventListener("input", function (e) { if (e.target && e.target.matches && e.target.matches("input,textarea,select")) marquerReglagesModifies(e.target); });
  root.addEventListener("change", function (e) { if (e.target && e.target.matches && e.target.matches("input,textarea,select")) marquerReglagesModifies(e.target); });
  root.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-pl-val],[data-pl-pick],[data-pas],[data-c46-color],[data-c46='emoji-suivi'],[data-c46='pl-retirer'],[data-c46='pl-plein']") : null;
    if (t) marquerReglagesModifies(t);
  });
  /* V176 → V187 : boutons de l'offre (redirection vers la page de paiement sécurisée Stripe). */
  root.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-c46='abo-payer'],[data-c46='abo-gerer'],[data-c46='abo-passer'],[data-c46='abo-maint']") : null;
    if (!t || !root.contains(t) || t.disabled) return;
    if (tenant.localDemo) { message("Démonstration : aucun paiement n’est possible depuis la démo.", "info"); return; }
    var retour = location.origin + location.pathname + "?boutique=" + encodeURIComponent(tenant.slug);
    var action = { "abo-payer": "payer", "abo-gerer": "gerer", "abo-passer": "passer", "abo-maint": "maintenance" }[t.getAttribute("data-c46")];
    var extra = { offre: t.getAttribute("data-offre") || "", retour: retour };
    if (action === "maintenance") {
      var champ = document.getElementById("c46-maint");
      extra.demande = champ ? champ.value.trim() : "";
      if (extra.demande.length < 5) { message("Décrivez en quelques mots ce qu’il faut faire.", "error"); if (champ) champ.focus(); return; }
    }
    t.disabled = true; message(action === "maintenance" && offreActuelle() === "complete" ? "Envoi de votre demande…" : "Ouverture du paiement sécurisé…");
    billingCall(action, extra)
      .then(function (d) {
        if (d.incluse) {
          message("Demande envoyée : nous revenons vers vous rapidement. Elle est incluse dans votre formule.", "success");
          return billingCall("etat").then(function (b) { state.billing = b; render(); });
        }
        if (d.url && /^https:\/\/(checkout|billing)\.stripe\.com\//.test(d.url)) location.href = d.url; else throw new Error("Adresse de paiement inattendue.");
      })
      .catch(function (err) { t.disabled = false; message(err.message, "error"); });
  });
  /* V161 : interactions du préchargeur (styles, pastilles, curseurs +/−, image, plein écran). */
  function majPl() { majApercusLive(); }
  root.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-pl-pick],[data-pl-val],[data-pas],[data-c46='pl-retirer'],[data-c46='pl-plein']") : null;
    if (!t || !root.contains(t)) return;
    if (t.hasAttribute("data-pl-pick")) { document.getElementById("c46-r-pl-style").value = t.getAttribute("data-pl-pick"); majPl(); return; }
    if (t.hasAttribute("data-pl-val")) {
      var cible = document.getElementById("c46-r-pl-" + t.getAttribute("data-pl-cible")); if (!cible) return;
      cible.value = t.getAttribute("data-pl-val");
      Array.prototype.forEach.call(t.parentNode.querySelectorAll("[data-pl-val]"), function (x) { x.setAttribute("aria-pressed", String(x === t)); });
      majPl(); return;
    }
    if (t.hasAttribute("data-pas")) {
      var r = document.getElementById(t.getAttribute("data-pas")); if (!r) return;
      var v = Number(r.value) + Number(t.getAttribute("data-d")) * Number(r.step || 1);
      r.value = String(Math.min(Number(r.max), Math.max(Number(r.min), v))); majPl(); return;
    }
    if (t.getAttribute("data-c46") === "pl-retirer") {
      document.getElementById("c46-r-pl-image").value = ""; t.hidden = true; majPl();
      message("Image retirée. Enregistrez les réglages pour confirmer.", "info"); return;
    }
    if (t.getAttribute("data-c46") === "pl-plein" && window.STVPrechargeur) {
      var cf = cfgPrechargeurForm(), pal = paletteVitrine(), ov = document.createElement("div");
      ov.className = "c46-pl-plein"; ov.style.background = cf.fond || pal.fond;
      ov.style.setProperty("--c-accent", pal.accent); ov.style.setProperty("--c-texte", pal.texte);
      ov.innerHTML = window.STVPrechargeur.html(Object.assign({}, cf, { actif: true, image: cf.image && cf.image.url }), nomPrechargeur());
      ov.title = "Toucher pour fermer";
      ov.addEventListener("click", function () { ov.remove(); });
      document.body.appendChild(ov); setTimeout(function () { if (ov.parentNode) ov.remove(); }, 4000);
    }
  });
  root.addEventListener("input", function (e) {
    var t = e.target; if (!t) return;
    if (/^c46-r-c-(whatsapp|telegram|phone|mail|site|instagram|facebook|tiktok|snapchat)$/.test(t.id)) {
      var cleContact = t.id.slice("c46-r-c-".length);
      var interrupteurContact = document.getElementById("c46-r-c-actif-" + cleContact);
      if (interrupteurContact) {
        /* V276 : un lien qu'on vient de remplir est affiché par défaut (avant : case décochée, le numéro saisi
           n'apparaissait pas sur la boutique). Le commerçant peut toujours la décocher. */
        var etaitVide = interrupteurContact.disabled;
        interrupteurContact.disabled = !String(t.value || "").trim();
        if (interrupteurContact.disabled) interrupteurContact.checked = false;
        else if (etaitVide) interrupteurContact.checked = true;
      }
    }
    if (t.id === "c46-pl-couleur-perso" || t.id === "c46-pl-fond-perso") {
      var cible = document.getElementById("c46-r-pl-" + t.getAttribute("data-pl-cible")); if (cible) cible.value = t.value;
      Array.prototype.forEach.call(t.closest(".c46-pl-pastilles").querySelectorAll("[data-pl-val]"), function (x) { x.setAttribute("aria-pressed", "false"); });
      majPl();
    }
  });
  /* V211 : image d'accueil du bot, boutons du menu, copie du lien. */
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t) return;
    if (t.classList && t.classList.contains("c46-bm-type")) {
      var ligne = t.closest("[data-bm]"), zt = ligne.querySelector(".c46-bm-texte"), aide = ligne.querySelector(".c46-bm-aide");
      zt.hidden = t.value !== "texte"; if (aide) aide.textContent = (TYPES_MENU_BOT.filter(function (x) { return x[0] === t.value; })[0] || [])[2] || "";
      majApercusLive(); return;
    }
    if (t.id !== "c46-bot-file") return;
    var f = t.files && t.files[0]; if (!f) return;
    t.disabled = true; message("Envoi de l’image…");
    envoyerMedia({ scope: "catalog" }, f).then(function (r) {
      var m = r && r.media; if (!m || !m.path || m.type !== "image") throw new Error("Choisissez une photo (JPEG ou PNG).");
      document.getElementById("c46-bot-image").value = JSON.stringify({ path: m.path, url: m.url });
      var bt = root.querySelector('[data-c46="bot-img-retirer"]'); if (bt) bt.hidden = false;
      majApercusLive(); message("Image ajoutée. Enregistrez les réglages pour la publier.", "success");
    }).catch(function (err) { message(err.message, "error"); }).finally(function () { t.disabled = false; t.value = ""; });
  });
  /* V295 : « Autre » dans le nom de la variante → champ libre. */
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t || t.id !== "c46-options-label") return;
    var z = document.getElementById("c46-var-perso"); if (!z) return;
    z.hidden = t.value !== "__autre";
    if (!z.hidden) { var i = document.getElementById("c46-options-label-perso"); if (i) i.focus(); }
  });
  /* V300 : l'aperçu du lien suit le texte tapé. */
  root.addEventListener("input", function (e) {
    var t = e.target; if (!t || t.id !== "c46-r-apercu-texte") return;
    var z = root.querySelector("[data-apercu-txt]"); if (z && t.value.trim()) z.textContent = t.value.trim().slice(0, 200);
  });
  /* V299 : cadrage des photos du catalogue. */
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t || t.name !== "c46-photo-cadrage") return;
    var h = document.getElementById("c46-r-photo-cadrage"); if (h) h.value = t.value;
  });
  /* V292 : style de la bannière. */
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t || t.name !== "c46-ban-mode") return;
    var h = document.getElementById("c46-r-bandeau-mode"); if (h) { h.value = t.value; }
    var cb = document.getElementById("c46-r-bandeau"); if (cb && !cb.checked) { cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  /* V289 : son de la boutique — écouter / retirer. */
  root.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-c46="son-ecouter"],[data-c46="son-retirer"]') : null;
    if (!t) return;
    if (t.getAttribute("data-c46") === "son-ecouter") { ecouterSon(t); return; }
    if (ecouteSon) { ecouteSon.pause(); ecouteSon = null; }
    var champ = document.getElementById("c46-r-son"); champ.value = ""; champ.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("c46-son-nom").textContent = "Aucun son déposé";
    var lbR = root.querySelector('label[for="c46-son-file"]'); if (lbR) lbR.textContent = "🎵 Déposer mon son";
    Array.prototype.forEach.call(root.querySelectorAll('[data-c46="son-ecouter"],[data-c46="son-retirer"]'), function (b) { b.hidden = true; });
    var ac = document.getElementById("c46-r-son-actif"); if (ac && ac.checked) { ac.checked = false; ac.dispatchEvent(new Event("change", { bubbles: true })); }
    message("Son retiré. Enregistrez les réglages pour le retirer de votre boutique.", "success");
  });
  root.addEventListener("input", function (e) { var t = e.target; if (t && t.closest && t.closest("[data-bm]")) majApercusLive(); });
  root.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-c46="bm-ajouter"],[data-c46="bm-retirer"],[data-c46="bot-img-retirer"],[data-c46="bot-copier"]') : null;
    if (!t) return;
    var k = t.getAttribute("data-c46");
    if (k === "bm-ajouter") {
      var liste = document.getElementById("c46-bot-menu");
      if (liste.querySelectorAll("[data-bm]").length >= 6) { message("6 boutons au maximum.", "error"); return; }
      liste.insertAdjacentHTML("beforeend", ligneMenuBot({ type: "texte" }));
      var champ = liste.querySelector("[data-bm]:last-child .c46-bm-lib"); if (champ) champ.focus();
    } else if (k === "bm-retirer") t.closest("[data-bm]").remove();
    else if (k === "bot-img-retirer") { document.getElementById("c46-bot-image").value = ""; t.hidden = true; }
    else if (k === "bot-copier") {
      var l = (root.querySelector("[data-bot-lien]") || {}).textContent || "";
      var fini = function () { message("Lien copié. Collez-le dans votre story ou votre bio.", "success"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(l).then(fini, function () { message(l); });
      else message(l);
      return;
    }
    majApercusLive();
  });
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t || t.id !== "c46-son-file") return;
    var f = t.files && t.files[0]; if (!f) return;
    t.disabled = true; message("Envoi du son…");
    envoyerSon(f).then(function (r) {
      var m = r && r.media; if (!m || !m.url) throw new Error("Envoi du son impossible.");
      var champ = document.getElementById("c46-r-son");
      champ.value = JSON.stringify({ url: m.url, path: m.path || "", nom: String(f.name || "Mon son").slice(0, 80) });
      champ.dispatchEvent(new Event("change", { bubbles: true }));
      document.getElementById("c46-son-nom").textContent = f.name || "Mon son";
      var lb = root.querySelector('label[for="c46-son-file"]'); if (lb) lb.textContent = "🎵 Remplacer mon son";
      Array.prototype.forEach.call(root.querySelectorAll('[data-c46="son-ecouter"],[data-c46="son-retirer"]'), function (b) { b.hidden = false; });
      var ac = document.getElementById("c46-r-son-actif"); if (ac && !ac.checked) { ac.checked = true; ac.dispatchEvent(new Event("change", { bubbles: true })); }
      message("Son ajouté. Enregistrez les réglages pour le mettre sur votre boutique.", "success");
    }).catch(function (err) { message(err.message, "error"); }).finally(function () { t.disabled = false; t.value = ""; });
  });
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t || t.id !== "c46-pl-file") return;
    var f = t.files && t.files[0]; if (!f) return;
    t.disabled = true; message("Envoi de l’image…");
    envoyerMedia({ scope: "catalog" }, f).then(function (r) {
      var m = r && r.media; if (!m || !m.path) throw new Error("Envoi de l’image impossible.");
      document.getElementById("c46-r-pl-image").value = JSON.stringify({ path: m.path, url: m.url });
      var bt = root.querySelector('[data-c46="pl-retirer"]'); if (bt) bt.hidden = false;
      var ac = document.getElementById("c46-r-pl-actif"); if (ac && !ac.checked) ac.checked = true;
      majPl(); message("Image ajoutée. Enregistrez les réglages pour la publier.", "success");
    }).catch(function (err) { message(err.message, "error"); }).finally(function () { t.disabled = false; t.value = ""; });
  });
  root.addEventListener("click", function (event) {
    /* V307 : filtre des modèles par style clair ou sombre. */
    var chipT = event.target.closest("[data-c46-ton]");
    if (chipT) {
      state.tplTon = chipT.getAttribute("data-c46-ton");
      Array.prototype.forEach.call(chipT.parentNode.querySelectorAll("[data-c46-ton]"), function (b) { b.classList.toggle("on", b === chipT); b.setAttribute("aria-pressed", String(b === chipT)); });
      var rowF = document.getElementById("c46-tpl-row"), champF = document.getElementById("c46-r-tpl");
      if (rowF) { rowF.innerHTML = rangeeModeles(state.tplArch, champF ? champF.value : ""); rowF.scrollLeft = 0; }
      return;
    }
    var chipA = event.target.closest("[data-c46-arch]");
    if (chipA) {
      state.tplArch = chipA.getAttribute("data-c46-arch");
      Array.prototype.forEach.call(chipA.parentNode.querySelectorAll("[data-c46-arch]"), function (b) { b.classList.toggle("on", b === chipA); });
      var rowT = document.getElementById("c46-tpl-row"), champT = document.getElementById("c46-r-tpl");
      if (rowT) { rowT.innerHTML = rangeeModeles(state.tplArch, champT ? champT.value : ""); rowT.scrollLeft = 0; }
      return;
    }
    var retourT = event.target.closest("[data-c46-tpl-retour]");
    if (retourT) {
      var precT = retourT.getAttribute("data-c46-tpl-retour"), TPr = window.Corner69Templates, tPrec = precT && TPr ? TPr.get(precT) : null;
      var champR = document.getElementById("c46-r-tpl"), rowR = document.getElementById("c46-tpl-row");
      if (tPrec) state.tplArch = tPrec.architecture;
      if (champR) { champR.value = precT; champR.dispatchEvent(new Event("change", { bubbles: true })); }
      if (rowR) { rowR.innerHTML = rangeeModeles(state.tplArch, precT); }
      Array.prototype.forEach.call(document.querySelectorAll("[data-c46-arch]"), function (b) { b.classList.toggle("on", b.getAttribute("data-c46-arch") === state.tplArch); });
      message("Modèle précédent sélectionné. Enregistrez les réglages pour le remettre en ligne.", "success");
      return;
    }
    var palBtn = event.target.closest("[data-c46-pal]");
    if (palBtn) { choisirPalette(palBtn.getAttribute("data-c46-pal")); return; }
    var pick = event.target.closest(".c46-pick");
    if (pick && !pick.hasAttribute("data-pl-pick")) {
      var rowP = pick.parentNode, champ = document.querySelector('input[data-c46-apparence="' + pick.getAttribute("data-pick-key") + '"]');
      Array.prototype.forEach.call(rowP.querySelectorAll(".c46-pick"), function (b) { b.setAttribute("aria-pressed", b === pick ? "true" : "false"); });
      if (champ) { champ.value = pick.getAttribute("data-pick"); champ.dispatchEvent(new Event("change", { bubbles: true })); }
      return;
    }
    var removeCategoryIcon = event.target.closest('[data-c46="category-icon-remove"]');
    if (removeCategoryIcon) {
      var iconRawToRemove = (document.getElementById("c46-cicon") || {}).value || "";
      var iconToRemove = null;
      try { iconToRemove = iconRawToRemove ? JSON.parse(iconRawToRemove) : null; } catch (_) {}
      if (iconToRemove && iconToRemove.path) mediaCall("delete", { path: iconToRemove.path }).catch(function () {});
      var iconField = document.getElementById("c46-cicon"); if (iconField) iconField.value = "";
      var iconPreview = document.getElementById("c46-category-icon-preview"); if (iconPreview) iconPreview.innerHTML = "";
      removeCategoryIcon.hidden = true;
      message("Icône retirée. L’emoji sera utilisé.", "success");
      return;
    }
    var editCategory = event.target.closest('[data-c46="edit-category"]');
    if (editCategory) {
      var cat = state.categories.find(function (x) { return x.id === editCategory.getAttribute("data-id"); });
      if (!cat) return;
      document.getElementById("c46-cid").value = cat.id;
      document.getElementById("c46-cname").value = cat.nom || "";
      document.getElementById("c46-cemoji").value = cat.emoji || "";
      document.getElementById("c46-cposition").value = Number(cat.position || 0);
      document.getElementById("c46-cbg").value = /^#[0-9a-f]{6}$/i.test(cat.bg_color || "") ? cat.bg_color : "#28221d";
      document.getElementById("c46-cicon").value = cat.icon_path || cat.icon_url ? JSON.stringify({path:cat.icon_path || "",url:cat.icon_url || ""}) : "";
      document.getElementById("c46-category-icon-preview").innerHTML = cat.icon_url ? '<div class="c46-media-item"><img src="' + escapeHtml(cat.icon_url) + '" alt="Icône actuelle"><small>Icône actuelle</small></div>' : "";
      root.querySelector('[data-c46="category-icon-remove"]').hidden = !(cat.icon_url || cat.icon_path);
      var submitCat = document.querySelector('#c46-category button[type="submit"]'); if (submitCat) submitCat.textContent = "Enregistrer les modifications";
      actualiserApercuCategorie();
      document.getElementById("c46-category").scrollIntoView({behavior:"smooth",block:"start"});
      return;
    }
    var resetCategory = event.target.closest('[data-c46="category-reset"]');
    if (resetCategory) { document.getElementById("c46-category").reset(); document.getElementById("c46-cid").value=""; document.getElementById("c46-cicon").value=""; document.getElementById("c46-category-icon-preview").innerHTML=""; root.querySelector('[data-c46="category-icon-remove"]').hidden=true; var sb=document.querySelector('#c46-category button[type="submit"]'); if(sb)sb.textContent="Créer la catégorie"; actualiserApercuCategorie(); return; }
    var colorPick = event.target.closest("[data-c46-color]");
    if (colorPick) { var colorField = document.getElementById("c46-cbg"); if (colorField) { colorField.value = colorPick.getAttribute("data-c46-color"); actualiserApercuCategorie(); } return; }
    var emo = event.target.closest("[data-c46-emoji]");
    if (emo) { var ce = document.getElementById("c46-cemoji"); if (ce) ce.value = emo.getAttribute("data-c46-emoji"); Array.prototype.forEach.call(emo.parentNode.children, function (b) { b.classList.toggle("on", b === emo); }); actualiserApercuCategorie(); return; }
    var np = event.target.closest("[data-c46=\"new-product\"]");
    if (np) {
      if (state.editingProductId) { state.editingProductId = ""; render(); }
      var fc = document.getElementById("c46-product-card"); if (fc) fc.scrollIntoView({ behavior: "smooth", block: "start" });
      var nm = document.getElementById("c46-pname"); if (nm) setTimeout(function () { nm.focus(); }, 350);
      return;
    }
    var qs = event.target.closest("[data-c46=\"quick-status\"]");
    if (qs) {
      qs.disabled = true;
      call("orders", "set-status", { id: qs.getAttribute("data-id"), data: { statut: qs.getAttribute("data-next") } })
        .then(function () { state.aPrevenir = qs.getAttribute("data-id"); state.selectedOrderId = state.aPrevenir; return loadAll(); })
        .then(prevenirFlottant).catch(function (e) { qs.disabled = false; message(e.message, "error"); });
      return;
    }
    var of = event.target.closest("[data-c46-ofiltre]");
    if (of) { state.ordersFilter = of.getAttribute("data-c46-ofiltre"); state.selectedOrderId = ""; render(); filtrerCommandes(); return; }
    var hf = event.target.closest("[data-c46=\"home-filter\"]");
    if (hf) { state.homeFilter = hf.getAttribute("data-f"); render(); return; }
    var optBtn = event.target.closest("[data-c46=\"add-option\"],[data-c46=\"remove-option\"]");
    if (optBtn) {
      if (optBtn.getAttribute("data-c46") === "add-option") {
        var list = document.getElementById("c46-options-list");
        if (list) {
          list.insertAdjacentHTML("beforeend", optionRowHtml({}));
          var last = list.querySelector(".c46-option-row:last-child .c46-opt-nom");
          if (last) last.focus();
        }
      } else {
        var row = optBtn.closest(".c46-option-row");
        if (row) row.remove();
      }
      majApercusLive();
      return;
    }
    var plusBtn = event.target.closest('[data-c46="plus"],[data-c46="plus-fermer"]');
    if (plusBtn && root.contains(plusBtn)) {
      var feuille = root.querySelector("#c46-plus"), ouvrir = plusBtn.getAttribute("data-c46") === "plus" && feuille.hidden;
      feuille.hidden = !ouvrir; var pb = root.querySelector('[data-c46="plus"]'); if (pb) pb.setAttribute("aria-expanded", String(ouvrir));
      return;
    }
    if (event.target.closest('[data-c46="masquer-pas"]')) { poserDrapeau("masque"); return; }
    if (event.target.closest('[data-c46="copier-lien"]')) {
      var lc = urlPartage(), bt = event.target.closest('[data-c46="copier-lien"]');
      var fait = function () { poserDrapeau("partage"); message("Lien copié : collez-le dans vos messages, vos stories ou votre bio.", "success");
        var b2 = root.querySelector('[data-c46="copier-lien"]') || bt; b2.textContent = "✓ Copié"; setTimeout(function () { var b3 = root.querySelector('[data-c46="copier-lien"]'); if (b3) b3.textContent = "📋 Copier"; }, 1800); };
      if (navigator.clipboard) navigator.clipboard.writeText(lc).then(fait).catch(function () { window.prompt("Copiez votre lien :", lc); fait(); });
      else { window.prompt("Copiez votre lien :", lc); fait(); }
      return;
    }
    if (event.target.closest('[data-c46="partager-lien"]')) {
      var url = urlPartage(), fini = function (txt) { poserDrapeau("partage"); if (txt) message(txt, "success"); };
      if (navigator.share) navigator.share({ title: tenant.nom || "Ma boutique", url: url }).then(function () { fini(""); }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { fini("Lien copié : collez-le dans vos stories, votre bio ou vos messages."); }).catch(function () { window.prompt("Copiez votre lien :", url); fini(""); });
      else { window.prompt("Copiez votre lien :", url); fini(""); }
      return;
    }
    var tab = event.target.closest("[data-tab]");
    if (tab) {
      state.tab = tab.getAttribute("data-tab");
      refreshCurrent().then(render).catch(function (e) { message(e.message, "error"); });
      return;
    }
    var vVoir = event.target.closest('[data-c46="verif-voir"]');
    if (vVoir && root.contains(vVoir)) {
      var refV = vVoir.getAttribute("data-ref"); vVoir.disabled = true; vVoir.textContent = "Chargement…";
      verifCall("voir", refV).then(function (d) { state.verifMedias = state.verifMedias || {}; state.verifMedias[refV] = d.fichiers || []; render(); })
        .catch(function (e) { vVoir.disabled = false; vVoir.textContent = "👀 Voir la pièce et le selfie"; message(e.message, "error"); });
      return;
    }
    var vAct = event.target.closest('[data-c46="verif-client"]');
    if (vAct && root.contains(vAct)) {
      var okV = vAct.getAttribute("data-v") === "1";
      if (!okV && !window.confirm("Refuser ce client ? Sa commande sera annulée.")) return;
      vAct.disabled = true;
      var oV = (state.orders || []).filter(function (x) { return x.id === vAct.getAttribute("data-id"); })[0];
      call("orders", "verif-client", { id: vAct.getAttribute("data-id"), data: { verifie: okV } })
        .then(function () {
          /* V230 : décision prise → les documents sont effacés tout de suite (sinon par le minuteur, dans l'heure). */
          if (oV && oV.ref) { if (state.verifMedias) delete state.verifMedias[oV.ref]; verifCall("effacer", oV.ref).catch(function () {}); }
          return call("orders", "list"); }).then(function (r) { state.orders = r.items || []; render();
          message(okV ? "Identité vérifiée : vous pouvez confirmer la commande. Ce client ne sera plus vérifié à l’avenir." : "Client refusé : la commande est annulée.", "success"); })
        .catch(function (e) { vAct.disabled = false; message(e.message, "error"); });
      return;
    }
    var rdvAct = event.target.closest('[data-c46="rdv-jour"],[data-c46="rdv-status"]');
    if (rdvAct && root.contains(rdvAct)) {
      if (rdvAct.getAttribute("data-c46") === "rdv-jour") { state.rdvJour = rdvAct.getAttribute("data-jour"); render(); return; }
      var stRdv = rdvAct.getAttribute("data-statut");
      if (stRdv === "annulee" && !window.confirm("Annuler ce rendez-vous ? Le créneau redevient libre.")) return;
      rdvAct.disabled = true;
      call("bookings", "set-status", { id: rdvAct.getAttribute("data-id"), data: { statut: stRdv } })
        .then(function () { return chargerRdv(); }).then(function () { render(); message(stRdv === "confirmee" ? "Rendez-vous confirmé." : stRdv === "annulee" ? "Rendez-vous annulé." : "Rendez-vous mis à jour.", "success"); })
        .catch(function (e) { rdvAct.disabled = false; message(e.message, "error"); });
      return;
    }
    var resourceButton = event.target.closest("[data-business-resource]");
    if (resourceButton) {
      state.businessResource = resourceButton.getAttribute("data-business-resource");
      call(state.businessResource, "list").then(function (r) { state.businessItems = r.items || []; render(); })
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    var action = event.target.closest("[data-c46]");
    if (!action) return;
    var name = action.getAttribute("data-c46");
    if (name === "logout") { clearSession(); renderLogin(""); return; }
    if (name === "toggle-order-detail") {
      var selectedId = action.getAttribute("data-id");
      state.selectedOrderId = state.selectedOrderId === selectedId ? "" : selectedId;
      render();
      return;
    }
    if (name === "tg-save") {
      var data = { mode: txt46("c46-tg-mode") || (document.getElementById("c46-tg-mode") || {}).value, chat_id: txt46("c46-tg-chat") };
      var tk = txt46("c46-tg-token"); if (tk) data.bot_token = tk;
      if (data.mode === "own" && document.getElementById("c46-tg-captcha")) data.garde = { captcha: ck46("c46-tg-captcha"), canal: txt46("c46-tg-canal"), lien: txt46("c46-tg-lien") };
      call("telegram", "save", { data: data }).then(function (r) {
        state.telegram = r.telegram; render();
        message(r.garde_avertissement || (r.bot_branche === true ? "Bot enregistré et branché ✅ Touchez « Relier mon bot en un geste »." : r.bot_branche === false
          ? "Token enregistré, mais Telegram n’a pas accepté le branchement. Réessayez dans un instant." : "Notifications enregistrées."), r.bot_branche === false ? "error" : "success");
      })
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "tg-link-own") {
      call("telegram", "link-code", { data: { bot: "own" } }).then(function (r) { r.propre = true; state.tgCode = r; render(); attendreLiaisonTelegram(); })
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "tg-link") {
      call("telegram", "link-code").then(function (r) { state.tgCode = r; render(); attendreLiaisonTelegram(); }).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "assist-on" || name === "assist-off") {
      action.disabled = true;
      call("assistance", name === "assist-on" ? "autoriser" : "arreter", name === "assist-on" ? { data: { heures: Number(action.getAttribute("data-heures")) } } : {})
        .then(function (r) {
          state.assistance = r.assistance; render();
          message(name === "assist-on" ? "Assistance autorisée jusqu’au " + dateHeureFr(r.assistance.fin) + "." : "Accès de l’assistance arrêté.", "success");
        }).catch(function (e) { action.disabled = false; message(e.message, "error"); });
      return;
    }
    if (name === "ouvrir-reglage") {
      /* V222 : ouvre la bonne famille et la bonne rubrique des réglages, puis y fait défiler l'écran. */
      var gr = action.getAttribute("data-groupe"), so = action.getAttribute("data-sous") || "";
      state.accOpen["groupe:" + gr] = true; if (so) state.accOpen[so] = true;
      if (state.tab !== "settings") { state.tab = "settings"; render(); }
      var dg = document.querySelector('details[data-acc="groupe:' + gr + '"]'); if (dg) dg.open = true;
      var ds = so ? document.querySelector('details[data-acc="' + so.replace(/"/g, "") + '"]') : null; if (ds) ds.open = true;
      var cible = ds || dg; if (cible && cible.scrollIntoView) cible.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (name === "push-on") {
      action.disabled = true;
      window.STVPush.activerCommercant(tenant.slug, state.token).then(function () {
        message("C’est activé : ce téléphone recevra les nouvelles commandes.", "success"); majPushEtat(); majEtatAlertes();
        if (!drapeau("alertes")) poserDrapeau("alertes");
      }).catch(function (e) { action.disabled = false; message(e.message, "error"); majPushEtat(); });
      return;
    }
    if (name === "push-off") {
      window.STVPush.desactiver().then(function () {
        message("Ce téléphone ne recevra plus de notifications.", "success"); majPushEtat();
      });
      return;
    }
    if (name === "tg-test") {
      call("telegram", "test").then(function () { message("Message de test envoyé.", "success"); }).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "show-pcs") {
      var pid = action.getAttribute("data-id");
      call("orders", "pcs-codes", { id: pid }).then(function (r) { state.pcsCodes[pid] = String(r.codes || ""); render(); })
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "hide-pcs") { delete state.pcsCodes[action.getAttribute("data-id")]; render(); return; }
    if (name === "set-payment") {
      var recu = action.getAttribute("data-recu") === "1";
      if (recu && !window.confirm("Confirmer que les fonds de cette commande ont bien été reçus ? Le colis pourra ensuite être expédié.")) return;
      call("orders", "set-payment", { id: action.getAttribute("data-id"), data: { recu: recu } })
        .then(loadAll).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "hide-secret") { state.secretReveal = null; render(); return; }
    if (name === "copy-secret") {
      var champ = root.querySelector("input[readonly]");
      var aCopier = action.getAttribute("data-copie") || (champ && champ.value) || ""; /* V225 : le message complet (lien + code de secours) */
      if (champ && navigator.clipboard) navigator.clipboard.writeText(aCopier).then(function () { message("Copié.", "success"); }, function () { champ.select(); });
      else if (champ) champ.select();
      return;
    }
    if (name === "emoji-suivi") {
      var champE = document.getElementById("c46-r-a-emoji");
      if (champE) champE.value = action.getAttribute("data-emoji") || "";
      Array.prototype.forEach.call(root.querySelectorAll('[data-c46="emoji-suivi"]'), function (b) { b.setAttribute("aria-pressed", b === action ? "true" : "false"); });
      return;
    }
    if (name === "courier-secret") {
      var cid = action.getAttribute("data-id");
      var sel = root.querySelector('[data-newmode="' + cid + '"]');
      var cour = state.couriers.filter(function (c) { return c.id === cid; })[0];
      if (!cour || !window.confirm("Créer un nouvel accès pour " + cour.nom + " ? Son ancien lien et son ancien code cesseront de fonctionner.")) return;
      courierCall("courier-secret", { id: cid, mode_acces: sel ? sel.value : cour.mode_acces })
        .then(function (r) { state.secretReveal = { nom: cour.nom, mode: r.livreur.mode_acces, secret: r.secret }; return loadCouriers(); })
        .then(render).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "courier-toggle") {
      var cid2 = action.getAttribute("data-id");
      var cour2 = state.couriers.filter(function (c) { return c.id === cid2; })[0];
      if (!cour2) return;
      var activer = action.getAttribute("data-active") === "true";
      if (!activer && !window.confirm("Désactiver " + cour2.nom + " ? Il sera déconnecté et ne pourra plus accéder à ses livraisons tant que vous ne le réactivez pas.")) return;
      action.disabled = true;
      courierCall("courier-save", { id: cid2, nom: cour2.nom, vehicule: cour2.vehicule, voir_montants: cour2.voir_montants,
        voir_articles: cour2.voir_articles, actif: activer, mode_acces: cour2.mode_acces })
        .then(loadCouriers).then(function () { render(); message(cour2.nom + (activer ? " est réactivé." : " est désactivé."), "success"); })
        .catch(function (e) { action.disabled = false; message(e.message, "error"); });
      return;
    }
    if (name === "courier-delete") {
      var cid3 = action.getAttribute("data-id");
      var cour3 = state.couriers.filter(function (c) { return c.id === cid3; })[0] || { nom: "ce livreur" };
      if (!window.confirm("Supprimer " + cour3.nom + " définitivement ?")) return;
      action.disabled = true;
      courierCall("courier-delete", { id: cid3 })
        .then(loadCouriers).then(function () { render(); message(cour3.nom + " a été supprimé.", "success"); })
        .catch(function (e) {
          action.disabled = false;
          if (/historique/i.test(e.message || "")) {
            /* Un livreur qui a déjà eu des commandes reste dans l'historique : on propose de le désactiver. */
            if (cour3.actif === false) { message(cour3.nom + " a déjà eu des commandes : il reste dans l’historique, désactivé. Il n’apparaît plus dans les tournées.", "info"); return; }
            if (window.confirm(cour3.nom + " a déjà eu des commandes : il doit rester dans l’historique de vos livraisons. Le désactiver à la place ? Il ne pourra plus se connecter.")) {
              courierCall("courier-save", { id: cid3, nom: cour3.nom, vehicule: cour3.vehicule, voir_montants: cour3.voir_montants,
                voir_articles: cour3.voir_articles, actif: false, mode_acces: cour3.mode_acces })
                .then(loadCouriers).then(function () { render(); message(cour3.nom + " est désactivé.", "success"); })
                .catch(function (e2) { message(e2.message, "error"); });
            }
            return;
          }
          message(e.message, "error");
        });
      return;
    }
    if (name === "tour-up" || name === "tour-down") {
      var ref = action.getAttribute("data-ref");
      var cur = state.tour[ref];
      if (!cur) return;
      var refs = refsOf(cur.courier_id), i = refs.indexOf(ref), j = name === "tour-up" ? i - 1 : i + 1;
      if (j < 0 || j >= refs.length) return;
      var t = refs[i]; refs[i] = refs[j]; refs[j] = t;
      saveTourFor(cur.courier_id, refs).then(loadCouriers).then(function () { render(); message("Ordre enregistré.", "success"); })
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "remove-media") {
      var mediaScope = action.getAttribute("data-scope");
      var mediaPath = action.getAttribute("data-path");
      var mediaProductId = action.getAttribute("data-id") || "";
      if (!window.confirm("Retirer définitivement ce média ?")) return;
      var removal;
      if (mediaScope === "product") {
        var prod = state.products.find(function (p) { return p.id === mediaProductId; });
        var content = prod && prod.contenu && typeof prod.contenu === "object" ? Object.assign({}, prod.contenu) : {};
        var gallery = Array.isArray(content.media_gallery) ? content.media_gallery.filter(function (m) { return m.path !== mediaPath; }) : [];
        var pending = state.pendingProductMedia[mediaProductId] || [];
        state.pendingProductMedia[mediaProductId] = pending.filter(function (m) { return m.path !== mediaPath; });
        removal = prod ? saveProductMedia(mediaProductId, gallery) : Promise.resolve();
      } else {
        var settings = Object.assign({}, state.settings || {});
        settings.catalogue_medias = (Array.isArray(settings.catalogue_medias) ? settings.catalogue_medias : []).filter(function (m) { return m.path !== mediaPath; });
        removal = call("settings", "save", { data: settings }).then(function () { state.settings = settings; render(); });
      }
      removal.then(function () { return mediaCall("delete", { path: mediaPath }); })
        .then(function () { message("Média retiré.", "success"); })
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "toggle-review") {
      var rid = action.getAttribute("data-id");
      var rev = state.businessItems.find(function (x) { return x.id === rid; });
      if (!rev) return;
      var dn = Object.assign({}, rev.donnees || {}); dn.statut = dn.statut === "publie" ? "en_attente" : "publie";
      call("reviews", "save", { id: rid, data: dn }).then(function () { return refreshCurrent(); }).then(render)
        .catch(function (e) { message(e.message, "error"); });
      return;
    }
    /* V280 : période des statistiques et téléchargements de sauvegarde. */
    if (name === "stats-periode") {
      state.statsJours = Number(action.getAttribute("data-j")) || 30; render();
      chargerStats().then(render);
      return;
    }
    if (name === "sauvegarde") { lancerSauvegarde(action.getAttribute("data-quoi"), action); return; }
    if (name === "delete-business") {
      if (!window.confirm("Supprimer cet élément ?")) return;
      call(state.businessResource, "delete", { id: action.getAttribute("data-id") })
        .then(function () { return refreshCurrent(); }).then(render)
        .catch(function (e) { message(e.message, "error"); });
    } else if (name === "edit-product") {
      state.editingProductId = action.getAttribute("data-id");
      render();
      var productForm = document.getElementById("c46-product");
      if (productForm) productForm.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (name === "cancel-product-edit") {
      state.editingProductId = "";
      render();
    } else if (name === "vider-catalogue") {
      viderCatalogue(action);
    } else if (name === "delete-product") {
      if (!window.confirm("Supprimer ce produit de cette boutique ? Ses photos et vidéos seront également supprimées.")) return;
      var deleteProductId = action.getAttribute("data-id");
      var deleteProduct = state.products.find(function (p) { return p.id === deleteProductId; });
      var deleteGallery = deleteProduct && deleteProduct.contenu && Array.isArray(deleteProduct.contenu.media_gallery)
        ? deleteProduct.contenu.media_gallery.slice() : [];
      action.disabled = true;
      call("products", "delete", { id: deleteProductId })
        .then(function () {
          var failedMedia = 0;
          return Promise.all(deleteGallery.filter(function (m) { return m && m.path; }).map(function (m) {
            return mediaCall("delete", { path: m.path }).catch(function () { failedMedia++; });
          })).then(function () { return loadAll(); }).then(function () {
            message(failedMedia
              ? "Produit supprimé. " + failedMedia + " média(s) n’ont pas pu être nettoyés du stockage."
              : "Produit et médias supprimés.", failedMedia ? "error" : "success");
          });
        }).catch(function (e) { action.disabled = false; message(e.message, "error"); });
    } else if (name === "toggle-product") {
      var product = state.products.find(function (p) { return p.id === action.getAttribute("data-id"); });
      if (!product) return;
      var data = Object.assign({}, product, { actif: action.getAttribute("data-active") === "true" });
      call("products", "save", { id: product.id, data: data })
        .then(loadAll).catch(function (e) { message(e.message, "error"); });
    } else if (name === "delete-category") {
      if (!window.confirm("Supprimer cette catégorie de cette boutique ?")) return;
      call("categories", "delete", { id: action.getAttribute("data-id") })
        .then(loadAll).catch(function (e) { message(e.message, "error"); });
    } else if (name === "save-status") {
      var select = root.querySelector('[data-order-status="' + action.getAttribute("data-id") + '"]');
      if (!select) return;
      var idPrev = action.getAttribute("data-id");
      call("orders", "set-status", { id: idPrev, data: { statut: select.value } })
        .then(function () { state.aPrevenir = idPrev; state.selectedOrderId = idPrev; return loadAll(); }).then(prevenirFlottant).catch(function (e) { message(e.message, "error"); });
    } else if (name === "save-settings") {
      try {
        var parsed = JSON.parse(JSON.stringify(state.settings || {}));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Le JSON doit être un objet.");
        var gps = document.getElementById("c46-gps-optin");
        parsed.suivi_gps_client = !!(gps && gps.checked);
        ["theme", "dashboard_layout", "dashboard_palette", "catalogue_layout"].forEach(function (cle) {
          var sel = document.querySelector('[data-c46-apparence="' + cle + '"]');
          if (sel && sel.value) parsed[cle] = sel.value;
        });
        var erreurBoutique = collecterBoutique(parsed);
        if (erreurBoutique) { message(erreurBoutique, "error"); return; }

        /* V247 : le bouton général enregistre aussi les notifications Telegram,
           sans obliger le commerçant à utiliser un second bouton. */
        var modeTelegram = document.getElementById("c46-tg-mode");
        var enregistrerTelegram = Promise.resolve();
        if (modeTelegram) {
          var donneesTelegram = {
            mode: modeTelegram.value,
            chat_id: txt46("c46-tg-chat")
          };
          var tokenTelegram = txt46("c46-tg-token");
          if (tokenTelegram) donneesTelegram.bot_token = tokenTelegram;
          if (donneesTelegram.mode === "own" && document.getElementById("c46-tg-captcha")) {
            donneesTelegram.garde = {
              captcha: ck46("c46-tg-captcha"),
              canal: txt46("c46-tg-canal"),
              lien: txt46("c46-tg-lien")
            };
          }
          enregistrerTelegram = call("telegram", "save", { data: donneesTelegram }).then(function (r) {
            state.telegram = r.telegram;
            return r;
          });
        }
        var reglagesGenerauxEnregistres = false;
        call("settings", "save", { data: parsed }).then(function () {
          reglagesGenerauxEnregistres = true;
          return enregistrerTelegram;
        }).then(loadAll).then(function () {
          message("Tous vos réglages ont été enregistrés.", "success");
        }).catch(function (e) {
          message((reglagesGenerauxEnregistres
            ? "Réglages généraux enregistrés, mais l’enregistrement Telegram ou le rechargement a échoué : "
            : "Échec de l’enregistrement des réglages : ") + e.message, "error");
        });
      } catch (e) { message("Enregistrement impossible : " + e.message, "error"); }
    }
  });

  function surFormStudio(event) {
    var id = event.target && event.target.id;
    if (id === "c46-r-pal-accent") { majPalettePerso(); return; }
    if (id === "c46-r-tpl") {
      var bloc = document.getElementById("c46-pal-bloc"), PMt = window.STVPalettesModeles;
      if (bloc && PMt) {
        var enCours = document.getElementById("c46-r-pal") ? { id: txt46("c46-r-pal"), accent: txt46("c46-r-pal-accent") } : ((state.settings && state.settings.infos) || {}).palette_modele;
        bloc.innerHTML = blocPalette(event.target.value, enCours);
      }
    }
    if (id && (id === "c46-r-tpl" || id.indexOf("c46-r-d-") === 0)) majApercuStudio();
  }
  root.addEventListener("input", surFormStudio);
  root.addEventListener("change", function (e) { if (e.target && e.target.id === "c46-r-tpl") surFormStudio(e); });
  root.addEventListener("input", function (e) { var t = e.target; if (t && (/^c46-(r-|bot-|pname|price|description)/.test(t.id || "") || (t.classList && (t.classList.contains("c46-opt-nom") || t.classList.contains("c46-opt-prix"))))) majApercusLive(); });
  root.addEventListener("change", function (e) {
    if (!e.target || e.target.id !== "c46-tg-mode") return;
    var m = e.target.value;
    root.querySelectorAll("[data-tg-bloc]").forEach(function (z) {
      var k = z.getAttribute("data-tg-bloc");
      z.hidden = k === "actif" ? m === "off" : k !== m;
    });
    var test = root.querySelector('[data-c46="tg-test"]'); if (test) test.hidden = m === "off";
  });
  root.addEventListener("change", function (e) { if (e.target && (/^c46-(r-|bot-)/.test(e.target.id || "") || e.target.id === "c46-theme" || e.target.id === "c46-category")) majApercusLive(); });
  root.addEventListener("focusin", function (e) { surbrillance(e.target); });
  /* V303 : aperçu de la page d'accueil — ouvert sur les champs qu'il montre, replié ailleurs, ou au choix d'un geste. */
  var CHAMPS_APERCU = /^c46-r-(nom|slogan|baseline|accroche|hero-titre|hero-accent|pa\d-[bs])$/;
  function basculerApercu(ouvrir) {
    var z = root.querySelector('[data-live="identite"]'); if (!z) return;
    if ((z.getAttribute("data-replie") !== "1") === ouvrir) return;
    z.setAttribute("data-replie", ouvrir ? "0" : "1");
    var b = z.querySelector('[data-c46="live-bascule"]');
    if (b) { b.setAttribute("aria-expanded", String(ouvrir)); b.querySelector("b").textContent = ouvrir ? "Réduire ▴" : "Afficher ▾"; }
  }
  root.addEventListener("focusin", function (e) {
    var t = e.target; if (!t || !t.id || !/^c46-r-/.test(t.id)) return;
    basculerApercu(CHAMPS_APERCU.test(t.id));
  });
  root.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-c46="live-bascule"]'); if (!b) return;
    var z = b.closest('[data-live="identite"]'); basculerApercu(z && z.getAttribute("data-replie") === "1");
  });
  /* V183 : numéro WhatsApp / identifiant Telegram de la vérification = mêmes champs que les coordonnées (dans les deux sens). */
  root.addEventListener("input", function (e) {
    var t = e.target; if (!t || !t.id) return;
    var miroir = t.getAttribute("data-vc-miroir");
    if (miroir) { var c = document.getElementById(miroir); if (c) { c.value = t.value; c.dispatchEvent(new Event("change", { bubbles: true })); var cleMiroir = miroir.slice("c46-r-c-".length); var actifMiroir = document.getElementById("c46-r-c-actif-" + cleMiroir); if (actifMiroir) { var miroirVide = actifMiroir.disabled; actifMiroir.disabled = !String(t.value || "").trim(); if (actifMiroir.disabled) actifMiroir.checked = false; else if (miroirVide) actifMiroir.checked = true; } } return; }
    var lie = root.querySelector('[data-vc-miroir="' + t.id + '"]'); if (lie) lie.value = t.value;
  });
  /* Les champs de la vérification n'apparaissent que pour les canaux cochés. */
  function majVcLiens() {
    [["whatsapp", "c46-r-vc-whatsapp"], ["telegram", "c46-r-vc-telegram"]].forEach(function (x) {
      var bloc = root.querySelector('[data-vc-pour="' + x[0] + '"]'), ck = document.getElementById(x[1]);
      if (bloc && ck) bloc.hidden = !ck.checked;
    });
  }
  root.addEventListener("change", function (e) { if (e.target && /^c46-r-vc-(whatsapp|telegram)$/.test(e.target.id || "")) majVcLiens(); });
  new MutationObserver(function () { if (root.querySelector("[data-vc-pour]")) majVcLiens(); }).observe(root, { childList: true });
  /* V152 : numéro du livreur → WhatsApp / SMS ouverts directement sur sa conversation. */
  /* V165 : contacter le client par le canal de son choix, parmi ceux que le commerçant propose.
     Le canal choisi par le client est présélectionné ; le bouton suit la liste. */
  function contactsCommande(client, tel, id) {
    var infos = (state.settings && state.settings.infos) || {};
    var proposes = Array.isArray(infos.canaux_client) ? infos.canaux_client.slice() : ["telegram", "whatsapp", "sms", "phone"];
    var choixClient = String(client.contact_canal || "");
    if (choixClient && proposes.indexOf(choixClient) === -1) proposes.unshift(choixClient);
    if (proposes.indexOf("phone") === -1) proposes.push("phone");
    var brut = String(tel || "").replace(/[^+0-9]/g, ""), inter = numeroInternational(tel), tgId = String(client.contact_valeur || "");
    var DEF = {
      phone: ["📞 Appeler", brut ? "tel:" + brut : ""],
      sms: ["💬 SMS", inter ? "sms:+" + inter : (brut ? "sms:" + brut : "")],
      whatsapp: ["🟢 WhatsApp", inter ? "https://wa.me/" + inter : ""],
      telegram: ["✈️ Telegram", choixClient === "telegram" && /^[1-9][0-9]{4,19}$/.test(tgId) ? "tg://user?id=" + tgId : ""]
    };
    var ordre = (choixClient && DEF[choixClient] ? [choixClient] : []).concat(proposes.filter(function (c) { return c !== choixClient; }));
    var opts = ordre.filter(function (c, i) { return DEF[c] && DEF[c][1] && ordre.indexOf(c) === i; });
    if (!opts.length) return "";
    var premier = DEF[opts[0]];
    if (opts.length === 1) return '<a class="c46-obtn" href="' + escapeHtml(premier[1]) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(premier[0]) + '</a>';
    return '<div class="c46-contact"><select class="c46-contact-sel" data-contact-for="' + escapeHtml(id) + '" aria-label="Moyen de contact">' +
      opts.map(function (c) { return '<option value="' + escapeHtml(DEF[c][1]) + '" data-lib="' + escapeHtml(DEF[c][0]) + '">' + escapeHtml(DEF[c][0]) + (c === choixClient ? " · choix du client" : "") + '</option>'; }).join("") +
      '</select><a class="c46-obtn c46-contact-go" data-contact-go="' + escapeHtml(id) + '" href="' + escapeHtml(premier[1]) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(premier[0]) + '</a></div>';
  }
  /* V167 : prévenir le client sur WhatsApp (ou par SMS s'il l'a choisi) juste après un changement d'étape.
     Le message est déjà écrit : le commerçant n'a plus qu'à toucher « Envoyer ». Telegram est prévenu automatiquement.
     (L'envoi WhatsApp automatique demandera le compte WhatsApp Business validé par Meta.) */
  var MESSAGES_ETAPE = {
    livraison: { confirmee: "✅ Votre commande {ref} est confirmée.", preparee: "📦 Votre commande {ref} est prête, elle part bientôt en livraison.", expediee: "🚚 Votre commande {ref} est en route.", livree: "🎯 Votre commande {ref} est livrée. Merci de votre confiance !" },
    meetup: { confirmee: "✅ Votre commande {ref} est confirmée.", preparee: "🛍️ Votre commande {ref} est prête : vous pouvez venir la chercher.", expediee: "🤝 Nous vous attendons au point de rendez-vous pour la commande {ref}.", livree: "🎯 Commande {ref} remise. Merci et à bientôt !" },
    envoi: { confirmee: "✅ Votre commande {ref} est confirmée.", preparee: "📦 Votre colis {ref} est prêt, il part bientôt.", expediee: "📦 Votre colis {ref} a été expédié.", livree: "🎯 Votre colis {ref} est livré. Merci de votre confiance !" }
  };
  MESSAGES_ETAPE.livraison.annulee = MESSAGES_ETAPE.meetup.annulee = MESSAGES_ETAPE.envoi.annulee = "❌ Votre commande {ref} a été annulée. N’hésitez pas à nous contacter.";
  function messagePrevenir(o) {
    var P = window.STVParcours;
    var modele = (P && P.messageEtape(vocab46(), o.statut)) || (MESSAGES_ETAPE[modeCommande(o)] || {})[o.statut];
    if (!modele) return "";
    var nom = (state.settings && state.settings.nom) || tenant.nom || "";
    return (nom ? nom + " — " : "") + modele.replace("{ref}", o.ref || "");
  }
  /* V183 : dans la fiche commande, « Prévenir » reste toujours disponible (message de l'étape en cours),
     même après avoir fermé la proposition qui suit un changement d'étape. */
  function bandeauPrevenir(o, toujours) {
    var proposition = state.aPrevenir === o.id;
    if (!proposition && !toujours) return "";
    var client = o.client || {}, inter = numeroInternational(client.tel), texte = messagePrevenir(o);
    if (!inter || !texte || client.contact_canal === "telegram") return "";
    var sms = client.contact_canal === "sms";
    var lien = sms ? "sms:+" + inter + "?&body=" + encodeURIComponent(texte) : "https://wa.me/" + inter + "?text=" + encodeURIComponent(texte);
    /* V181 : proposition plus discrète — une ligne compacte, l'aperçu du message, une croix pour fermer. */
    var ico = window.STVIcones ? window.STVIcones.svg(sms ? "sms" : "whatsapp") : "";
    return '<div class="c46-prevenir' + (sms ? ' c46-prevenir--sms' : '') + (proposition ? '' : ' c46-prevenir--fiche') + '" data-prev-id="' + escapeHtml(o.id) + '">' +
      '<a class="c46-prevenir-go" href="' + escapeHtml(lien) + '" target="_blank" rel="noopener noreferrer" data-c46="prevenir-ok">' +
        '<span class="c46-prev-ico">' + ico + '</span>' +
        '<span class="c46-prev-txt"><b>Prévenir ' + escapeHtml(client.nom || "le client") + (sms ? " par SMS" : " sur WhatsApp") + '</b>' +
        '<small>« ' + escapeHtml(texte) + ' »</small>' +
        /* V286 : version flottante (après un changement d'étape) — message complet en bulle et vrai bouton « Envoyer ». */
        '<em class="c46-prev-sous">Message prêt · il s’ouvre ' + (sms ? "dans vos SMS" : "dans WhatsApp") + '</em></span>' +
        '<span class="c46-prev-bulle">' + escapeHtml(texte) + '</span>' +
        '<span class="c46-prev-cta">' + (sms ? "Envoyer le SMS" : "Envoyer sur WhatsApp") + ' <i aria-hidden="true">›</i></span>' +
        '<span class="c46-prev-fleche" aria-hidden="true">›</span></a>' +
      (proposition ? '<button type="button" class="c46-prevenir-x" data-c46="prevenir-fermer" aria-label="Pas besoin de prévenir" title="Pas besoin">✕</button>' : '') + '</div>';
  }
  function prevenirFlottant() {
    var ancien = document.getElementById("c46-prevenir-flottant"); if (ancien) ancien.remove();
    if (!state.aPrevenir || root.querySelector('.c46-prevenir[data-prev-id="' + (window.CSS && CSS.escape ? CSS.escape(state.aPrevenir) : state.aPrevenir) + '"]:not(.c46-prevenir--fiche)')) return;
    var o = (state.orders || []).filter(function (x) { return x.id === state.aPrevenir; })[0];
    var h = o ? bandeauPrevenir(o) : "";
    if (!h) return;
    var div = document.createElement("div"); div.id = "c46-prevenir-flottant"; div.className = "c46"; div.innerHTML = h;
    root.appendChild(div);
  }
  root.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-c46="prevenir-fermer"],[data-c46="prevenir-ok"]') : null;
    if (!t) return;
    if (t.getAttribute("data-c46") === "prevenir-fermer") { state.aPrevenir = ""; render(); prevenirFlottant(); }
    else setTimeout(function () { state.aPrevenir = ""; render(); prevenirFlottant(); }, 600);
  });
  root.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.classList || !t.classList.contains("c46-contact-sel")) return;
    var go = root.querySelector('[data-contact-go="' + t.getAttribute("data-contact-for") + '"]'); if (!go) return;
    var opt = t.options[t.selectedIndex]; go.href = t.value; go.textContent = opt.getAttribute("data-lib") || "Contacter";
  });
  function numeroInternational(v) {
    var d = String(v || "").replace(/[^0-9+]/g, "");
    if (d.indexOf("00") === 0) d = d.slice(2);
    else if (d.charAt(0) === "+") d = d.slice(1);
    else if (/^0[1-9][0-9]{8}$/.test(d)) d = "33" + d.slice(1);
    return /^[1-9][0-9]{7,14}$/.test(d) ? d : "";
  }
  root.addEventListener("input", function (e) {
    if (!e.target || e.target.id !== "c46-share-tel") return;
    var num = numeroInternational(e.target.value), msg = e.target.getAttribute("data-msg") || "";
    var wa = root.querySelector("a.c46-share-btn.wa"), sms = root.querySelector("a.c46-share-btn.sms");
    if (wa) wa.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(msg);
    if (sms) sms.href = "sms:" + (num ? "+" + num : "") + "?&body=" + encodeURIComponent(msg);
    e.target.classList.toggle("c46-ok", !!num);
  });
  /* V239 : la liste des photos d'une variante se remet à jour à l'ouverture (photos ajoutées ou retirées depuis). */
  function rafraichirPhotoVariante(e) {
    var sel = e.target && e.target.classList && e.target.classList.contains("c46-opt-photo") ? e.target : null;
    if (!sel) return;
    var courant = sel.value, row = sel.closest(".c46-option-row");
    sel.innerHTML = optionsPhotosHtml(row ? row.getAttribute("data-id") : "", courant);
    if (courant) sel.value = courant;
  }
  root.addEventListener("focusin", rafraichirPhotoVariante);
  function actualiserApercuCategorie() {
    var name = document.getElementById("c46-cname"), emoji = document.getElementById("c46-cemoji"), color = document.getElementById("c46-cbg"), preview = document.getElementById("c46-category-live");
    if (!preview) return;
    var fond = color && /^#[0-9a-f]{6}$/i.test(color.value) ? color.value : "#28221d";
    preview.style.background = fond;
    var rgb = fond.match(/[0-9a-f]{2}/gi) || ["28","22","1d"], lum = (0.2126 * parseInt(rgb[0],16) + 0.7152 * parseInt(rgb[1],16) + 0.0722 * parseInt(rgb[2],16)) / 255;
    preview.style.color = lum > 0.62 ? "#17120d" : "#fff";
    var label = document.getElementById("c46-category-live-name"); if (label) label.textContent = name && name.value.trim() ? name.value.trim() : "Aperçu de la catégorie";
    Array.prototype.forEach.call(root.querySelectorAll("[data-c46-color]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-c46-color").toLowerCase() === fond.toLowerCase())); });
    var ico = document.getElementById("c46-category-live-icon"), raw = (document.getElementById("c46-cicon") || {}).value || "", obj = null;
    try { obj = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (ico) ico.innerHTML = obj && obj.url ? '<img src="' + escapeHtml(obj.url) + '" alt="">' : escapeHtml(emoji && emoji.value || "🏷️");
    var ap = document.getElementById("c46-icone-apercu"); if (ap) { ap.innerHTML = ico ? ico.innerHTML : ""; ap.classList.toggle("c46-icone-apercu--image", !!(obj && obj.url)); }
    Array.prototype.forEach.call(root.querySelectorAll("[data-c46-emoji]"), function (b) { b.setAttribute("aria-pressed", String(!(obj && obj.url) && !!emoji && b.getAttribute("data-c46-emoji") === emoji.value)); });
  }
  root.addEventListener("input", function (e) { if (e.target && e.target.id === "c46-osearch") { state.ordersQuery = e.target.value; filtrerCommandes(); } if (e.target && ["c46-cname","c46-cemoji","c46-cbg"].indexOf(e.target.id) >= 0) actualiserApercuCategorie(); });
  root.addEventListener("change", function (event) {
    if (event.target && event.target.id === "c46-opt-pick") {
      var val = event.target.value, list = document.getElementById("c46-options-list");
      if (val && list) {
        var parts = val.split(":"), nom = "", prix = "";
        if (parts[0] === "p") { var v = variantesPropres()[Number(parts[1])]; if (v) { nom = v.nom; prix = v.prix; } }
        else if (parts[0] === "s") { var g = VARIANTES_COURANTES[Number(parts[1])]; nom = g ? g[1][Number(parts[2])] : ""; }
        if (nom) {
          var deja = Array.prototype.some.call(list.querySelectorAll(".c46-opt-nom"), function (i) { return i.value.trim().toLowerCase() === nom.toLowerCase(); });
          if (!deja) {
            list.insertAdjacentHTML("beforeend", optionRowHtml({ nom: nom, prix: prix }));
            var champ = list.querySelector(".c46-option-row:last-child .c46-opt-prix");
            if (champ && !champ.value) champ.focus();
          }
        }
      }
      event.target.value = "";
      return;
    }
    surFormStudio(event);
    var t = event.target;
    if (t && t.getAttribute && t.getAttribute("data-c46-apparence")) {
      var apercu = Object.assign({}, state.settings || {});
      ["theme", "dashboard_layout", "dashboard_palette", "catalogue_layout"].forEach(function (cle) {
        var sel = document.querySelector('[data-c46-apparence="' + cle + '"]'); if (sel && sel.value) apercu[cle] = sel.value;
      });
      appliquerApparence(apercu);
      return;
    }
    var isProductPhoto = t.id === "c46-product-media";
    var isProductVideo = t.id === "c46-product-video";
    var isCatalogPhoto = t.id === "c46-catalog-media";
    var isCatalogVideo = t.id === "c46-catalog-video";
    var isCategoryIcon = t.id === "c46-category-icon";
    if (isCategoryIcon) {
      var iconFile = (t.files || [])[0];
      var categoryNameForIcon = (document.getElementById("c46-cname") || {}).value || "";
      if (!iconFile) return;
      if (!categoryNameForIcon.trim()) { message("Indiquez d’abord le nom de la catégorie.", "error"); t.value = ""; return; }
      var categoryIdForIcon = (document.getElementById("c46-cid") || {}).value.trim() || idUnique(categoryNameForIcon.trim(), state.categories.map(function (c) { return c.id; }).concat(["divers"]));
      document.getElementById("c46-cid").value = categoryIdForIcon;
      t.disabled = true;
      message("Préparation et envoi de l’icône…");
      preparerPhoto(iconFile).then(function (prepared) {
        if (prepared.size > PHOTO_MAX_OCTETS) throw new Error("Icône trop lourde : 8 Mo maximum.");
        return mediaCall("upload", { scope: "category", category_id: categoryIdForIcon }, prepared);
      }).then(function (r) {
        if (!r || !r.media) throw new Error("L’icône n’a pas pu être enregistrée.");
        document.getElementById("c46-cicon").value = JSON.stringify(r.media);
        var preview = document.getElementById("c46-category-icon-preview");
        if (preview) preview.innerHTML = '<div class="c46-media-item"><img src="' + escapeHtml(r.media.url) + '" alt="Aperçu de l’icône"><small>Icône personnalisée enregistrée</small></div>';
        var remove = root.querySelector('[data-c46="category-icon-remove"]'); if (remove) remove.hidden = false;
        actualiserApercuCategorie();
        message("Icône déposée. Enregistrez la catégorie pour la publier.", "success");
      }).catch(function (e) { message(e.message, "error"); }).finally(function () { t.disabled = false; t.value = ""; });
      return;
    }
    if (isProductPhoto || isProductVideo || isCatalogPhoto || isCatalogVideo) {
      var files = Array.prototype.slice.call(t.files || []);
      if (!files.length) return;
      if (isProductVideo || isCatalogVideo) files = files.slice(0, 1);
      var champPid = document.getElementById("c46-pid"), productId = champPid ? champPid.value.trim() : "";
      if ((isProductPhoto || isProductVideo) && champPid && !productId) {
        var nomP = (document.getElementById("c46-pname") || {}).value || "";
        if (!nomP.trim()) { message("Indiquez d’abord le nom du produit, puis ajoutez les photos.", "error"); t.value = ""; return; }
        productId = idUnique(nomP.trim(), state.products.map(function (p) { return p.id; }));
        champPid.value = productId;
      }
      var scope = (isProductPhoto || isProductVideo) ? "product" : "catalog";
      if ((isProductPhoto || isProductVideo) && (!productId || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(productId))) {
        message("Indiquez d’abord le nom du produit, puis ajoutez les photos.", "error"); t.value = ""; return;
      }
      var currentCount = 0;
      if (scope === "product") {
        var existingProduct = state.products.find(function (p) { return p.id === productId; });
        var existingGallery = existingProduct && existingProduct.contenu && Array.isArray(existingProduct.contenu.media_gallery) ? existingProduct.contenu.media_gallery : [];
        currentCount = existingGallery.length + (state.pendingProductMedia[productId] || []).length;
      } else {
        currentCount = Array.isArray(state.settings && state.settings.catalogue_medias) ? state.settings.catalogue_medias.length : 0;
      }
      var capacity = (scope === "product" ? 30 : 20) - currentCount;
      if (capacity <= 0) { message(scope === "product" ? "30 médias maximum par fiche produit." : "20 médias maximum pour le catalogue.", "error"); t.value = ""; return; }
      if (files.length > capacity) { files = files.slice(0, capacity); message("Nombre de fichiers limité à la capacité restante.", "info"); }
      var tooLarge = files.find(function (file) { return /^video\//i.test(file.type || "") && file.size > VIDEO_MAX_OCTETS; });
      if (tooLarge) { message("La vidéo est limitée à 50 Mo. Raccourcissez-la ou filmez en 1080p.", "error"); t.value = ""; return; }
      t.disabled = true;
      message((isProductVideo || isCatalogVideo) ? "Envoi de la vidéo… gardez la page ouverte." : "Préparation et envoi des photos…");
      var uploadFields = { scope: scope };
      if (scope === "product") uploadFields.product_id = productId;
      Promise.all(files.map(function (file) { return envoyerMedia(uploadFields, file).then(function (r) { return r.media; }); }))
        .then(function (uploaded) {
          if (scope === "product") {
            state.pendingProductMedia[productId] = (state.pendingProductMedia[productId] || []).concat(uploaded);
            var list = document.getElementById("c46-product-media-list");
            if (list) list.innerHTML = mediaCards((function () {
              var p = state.products.find(function (x) { return x.id === productId; });
              var old = p && p.contenu && Array.isArray(p.contenu.media_gallery) ? p.contenu.media_gallery : [];
              return old.concat(state.pendingProductMedia[productId]);
            })(), "product", productId);
          } else {
            var settings = Object.assign({}, state.settings || {});
            settings.catalogue_medias = (Array.isArray(settings.catalogue_medias) ? settings.catalogue_medias : []).concat(uploaded);
            return call("settings", "save", { data: settings }).then(function () {
              state.settings = settings;
              var list = document.getElementById("c46-catalog-media-list");
              if (list) list.innerHTML = mediaCards(settings.catalogue_medias, "catalog", "");
            });
          }
        }).then(function () { message("Média(s) ajouté(s) et stocké(s) pour cette boutique.", "success"); })
        .catch(function (e) { message(e.message, "error"); })
        .finally(function () { t.disabled = false; t.value = ""; });
      return;
    }
    var ref = t.getAttribute && t.getAttribute("data-assign");
    if (ref) {
      var courierId = t.value;
      var previous = state.tour[ref] ? state.tour[ref].courier_id : "";
      var p;
      if (!courierId) p = courierCall("tour-set", { items: [{ ref: ref, courier_id: null }] });
      else {
        var refs = refsOf(courierId).filter(function (r) { return r !== ref; }).concat([ref]);
        p = saveTourFor(courierId, refs);
        if (previous && previous !== courierId) {
          p = p.then(function () { var anciens = refsOf(previous).filter(function (r) { return r !== ref; }); return anciens.length ? saveTourFor(previous, anciens) : null; });
        }
      }
      p.then(loadCouriers).then(function () { render(); message("Affectation enregistrée.", "success"); })
        .catch(function (e) { message(e.message, "error"); loadCouriers().then(render); });
      return;
    }
    var vis = t.getAttribute && t.getAttribute("data-vis");
    if (vis) {
      var c = state.couriers.filter(function (x) { return x.id === t.getAttribute("data-id"); })[0];
      if (!c) return;
      var body = { id: c.id, nom: c.nom, vehicule: c.vehicule, mode_acces: c.mode_acces, actif: c.actif,
        voir_montants: c.voir_montants, voir_articles: c.voir_articles };
      body[vis] = t.checked;
      courierCall("courier-save", body).then(loadCouriers).then(function () { render(); message(tenant.localDemo ? "Visibilité enregistrée (démonstration)." : "Visibilité enregistrée côté serveur.", "success"); })
        .catch(function (e) { message(e.message, "error"); loadCouriers().then(render); });
    }
  });

  root.addEventListener("submit", function (event) {
    if (event.target.id === "c46-courier") {
      event.preventDefault();
      var nom = document.getElementById("c46-lname").value.trim();
      var mode = document.getElementById("c46-lmode").value;
      if (!nom) { message("Indiquez un nom.", "error"); return; }
      if (state.couriers.some(function (x) { return String(x.nom).trim().toLowerCase() === nom.toLowerCase(); }) &&
          !window.confirm("Un livreur nommé « " + nom + " » existe déjà. Pour éviter de confondre leurs accès, donnez plutôt un nom différent (ex. « " + nom + " B »). Créer quand même ?")) return;
      var btnCreer = event.target.querySelector("button[type=submit]");
      if (btnCreer && btnCreer.disabled) return;
      if (btnCreer) { btnCreer.disabled = true; btnCreer.textContent = "Création…"; }
      courierCall("courier-save", { nom: nom, mode_acces: mode, code: document.getElementById("c46-lcode").value.trim(),
        voir_montants: document.getElementById("c46-lm").checked, voir_articles: document.getElementById("c46-la").checked })
        .then(function (r) { state.secretReveal = { nom: r.livreur.nom, mode: r.livreur.mode_acces, secret: r.secret }; return loadCouriers(); })
        .then(function () { render(); message("Livreur créé.", "success"); })
        .catch(function (e) { if (btnCreer) { btnCreer.disabled = false; btnCreer.textContent = "Créer le livreur"; } message(e.message, "error"); });
      return;
    }
    if (event.target.id === "c46-category") {
      event.preventDefault();
      var categoryName = document.getElementById("c46-cname").value.trim();
      var categoryId = document.getElementById("c46-cid").value.trim() || idUnique(categoryName, state.categories.map(function (c) { return c.id; }).concat(["divers"]));
      var categoryEmoji = document.getElementById("c46-cemoji").value.trim();
      var categoryPosition = Number(document.getElementById("c46-cposition").value);
      if (!categoryId || !categoryName || !Number.isInteger(categoryPosition)) {
        message("Indiquez un nom et un ordre d’affichage (nombre entier).", "error");
        return;
      }
      var iconRaw = (document.getElementById("c46-cicon") || {}).value || "";
      var categoryIcon = null;
      try { categoryIcon = iconRaw ? JSON.parse(iconRaw) : null; } catch (_) { message("L’icône sélectionnée est invalide.", "error"); return; }
      var previousCategory = state.categories.find(function (c) { return c.id === categoryId; });
      call("categories", "save", { id: categoryId, data: {
        id: categoryId, nom: categoryName, emoji: categoryEmoji, position: categoryPosition,
        bg_color: (document.getElementById("c46-cbg") || {}).value || "#28221d",
        icon_path: categoryIcon && categoryIcon.path || "",
        icon_url: categoryIcon && categoryIcon.url || ""
      }}).then(function () {
        if (previousCategory && previousCategory.icon_path && (!categoryIcon || previousCategory.icon_path !== categoryIcon.path)) {
          return mediaCall("delete", { path: previousCategory.icon_path }).catch(function () {});
        }
      }).then(loadAll).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (event.target.id !== "c46-product") return;
    event.preventDefault();
    var name = document.getElementById("c46-pname").value.trim();
    var id = document.getElementById("c46-pid").value.trim() || idUnique(name, state.products.map(function (p) { return p.id; }));
    state.lastRayon = document.getElementById("c46-category").value;
    var price = Number(document.getElementById("c46-price").value);
    var category = document.getElementById("c46-category").value.trim() || "divers";
    var description = document.getElementById("c46-description").value.trim();
    var existing = state.products.find(function (p) { return p.id === id; }) || null;
    var stock = existing && existing.stock && typeof existing.stock === "object" ? Object.assign({}, existing.stock) : {};
    var contenu = existing && existing.contenu && typeof existing.contenu === "object" ? Object.assign({}, existing.contenu) : {};
    var options;
    try {
      options = lireVariantes();
      var stockGlobalRaw = document.getElementById("c46-stock-qty").value.trim();
      if (stockGlobalRaw !== "" && (!/^\\d+$/.test(stockGlobalRaw) || Number(stockGlobalRaw) > 10000000)) throw new Error("Le stock global doit être un nombre entier positif.");
      var stockParOption = {};
      Array.prototype.forEach.call(document.querySelectorAll("#c46-options-list .c46-option-row"), function (row, index) {
        var nom = row.querySelector(".c46-opt-nom").value.trim();
        var idOption = options[index] && options[index].id;
        var q = row.querySelector(".c46-opt-stock").value.trim();
        if (q !== "" && idOption) {
          if (!/^\\d+$/.test(q) || Number(q) > 10000000) throw new Error("Le stock de « " + nom + " » doit être un nombre entier positif.");
          stockParOption[idOption] = Number(q);
        }
      });
      if (stockGlobalRaw === "") delete stock.quantite; else stock.quantite = Number(stockGlobalRaw);
      if (Object.keys(stockParOption).length) stock.options = stockParOption; else delete stock.options;
      if (stockGlobalRaw !== "" || Object.keys(stockParOption).length) delete stock.etat;
      if (description.length > 5000) { message("La description est limitée à 5 000 caractères.", "error"); return; }
    } catch (e) { message(e.message, "error"); return; }
    if (!id || !name || !Number.isFinite(price) || price < 0 || price > 10000000 || Math.round(price * 100) !== price * 100) {
      message("Indiquez le nom et un prix valide (2 décimales maximum).", "error");
      return;
    }
    contenu.description = description;
    contenu.options = options;
    var selNomVar = (document.getElementById("c46-options-label") || {}).value || "Variante";
    if (selNomVar === "__autre") {
      selNomVar = String((document.getElementById("c46-options-label-perso") || {}).value || "").trim().slice(0, 40);
      if (!selNomVar) { message("Écrivez le nom de votre variante (ex. Saveur), ou choisissez-en un dans la liste.", "error"); var chp = document.getElementById("c46-options-label-perso"); if (chp) chp.focus(); return; }
    }
    contenu.options_label = selNomVar;
    var champNouveau = document.getElementById("c46-nouveau");
    if (champNouveau) { if (champNouveau.checked) contenu.nouveau = true; else delete contenu.nouveau; }
    var champMarque = document.getElementById("c46-marque");
    if (champMarque) { var vMarque = champMarque.value.trim().slice(0, 40); if (vMarque) contenu.marque = vMarque; else delete contenu.marque; }
    var champArrivage = document.getElementById("c46-arrivage");
    if (champArrivage) { var vArr = champArrivage.value.trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(vArr)) contenu.arrivage_date = vArr; else delete contenu.arrivage_date; }
    var rdvOn = document.getElementById("c46-rdv-on");
    if (rdvOn && rdvOn.checked) contenu.rdv = { actif: true, duree: Math.min(480, Math.max(5, parseInt(document.getElementById("c46-rdv-duree").value, 10) || 30)) };
    else delete contenu.rdv;
    var payload = { id: id, nom: name, prix: price, rayon: category, actif: existing ? existing.actif !== false : true, stock: stock, contenu: contenu };
    var pendingMedia = state.pendingProductMedia[id] || [];
    contenu.media_gallery = (Array.isArray(contenu.media_gallery) ? contenu.media_gallery : []).concat(pendingMedia);
    /* V239 : chaque photo garde l'identifiant de la variante qu'elle illustre (absent = photo générale). */
    contenu.media_gallery = contenu.media_gallery.map(function (m) {
      if (!m || typeof m !== "object") return m;
      var copie = Object.assign({}, m); delete copie.option;
      for (var k = 0; k < options.length; k++) {
        if (photosChoisies[options[k].id] && photosChoisies[options[k].id] === copie.path) { copie.option = options[k].id; break; }
      }
      return copie;
    });
    payload.contenu = contenu;
    call("products", "save", { id: id, data: payload })
      .then(function () { delete state.pendingProductMedia[id]; state.editingProductId = ""; return loadAll(); })
      .catch(function (e) { message(e.message, "error"); });
  });

  readSession();
  var recovery = /(?:^|[#&])access_token=([^&]+)/.exec(location.hash || "");
  var isRecovery = recovery && /(?:^|[#&])type=(recovery|invite)(?:&|$)/.test(location.hash || "");
  var hashError = /(?:^|[#&])error_code=/.test(location.hash || "");
  if (isRecovery || hashError) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
  }
  if (isRecovery) renderReset(decodeURIComponent(recovery[1]), "");
  else if (hashError) renderForgot({ type: "error", text: "Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau." }, "");
  else if (state.token) acceptPendingInvitations().then(loadAll).catch(function (error) {
    shell('<div class="c46-empty">Impossible de vérifier l’activation du compte ou de charger les données.</div>');
    message(error.message, "error");
  });
  else renderLogin("");
}());
