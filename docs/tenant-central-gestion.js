/* CORNER69 V47 — console commerçant centrale.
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
    tab: "products",
    products: [],
    editingProductId: "",
    pendingProductMedia: {},
    categories: [],
    orders: [],
    selectedOrderId: "",
    settings: {},
    businessResource: "payments",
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
  function message(text, type) {
    var node = document.getElementById("c46-message");
    if (!node) return;
    node.textContent = text || "";
    node.setAttribute("data-type", type || "info");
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
  function authRequest(email, password) {
    return fetch(apiBase() + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email: email, password: password })
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.msg || data.message || "Connexion refusée. Vérifiez vos identifiants.");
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
  var MODES_ACCES = { code: "Code livreur (historique)", password: "Mot de passe généré", link: "Lien personnel temporaire (usage unique)" };
  function accessLink(secret) {
    var u = new URL("livreur.html", location.href);
    u.search = "?boutique=" + encodeURIComponent(tenant.slug);
    u.hash = "acces=" + secret;
    return u.href;
  }
  function couriersView() {
    var rev = state.secretReveal;
    var reveal = rev ? '<div class="c46-card" style="border-color:#d7a86e;margin-bottom:14px"><h2>Accès de ' + escapeHtml(rev.nom) + '</h2>' +
      '<p class="c46-muted">Ce secret n’est affiché <b>qu’une seule fois</b> : il n’est pas conservé en clair. Transmettez-le maintenant au livreur.</p>' +
      (rev.mode === "link"
        ? '<label>Lien personnel (valable 24 h, utilisable une seule fois)</label><input readonly value="' + escapeHtml(accessLink(rev.secret)) + '" onclick="this.select()">'
        : '<label>' + (rev.mode === "password" ? "Mot de passe" : "Code") + ' à communiquer</label><input readonly value="' + escapeHtml(rev.secret) + '" onclick="this.select()">') +
      '<div class="c46-actions"><button data-c46="copy-secret">Copier</button><button data-c46="hide-secret">J’ai noté l’accès</button></div></div>' : "";
    var rows = state.couriers.map(function (c) {
      var n = Object.keys(state.tour).filter(function (r) { return state.tour[r].courier_id === c.id; }).length;
      return '<div class="c46-card" style="margin-bottom:10px"><strong>' + escapeHtml(c.nom) + '</strong> ' + (c.actif ? "" : '<em>(désactivé)</em>') +
        '<br><small class="c46-muted">' + escapeHtml(MODES_ACCES[c.mode_acces] || c.mode_acces) + ' · ' + n + ' course(s)' +
        (c.mode_acces === "link" ? (c.lien_utilise_le ? " · lien déjà utilisé" : " · lien en attente") : "") + '</small>' +
        '<label><input type="checkbox" style="width:auto" data-vis="voir_montants" data-id="' + escapeHtml(c.id) + '"' + (c.voir_montants ? " checked" : "") + '> Le livreur voit les montants</label>' +
        '<label><input type="checkbox" style="width:auto" data-vis="voir_articles" data-id="' + escapeHtml(c.id) + '"' + (c.voir_articles ? " checked" : "") + '> Le livreur voit les articles</label>' +
        '<div class="c46-actions">' +
        '<select data-newmode="' + escapeHtml(c.id) + '" style="width:auto">' + Object.keys(MODES_ACCES).map(function (m) {
          return '<option value="' + m + '"' + (m === c.mode_acces ? " selected" : "") + '>' + escapeHtml(MODES_ACCES[m]) + '</option>'; }).join("") + '</select>' +
        '<button data-c46="courier-secret" data-id="' + escapeHtml(c.id) + '">Nouvel accès</button>' +
        '<button data-c46="courier-toggle" data-id="' + escapeHtml(c.id) + '" data-active="' + (!c.actif) + '">' + (c.actif ? "Désactiver" : "Réactiver") + '</button>' +
        '<button data-c46="courier-delete" data-id="' + escapeHtml(c.id) + '">Supprimer</button></div></div>';
    }).join("");
    var ordered = state.tourOrders.slice().sort(function (a, b) {
      var ta = state.tour[a.ref], tb = state.tour[b.ref];
      var ca = ta ? ta.courier_id : "~", cb = tb ? tb.courier_id : "~";
      if (ca !== cb) return ca < cb ? -1 : 1;
      return (ta ? ta.position : 0) - (tb ? tb.position : 0);
    });
    var tourRows = ordered.map(function (o) {
      var t = state.tour[o.ref] || {};
      var cl = o.client || {};
      return '<tr><td><strong>' + escapeHtml(o.ref) + '</strong><br><small>' + escapeHtml(cl.nom || "") + ' · ' + escapeHtml([cl.adresse, cl.ville].filter(Boolean).join(", ")) + '</small></td>' +
        '<td><select data-assign="' + escapeHtml(o.ref) + '"><option value="">— personne —</option>' +
        state.couriers.filter(function (c) { return c.actif; }).map(function (c) {
          return '<option value="' + escapeHtml(c.id) + '"' + (t.courier_id === c.id ? " selected" : "") + '>' + escapeHtml(c.nom) + '</option>'; }).join("") + '</select></td>' +
        '<td>' + (t.courier_id ? '<button data-c46="tour-up" data-ref="' + escapeHtml(o.ref) + '" aria-label="Monter">↑</button> <button data-c46="tour-down" data-ref="' + escapeHtml(o.ref) + '" aria-label="Descendre">↓</button> ' + (t.position || "") : "") + '</td></tr>';
    }).join("");
    return reveal + '<div class="c46-grid"><div class="c46-card"><h2>Ajouter un livreur</h2><form id="c46-courier">' +
      '<label for="c46-lname">Nom</label><input id="c46-lname" required maxlength="80">' +
      '<label for="c46-lmode">Accès du livreur</label><select id="c46-lmode">' + Object.keys(MODES_ACCES).map(function (m) {
        return '<option value="' + m + '">' + escapeHtml(MODES_ACCES[m]) + '</option>'; }).join("") + '</select>' +
      '<label for="c46-lcode">Code (facultatif, 4 à 12 chiffres — sinon généré)</label><input id="c46-lcode" inputmode="numeric" maxlength="12">' +
      '<label><input type="checkbox" id="c46-lm" style="width:auto"> Peut voir les montants</label>' +
      '<label><input type="checkbox" id="c46-la" style="width:auto"> Peut voir les articles</label>' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">Créer le livreur</button></div></form>' +
      '<p class="c46-muted">Aucun compte e-mail n’est nécessaire pour un livreur.</p></div>' +
      '<div class="c46-card"><h2>' + state.couriers.length + ' livreur(s)</h2>' + (rows || '<p class="c46-muted">Aucun livreur.</p>') + '</div></div>' +
      '<div class="c46-card c46-table" style="margin-top:14px"><h2>Tournées</h2><p class="c46-muted">Affectez chaque livraison, puis ordonnez les arrêts avec ↑ ↓ : l’ordre est enregistré sur le serveur et visible sur tous les appareils.</p>' +
      '<table><thead><tr><th>Livraison</th><th>Livreur</th><th>Ordre</th></tr></thead><tbody>' +
      (tourRows || '<tr><td colspan="3">Aucune livraison en cours.</td></tr>') + '</tbody></table></div>';
  }
  /* Renumérote les arrêts d'un livreur (1..n) puis enregistre en une seule requête. */
  function saveTourFor(courierId, orderedRefs) {
    var items = orderedRefs.map(function (ref, i) { return { ref: ref, courier_id: courierId, position: i + 1 }; });
    return courierCall("tour-set", { items: items });
  }
  function refsOf(courierId) {
    return Object.keys(state.tour).filter(function (r) { return state.tour[r].courier_id === courierId; })
      .sort(function (a, b) { return state.tour[a].position - state.tour[b].position; });
  }
  function shell(content) {
    root.innerHTML =
      '<section class="c46">' +
        '<header class="c46-head"><div><p class="c46-kicker">CORNER69 · ESPACE COMMERÇANT</p>' +
        '<h1>' + escapeHtml(tenant.nom || tenant.slug || "Ma boutique") + '</h1>' +
        '<p class="c46-muted">Console centrale sécurisée · boutique ' + escapeHtml(tenant.slug || "") + '</p></div>' +
        '<button class="c46-button c46-secondary" data-c46="logout">Déconnexion</button></header>' +
        '<nav class="c46-tabs" aria-label="Gestion de la boutique">' +
          '<button data-tab="products" class="' + (state.tab === "products" ? "active" : "") + '">Catalogue</button>' +
          '<button data-tab="categories" class="' + (state.tab === "categories" ? "active" : "") + '">Catégories</button>' +
          '<button data-tab="orders" class="' + (state.tab === "orders" ? "active" : "") + '">Commandes</button>' +
          '<button data-tab="settings" class="' + (state.tab === "settings" ? "active" : "") + '">Réglages</button>' +
          '<button data-tab="couriers" class="' + (state.tab === "couriers" ? "active" : "") + '">Livreurs &amp; tournées</button>' +
          '<button data-tab="business" class="' + (state.tab === "business" ? "active" : "") + '">Fonctions métier</button>' +
        '</nav>' +
        '<p id="c46-message" class="c46-message" role="status" aria-live="polite"></p>' +
        '<div id="c46-content">' + content + '</div>' +
        '<p class="c46-foot">Les données affichées sont chargées depuis le moteur central. Le mode démonstration local reste indépendant.</p>' +
      '</section>' + styleTag();
  }
  function styleTag() {
    return '<style>' +
      '.c46{max-width:1120px;margin:20px auto;padding:22px;color:#f5f2ee;background:#171411;border:1px solid #3b332c;border-radius:20px;font:inherit}' +
      '.c46-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.c46 h1{margin:4px 0;font-size:clamp(25px,4vw,36px)}' +
      '.c46-kicker{font-size:11px;letter-spacing:.14em;color:#d7a86e;font-weight:800}.c46-muted,.c46-foot{color:#b8aea4;font-size:13px}' +
      '.c46-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0 12px}.c46 button{cursor:pointer;border:1px solid #665747;border-radius:10px;padding:10px 14px;background:#28221d;color:#fff;font:inherit}' +
      '.c46 button.active,.c46 .c46-primary{background:#d7a86e;color:#21170f;border-color:#d7a86e;font-weight:700}.c46-secondary{background:transparent}' +
      '.c46-message{min-height:22px;color:#e8c28f}.c46-message[data-type="error"]{color:#ff9b91}.c46-message[data-type="success"]{color:#9fe0ad}' +
      '.c46-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}.c46-card{background:#211c18;border:1px solid #443a31;border-radius:14px;padding:16px}' +
      '.c46 label{display:block;font-size:13px;color:#d4c9bd;margin:10px 0 5px}.c46 input,.c46 textarea,.c46 select{box-sizing:border-box;width:100%;padding:11px;border:1px solid #65584b;border-radius:9px;background:#100e0c;color:#fff;font:inherit}' +
      '.c46 textarea{min-height:180px;font-family:ui-monospace,monospace;font-size:12px}.c46 form{max-width:560px}.c46 table{width:100%;border-collapse:collapse;font-size:14px}.c46 th,.c46 td{text-align:left;padding:10px 8px;border-bottom:1px solid #443a31;vertical-align:top}.c46 .c46-table{overflow:auto}' +
      '.c46 .c46-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.c46 .c46-empty{padding:24px;text-align:center;color:#b8aea4;background:#211c18;border-radius:12px}' +
      '.c46 .c46-media-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;margin:12px 0}.c46 .c46-media-item{min-width:0;border:1px solid #55483c;border-radius:10px;padding:8px;background:#171411}.c46 .c46-media-item img,.c46 .c46-media-item video{display:block;width:100%;height:110px;object-fit:contain;background:#090807;border-radius:6px}.c46 .c46-media-item small{display:block;overflow-wrap:anywhere;margin:6px 0}.c46 .c46-media-item button{padding:6px 9px;font-size:12px}' +
      '@media(max-width:600px){.c46{margin:8px;padding:15px}.c46 th,.c46 td{padding:8px 5px;font-size:12px}}' +
      '</style>';
  }
  function renderLogin(errorText) {
    root.innerHTML =
      '<section class="c46 c46-login">' +
        '<p class="c46-kicker">CORNER69 · ESPACE COMMERÇANT</p>' +
        '<h1>Connexion à votre boutique</h1>' +
        '<p class="c46-muted">Connectez-vous avec le compte propriétaire qui a été associé à cette boutique.</p>' +
        (errorText ? '<p class="c46-message" data-type="error">' + escapeHtml(errorText) + '</p>' : '') +
        '<form id="c46-login"><label for="c46-email">Adresse e-mail</label><input id="c46-email" type="email" autocomplete="username" required>' +
        '<label for="c46-password">Mot de passe</label><input id="c46-password" type="password" autocomplete="current-password" required>' +
        '<div class="c46-actions"><button class="c46-primary" type="submit">Se connecter</button></div></form>' +
        '<p class="c46-foot">L’accès est contrôlé côté serveur. Un compte sans appartenance propriétaire active ne peut pas gérer cette boutique.</p>' +
      '</section>' + styleTag();
    document.getElementById("c46-login").addEventListener("submit", function (event) {
      event.preventDefault();
      var email = document.getElementById("c46-email").value.trim();
      var password = document.getElementById("c46-password").value;
      var button = this.querySelector("button[type=submit]");
      button.disabled = true;
      button.textContent = "Connexion…";
      authRequest(email, password).then(acceptPendingInvitations).then(loadAll).catch(function (error) {
        if (state.token) {
          shell('<div class="c46-empty">La connexion est établie, mais le service métier n’est pas encore accessible.</div>');
          message(error.message, "error");
        } else {
          renderLogin(error.message);
        }
      });
    });
  }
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
  function mediaCards(items, scope, productId) {
    return (Array.isArray(items) ? items : []).map(function (m, index) {
      if (!m || !m.url || !m.path) return "";
      var preview = m.type === "video"
        ? '<video controls preload="metadata" src="' + escapeHtml(m.url) + '"></video>'
        : '<img loading="lazy" src="' + escapeHtml(m.url) + '" alt="Visuel ' + (index + 1) + '">';
      return '<div class="c46-media-item">' + preview + '<div><small>' + (m.type === "video" ? "Vidéo" : "Photo") + ' · ' + escapeHtml(m.name || "Média") + '</small>' +
        '<button type="button" data-c46="remove-media" data-scope="' + scope + '" data-id="' + escapeHtml(productId || "") + '" data-path="' + escapeHtml(m.path) + '">Retirer</button></div></div>';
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

  function productsView() {
    var editing = state.products.find(function (p) { return p.id === state.editingProductId; }) || null;
    var content = editing && editing.contenu && typeof editing.contenu === "object" ? editing.contenu : {};
    var options = Array.isArray(content.options) ? content.options : [];
    var currentMedia = (Array.isArray(content.media_gallery) ? content.media_gallery : []).concat(state.pendingProductMedia[(editing && editing.id) || ""] || []);
    var rows = state.products.map(function (p) {
      var meta = p.contenu && typeof p.contenu === "object" ? p.contenu : {};
      return '<tr><td><strong>' + escapeHtml(p.nom) + '</strong><br><small>' + escapeHtml(p.id) + '</small>' +
        (meta.description ? '<br><small>' + escapeHtml(meta.description) + '</small>' : '') + '</td>' +
        '<td>' + Number(p.prix || 0).toFixed(2).replace(".", ",") + ' €</td><td>' + (p.actif ? "Actif" : "Masqué") + '</td>' +
        '<td><button data-c46="edit-product" data-id="' + escapeHtml(p.id) + '">Modifier</button> ' +
        '<button data-c46="toggle-product" data-id="' + escapeHtml(p.id) + '" data-active="' + (!p.actif) + '">' + (p.actif ? "Masquer" : "Activer") + '</button> ' +
        '<button data-c46="delete-product" data-id="' + escapeHtml(p.id) + '">Supprimer</button></td></tr>';
    }).join("");
    return '<div class="c46-grid"><div class="c46-card"><h2>' + (editing ? 'Modifier le produit' : 'Ajouter un produit') + '</h2><form id="c46-product">' +
      '<label for="c46-pid">Identifiant (unique dans cette boutique)</label><input id="c46-pid" required maxlength="120" placeholder="ex. cafe-noisette" value="' + escapeHtml(editing ? editing.id : '') + '"' + (editing ? ' readonly' : '') + '>' +
      '<label for="c46-pname">Nom</label><input id="c46-pname" required maxlength="160" value="' + escapeHtml(editing ? editing.nom : '') + '">' +
      '<label for="c46-price">Prix (€)</label><input id="c46-price" type="number" min="0" max="10000000" step="0.01" required value="' + escapeHtml(editing ? editing.prix : '') + '">' +
      '<label for="c46-category">Catégorie / rayon</label><input id="c46-category" maxlength="80" value="' + escapeHtml(editing ? editing.rayon : 'divers') + '">' +
      '<label for="c46-description">Description</label><textarea id="c46-description" rows="3" placeholder="Description du produit">' + escapeHtml(content.description || '') + '</textarea>' +
      '<label for="c46-options">Variantes (JSON : tableau avec id, nom et prix)</label><textarea id="c46-options" rows="5" spellcheck="false" placeholder="[{&quot;id&quot;:&quot;standard&quot;,&quot;nom&quot;:&quot;Taille unique&quot;,&quot;prix&quot;:19.90}]">' + escapeHtml(JSON.stringify(options, null, 2)) + '</textarea>' +
      '<h3>Photos et vidéos de la fiche</h3><p class="c46-muted">Ajoutez plusieurs photos et vidéos depuis votre téléphone ou ordinateur. Images : 8 Mo maximum. Vidéos : 4 Mo maximum (limite de transfert de cette première version). Les fichiers sont stockés durablement dans l’espace de cette boutique.</p>' +
      '<label for="c46-product-media">Ajouter des photos</label><input id="c46-product-media" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple>' +
      '<label for="c46-product-video">Ajouter une vidéo</label><input id="c46-product-video" type="file" accept="video/mp4,video/webm,video/quicktime">' +
      '<div class="c46-media-grid" id="c46-product-media-list">' + mediaCards(currentMedia, "product", editing ? editing.id : "") + '</div>' +
      '<p class="c46-muted">Les médias en attente seront associés à la fiche lors de son enregistrement. Pour une nouvelle fiche, indiquez d’abord son identifiant.</p>' +
      '<p class="c46-muted">Le stock existant reste inchangé lors d’une modification ; sa gestion par variante sera raccordée avec la transaction de commande.</p>' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">' + (editing ? 'Enregistrer les modifications' : 'Enregistrer le produit') + '</button>' +
      (editing ? ' <button type="button" data-c46="cancel-product-edit">Annuler</button>' : '') + '</div></form></div>' +
      '<div class="c46-card"><h2>Visuels du catalogue</h2><p class="c46-muted">Ajoutez plusieurs bannières, photos ou vidéos qui seront affichées dans le catalogue public lorsque le storefront central sera ouvert.</p>' +
      '<label for="c46-catalog-media">Ajouter des photos de catalogue</label><input id="c46-catalog-media" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple>' +
      '<label for="c46-catalog-video">Ajouter une vidéo de catalogue</label><input id="c46-catalog-video" type="file" accept="video/mp4,video/webm,video/quicktime">' +
      '<div class="c46-media-grid" id="c46-catalog-media-list">' + mediaCards(state.settings && state.settings.catalogue_medias, "catalog", "") + '</div>' +
      '<p class="c46-muted">Médias enregistrés dans les réglages de cette boutique, indépendamment des fiches produits.</p>' +
      '<hr><p>' + state.products.length + ' produit(s) dans cette boutique.</p><p class="c46-muted">Les commandes centrales restent fermées tant que le contrôle transactionnel des stocks n’est pas livré.</p></div></div>' +
      '<div class="c46-card c46-table" style="margin-top:14px"><table><thead><tr><th>Produit</th><th>Prix</th><th>État</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4">Aucun produit enregistré.</td></tr>') + '</tbody></table></div>';
  }
  function categoriesView() {
    var rows = state.categories.map(function (c) {
      return '<tr><td>' + escapeHtml(c.emoji || "") + ' <strong>' + escapeHtml(c.nom) + '</strong></td>' +
        '<td>' + escapeHtml(c.id) + '</td><td>' + Number(c.position || 0) + '</td>' +
        '<td><button data-c46="delete-category" data-id="' + escapeHtml(c.id) + '">Supprimer</button></td></tr>';
    }).join("");
    return '<div class="c46-grid"><div class="c46-card"><h2>Ajouter une catégorie</h2><form id="c46-category">' +
      '<label for="c46-cid">Identifiant</label><input id="c46-cid" required maxlength="120" placeholder="ex. boissons">' +
      '<label for="c46-cname">Nom</label><input id="c46-cname" required maxlength="100">' +
      '<label for="c46-cemoji">Emoji (facultatif)</label><input id="c46-cemoji" maxlength="8">' +
      '<label for="c46-cposition">Position</label><input id="c46-cposition" type="number" min="-10000" max="10000" step="1" value="0">' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">Enregistrer la catégorie</button></div></form></div>' +
      '<div class="c46-card"><h2>Rayons</h2><p>' + state.categories.length + ' catégorie(s) enregistrée(s).</p></div></div>' +
      '<div class="c46-card c46-table" style="margin-top:14px"><table><thead><tr><th>Catégorie</th><th>Identifiant</th><th>Position</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4">Aucune catégorie.</td></tr>') + '</tbody></table></div>';
  }
  function ordersView() {
    var rows = state.orders.map(function (o) {
      return '<tr><td><strong>' + escapeHtml(o.ref) + '</strong><br><small>' + escapeHtml(o.cree_le || "") + '</small></td>' +
        '<td>' + escapeHtml((o.client && (o.client.nom || o.client.name)) || "Client") + '</td><td>' + escapeHtml(o.statut) + '</td>' +
        '<td><button data-c46="toggle-order-detail" data-id="' + escapeHtml(o.id) + '">' + (state.selectedOrderId === o.id ? 'Masquer le détail' : 'Voir le détail') + '</button> ' +
        '<select data-order-status="' + escapeHtml(o.id) + '">' +
        (function () {
          var next = {
            en_cours: ["en_cours", "confirmee", "annulee"],
            confirmee: ["confirmee", "preparee", "annulee"],
            preparee: ["preparee", "expediee", "annulee"],
            expediee: ["expediee", "livree", "annulee"],
            livree: ["livree", "archivee"],
            annulee: ["annulee", "archivee"], archivee: ["archivee"]
          };
          return (next[o.statut] || [o.statut]).map(function (s) {
            return '<option value="' + escapeHtml(s) + '"' + (o.statut === s ? " selected" : "") + '>' + escapeHtml(s) + '</option>';
          }).join("");
        })() + '</select><button data-c46="save-status" data-id="' + escapeHtml(o.id) + '">Enregistrer</button></td></tr>';
    }).join("");
    var selected = state.orders.find(function (o) { return o.id === state.selectedOrderId; });
    var detail = "";
    if (selected) {
      var client = selected.client || {};
      var lines = Array.isArray(selected.lignes) ? selected.lignes : [];
      var lineRows = lines.map(function (line) {
        line = line && typeof line === "object" ? line : {};
        var qty = Number(line.quantite || line.quantity || line.qte || 1);
        var price = Number(line.prix || line.price || line.prix_unitaire || 0);
        return '<tr><td>' + escapeHtml(line.nom || line.name || line.produit || "Article") +
          (line.variation || line.taille || line.pointure ? '<br><small>' + escapeHtml(line.variation || line.taille || line.pointure) + '</small>' : '') +
          '</td><td>' + escapeHtml(Number.isFinite(qty) ? qty : 1) + '</td><td>' +
          escapeHtml(Number.isFinite(price) ? price.toFixed(2) + ' €' : '—') + '</td></tr>';
      }).join("");
      var totals = selected.totaux && typeof selected.totaux === "object" ? selected.totaux : {};
      var total = totals.total !== undefined ? totals.total : (totals.total_ttc !== undefined ? totals.total_ttc : totals.montant);
      detail = '<section class="c46-card" aria-label="Détail de la commande"><h3>Détail — ' + escapeHtml(selected.ref) + '</h3>' +
        '<p><strong>Client :</strong> ' + escapeHtml(client.nom || client.name || "Non renseigné") +
        ' · <strong>Téléphone :</strong> ' + escapeHtml(client.telephone || client.tel || client.phone || "Non renseigné") + '</p>' +
        '<p><strong>Adresse :</strong> ' + escapeHtml(client.adresse || client.address || "Non renseignée") + '</p>' +
        '<div class="c46-table"><table><thead><tr><th>Article</th><th>Qté</th><th>Prix unitaire</th></tr></thead><tbody>' +
        (lineRows || '<tr><td colspan="3">Aucun article détaillé dans cette commande.</td></tr>') + '</tbody></table></div>' +
        '<p><strong>Total enregistré :</strong> ' + escapeHtml(total !== undefined && Number.isFinite(Number(total)) ? Number(total).toFixed(2) + ' €' : 'Non renseigné') + '</p></section>';
    }
    return '<div class="c46-card"><h2>Commandes</h2><p class="c46-muted">Les 200 commandes les plus récentes de cette boutique. Ouvrez une commande pour consulter les coordonnées et les articles.</p>' +
      '<div class="c46-table"><table><thead><tr><th>Référence</th><th>Client</th><th>Statut</th><th>Modifier</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4">Aucune commande.</td></tr>') + '</tbody></table></div></div>' + detail;
  }
  function settingsView() {
    return '<div class="c46-card"><h2>Réglages de la boutique</h2><p class="c46-muted">Ces réglages sont propres à cette boutique.</p>' +
      '<label class="c46-gps-optin"><input id="c46-gps-optin" type="checkbox"' + (state.settings && state.settings.suivi_gps_client === true ? ' checked' : '') + '> Autoriser le suivi GPS du livreur pour mes clients</label>' +
      '<p class="c46-muted">Désactivé par défaut. Quand cette option est coupée, la position du livreur n’est pas accessible au client. Le livreur doit aussi accepter le partage depuis son téléphone.</p>' +
      '<label for="c46-settings">Données de réglage (JSON)</label><textarea id="c46-settings" spellcheck="false">' +
      escapeHtml(JSON.stringify(state.settings || {}, null, 2)) + '</textarea>' +
      '<div class="c46-actions"><button class="c46-primary" data-c46="save-settings">Enregistrer les réglages</button></div></div>';
  }
  function businessView() {
    var resources = ["payments", "reviews", "referrals", "notifications"];
    var labels = { payments: "Paiements", reviews: "Avis", referrals: "Parrainage", notifications: "Notifications" };
    var rows = state.businessItems.map(function (item) {
      return '<tr><td><strong>' + escapeHtml(item.id) + '</strong></td><td><code>' +
        escapeHtml(JSON.stringify(item.donnees || {})) + '</code></td><td><button data-c46="delete-business" data-id="' +
        escapeHtml(item.id) + '">Supprimer</button></td></tr>';
    }).join("");
    return '<div class="c46-card"><h2>Modules métier — ' + labels[state.businessResource] + '</h2>' +
      '<p class="c46-muted">Stockage central cloisonné par boutique. Les workflows spécifiques restent soumis à leur recette métier.</p>' +
      '<div class="c46-actions">' + resources.map(function (r) {
        return '<button data-business-resource="' + r + '"' + (r === state.businessResource ? ' class="c46-primary"' : '') + '>' + labels[r] + '</button>';
      }).join("") + '</div>' +
      '<form id="c46-business-record"><label for="c46-business-json">Nouvel enregistrement (objet JSON avec un champ id obligatoire)</label>' +
      '<textarea id="c46-business-json" spellcheck="false">{"id":"exemple-001"}</textarea>' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">Enregistrer</button></div></form></div>' +
      '<div class="c46-card c46-table" style="margin-top:14px"><table><thead><tr><th>Identifiant</th><th>Données</th><th>Action</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3">Aucun enregistrement pour cette boutique.</td></tr>') + '</tbody></table></div>';
  }
  function render() {
    var content = state.tab === "orders" ? ordersView() : state.tab === "settings" ? settingsView() :
      state.tab === "business" ? businessView() : state.tab === "couriers" ? couriersView() : state.tab === "categories" ? categoriesView() : productsView();
    shell(content);
  }
  function loadAll() {
    shell('<div class="c46-empty">Chargement des données de la boutique…</div>');
    message("Chargement…");
    return Promise.all([
      call("products", "list"),
      call("categories", "list"),
      call("orders", "list"),
      call("settings", "get")
    ]).then(function (results) {
      state.products = results[0].items || [];
      state.categories = results[1].items || [];
      state.orders = results[2].items || [];
      state.settings = (results[3].settings && results[3].settings.donnees) || {};
      render();
      message("Données chargées depuis le moteur central.", "success");
    }).catch(function (error) {
      shell('<div class="c46-empty">Le service métier n’a pas pu charger les données. Vérifiez le statut du runtime et les droits du compte.</div>');
      message(error.message, "error");
      throw error;
    });
  }
  function refreshCurrent() {
    if (state.tab === "products") return call("products", "list").then(function (r) { state.products = r.items || []; });
    if (state.tab === "categories") return call("categories", "list").then(function (r) { state.categories = r.items || []; });
    if (state.tab === "orders") return call("orders", "list").then(function (r) { state.orders = r.items || []; });
    if (state.tab === "couriers") return loadCouriers();
    if (state.tab === "business") return call(state.businessResource, "list").then(function (r) { state.businessItems = r.items || []; });
    return call("settings", "get").then(function (r) { state.settings = r.settings.donnees || {}; });
  }

  if (!root || !tenant || !tenant.slug || !cfg.centralUrl || !cfg.centralPublishableKey) {
    if (root) root.textContent = "Configuration centrale incomplète. Vérifiez tenant-config.js.";
    return;
  }

  root.addEventListener("click", function (event) {
    var tab = event.target.closest("[data-tab]");
    if (tab) {
      state.tab = tab.getAttribute("data-tab");
      refreshCurrent().then(render).catch(function (e) { message(e.message, "error"); });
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
    if (name === "hide-secret") { state.secretReveal = null; render(); return; }
    if (name === "copy-secret") {
      var champ = root.querySelector("input[readonly]");
      if (champ && navigator.clipboard) navigator.clipboard.writeText(champ.value).then(function () { message("Copié.", "success"); }, function () { champ.select(); });
      else if (champ) champ.select();
      return;
    }
    if (name === "courier-secret") {
      var cid = action.getAttribute("data-id");
      var sel = root.querySelector('[data-newmode="' + cid + '"]');
      var cour = state.couriers.filter(function (c) { return c.id === cid; })[0];
      if (!cour || !window.confirm("Générer un nouvel accès pour " + cour.nom + " ? L’ancien accès cessera de fonctionner.")) return;
      courierCall("courier-secret", { id: cid, mode_acces: sel ? sel.value : cour.mode_acces })
        .then(function (r) { state.secretReveal = { nom: cour.nom, mode: r.livreur.mode_acces, secret: r.secret }; return loadCouriers(); })
        .then(render).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "courier-toggle") {
      var cid2 = action.getAttribute("data-id");
      var cour2 = state.couriers.filter(function (c) { return c.id === cid2; })[0];
      if (!cour2) return;
      courierCall("courier-save", { id: cid2, nom: cour2.nom, vehicule: cour2.vehicule, voir_montants: cour2.voir_montants,
        voir_articles: cour2.voir_articles, actif: action.getAttribute("data-active") === "true", mode_acces: cour2.mode_acces })
        .then(loadCouriers).then(render).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (name === "courier-delete") {
      if (!window.confirm("Supprimer ce livreur ? Ses courses redeviennent non affectées.")) return;
      courierCall("courier-delete", { id: action.getAttribute("data-id") })
        .then(loadCouriers).then(render).catch(function (e) { message(e.message, "error"); });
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
    if (name === "delete-business") {
      if (!window.confirm("Supprimer cet enregistrement de cette boutique ?")) return;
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
    } else if (name === "delete-product") {
      if (!window.confirm("Supprimer ce produit de cette boutique ?")) return;
      call("products", "delete", { id: action.getAttribute("data-id") })
        .then(loadAll).catch(function (e) { message(e.message, "error"); });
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
      call("orders", "set-status", { id: action.getAttribute("data-id"), data: { statut: select.value } })
        .then(loadAll).catch(function (e) { message(e.message, "error"); });
    } else if (name === "save-settings") {
      var area = document.getElementById("c46-settings");
      try {
        var parsed = JSON.parse(area.value);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Le JSON doit être un objet.");
        var gps = document.getElementById("c46-gps-optin");
        parsed.suivi_gps_client = !!(gps && gps.checked);
        call("settings", "save", { data: parsed }).then(loadAll).catch(function (e) { message(e.message, "error"); });
      } catch (e) { message("JSON invalide : " + e.message, "error"); }
    }
  });

  root.addEventListener("change", function (event) {
    var t = event.target;
    var isProductPhoto = t.id === "c46-product-media";
    var isProductVideo = t.id === "c46-product-video";
    var isCatalogPhoto = t.id === "c46-catalog-media";
    var isCatalogVideo = t.id === "c46-catalog-video";
    if (isProductPhoto || isProductVideo || isCatalogPhoto || isCatalogVideo) {
      var files = Array.prototype.slice.call(t.files || []);
      if (!files.length) return;
      if (isProductVideo || isCatalogVideo) files = files.slice(0, 1);
      var productId = document.getElementById("c46-pid") ? document.getElementById("c46-pid").value.trim() : "";
      var scope = (isProductPhoto || isProductVideo) ? "product" : "catalog";
      if ((isProductPhoto || isProductVideo) && (!productId || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(productId))) {
        message("Saisissez d’abord un identifiant produit valide.", "error"); t.value = ""; return;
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
      var tooLarge = files.find(function (file) { return file.size > 4 * 1024 * 1024; });
      if (tooLarge) { message("Chaque fichier est limité à 4 Mo dans cette version.", "error"); t.value = ""; return; }
      t.disabled = true;
      message("Envoi des médias…");
      var uploadFields = { scope: scope };
      if (scope === "product") uploadFields.product_id = productId;
      Promise.all(files.map(function (file) { return mediaCall("upload", uploadFields, file).then(function (r) { return r.media; }); }))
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
      courierCall("courier-save", body).then(loadCouriers).then(function () { render(); message("Visibilité enregistrée côté serveur.", "success"); })
        .catch(function (e) { message(e.message, "error"); loadCouriers().then(render); });
    }
  });

  root.addEventListener("submit", function (event) {
    if (event.target.id === "c46-courier") {
      event.preventDefault();
      var nom = document.getElementById("c46-lname").value.trim();
      var mode = document.getElementById("c46-lmode").value;
      if (!nom) { message("Indiquez un nom.", "error"); return; }
      courierCall("courier-save", { nom: nom, mode_acces: mode, code: document.getElementById("c46-lcode").value.trim(),
        voir_montants: document.getElementById("c46-lm").checked, voir_articles: document.getElementById("c46-la").checked })
        .then(function (r) { state.secretReveal = { nom: r.livreur.nom, mode: r.livreur.mode_acces, secret: r.secret }; return loadCouriers(); })
        .then(function () { render(); message("Livreur créé.", "success"); }).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (event.target.id === "c46-business-record") {
      event.preventDefault();
      try {
        var record = JSON.parse(document.getElementById("c46-business-json").value);
        if (!record || typeof record !== "object" || Array.isArray(record) || !record.id) throw new Error("Un objet JSON avec id est requis.");
        call(state.businessResource, "save", { id: String(record.id), data: record })
          .then(function () { return refreshCurrent(); }).then(render)
          .catch(function (e) { message(e.message, "error"); });
      } catch (e) { message("JSON invalide : " + e.message, "error"); }
      return;
    }
    if (event.target.id === "c46-category") {
      event.preventDefault();
      var categoryId = document.getElementById("c46-cid").value.trim();
      var categoryName = document.getElementById("c46-cname").value.trim();
      var categoryEmoji = document.getElementById("c46-cemoji").value.trim();
      var categoryPosition = Number(document.getElementById("c46-cposition").value);
      if (!categoryId || !categoryName || !Number.isInteger(categoryPosition)) {
        message("Identifiant, nom et position entière obligatoires.", "error");
        return;
      }
      call("categories", "save", { id: categoryId, data: {
        id: categoryId, nom: categoryName, emoji: categoryEmoji, position: categoryPosition
      }}).then(loadAll).catch(function (e) { message(e.message, "error"); });
      return;
    }
    if (event.target.id !== "c46-product") return;
    event.preventDefault();
    var id = document.getElementById("c46-pid").value.trim();
    var name = document.getElementById("c46-pname").value.trim();
    var price = Number(document.getElementById("c46-price").value);
    var category = document.getElementById("c46-category").value.trim() || "divers";
    var description = document.getElementById("c46-description").value.trim();
    var existing = state.products.find(function (p) { return p.id === id; }) || null;
    var stock = existing && existing.stock && typeof existing.stock === "object" ? existing.stock : {};
    var contenu = existing && existing.contenu && typeof existing.contenu === "object" ? Object.assign({}, existing.contenu) : {};
    var options;
    try {
      options = JSON.parse(document.getElementById("c46-options").value || "[]");
      if (!Array.isArray(options)) throw new Error("Les variantes doivent former un tableau JSON.");
      if (options.length > 100) throw new Error("100 variantes maximum par produit.");
      var optionIds = Object.create(null);
      options.forEach(function (option, index) {
        var optionId = option && typeof option === "object" && !Array.isArray(option) ? String(option.id || "").trim() : "";
        var optionName = option && typeof option === "object" && !Array.isArray(option) ? String(option.nom || "").trim() : "";
        if (!optionId || optionId.length > 120 || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(optionId) ||
            !optionName || optionName.length > 100 || optionIds[optionId] ||
            !Number.isFinite(Number(option.prix)) || Number(option.prix) < 0 || Number(option.prix) > 10000000 ||
            Math.round(Number(option.prix) * 100) !== Number(option.prix) * 100) {
          throw new Error("Variante " + (index + 1) + " invalide : identifiant unique, nom et prix à 2 décimales maximum requis.");
        }
        optionIds[optionId] = true;
      });
      if (description.length > 5000) { message("La description est limitée à 5 000 caractères.", "error"); return; }
    } catch (e) { message("Variantes invalides : " + e.message, "error"); return; }
    if (!id || !name || !Number.isFinite(price) || price < 0 || price > 10000000 || Math.round(price * 100) !== price * 100) {
      message("Identifiant, nom et prix valide (2 décimales maximum) obligatoires.", "error");
      return;
    }
    contenu.description = description;
    contenu.options = options;
    var payload = { id: id, nom: name, prix: price, rayon: category, actif: existing ? existing.actif !== false : true, stock: stock, contenu: contenu };
    var pendingMedia = state.pendingProductMedia[id] || [];
    contenu.media_gallery = (Array.isArray(contenu.media_gallery) ? contenu.media_gallery : []).concat(pendingMedia);
    payload.contenu = contenu;
    call("products", "save", { id: id, data: payload })
      .then(function () { delete state.pendingProductMedia[id]; state.editingProductId = ""; return loadAll(); })
      .catch(function (e) { message(e.message, "error"); });
  });

  readSession();
  if (state.token) acceptPendingInvitations().then(loadAll).catch(function (error) {
    shell('<div class="c46-empty">Impossible de vérifier l’activation du compte ou de charger les données.</div>');
    message(error.message, "error");
  });
  else renderLogin("");
}());
