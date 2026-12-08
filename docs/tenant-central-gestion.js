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
    categories: [],
    orders: [],
    settings: {},
    businessResource: "drivers",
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
  function productsView() {
    var rows = state.products.map(function (p) {
      return '<tr><td><strong>' + escapeHtml(p.nom) + '</strong><br><small>' + escapeHtml(p.id) + '</small></td>' +
        '<td>' + Number(p.prix || 0).toFixed(2).replace(".", ",") + ' €</td><td>' + (p.actif ? "Actif" : "Masqué") + '</td>' +
        '<td><button data-c46="toggle-product" data-id="' + escapeHtml(p.id) + '" data-active="' + (!p.actif) + '">' + (p.actif ? "Masquer" : "Activer") + '</button> ' +
        '<button data-c46="delete-product" data-id="' + escapeHtml(p.id) + '">Supprimer</button></td></tr>';
    }).join("");
    return '<div class="c46-grid"><div class="c46-card"><h2>Ajouter un produit</h2><form id="c46-product">' +
      '<label for="c46-pid">Identifiant (unique dans cette boutique)</label><input id="c46-pid" required maxlength="120" placeholder="ex. cafe-noisette">' +
      '<label for="c46-pname">Nom</label><input id="c46-pname" required maxlength="160">' +
      '<label for="c46-price">Prix (€)</label><input id="c46-price" type="number" min="0" step="0.01" required>' +
      '<label for="c46-category">Catégorie / rayon</label><input id="c46-category" maxlength="80" value="divers">' +
      '<div class="c46-actions"><button class="c46-primary" type="submit">Enregistrer le produit</button></div></form></div>' +
      '<div class="c46-card"><h2>Catalogue</h2><p>' + state.products.length + ' produit(s) dans cette boutique.</p><p class="c46-muted">Les modifications sont envoyées à l’API métier centrale.</p></div></div>' +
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
        '<td><select data-order-status="' + escapeHtml(o.id) + '">' +
        ["en_cours","confirmee","preparee","expediee","livree","annulee","archivee"].map(function (s) {
          return '<option value="' + s + '"' + (o.statut === s ? " selected" : "") + '>' + s + '</option>';
        }).join("") + '</select><button data-c46="save-status" data-id="' + escapeHtml(o.id) + '">Enregistrer</button></td></tr>';
    }).join("");
    return '<div class="c46-card"><h2>Commandes</h2><p class="c46-muted">Les 200 commandes les plus récentes de cette boutique.</p>' +
      '<div class="c46-table"><table><thead><tr><th>Référence</th><th>Client</th><th>Statut</th><th>Modifier</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4">Aucune commande.</td></tr>') + '</tbody></table></div></div>';
  }
  function settingsView() {
    return '<div class="c46-card"><h2>Réglages de la boutique</h2><p class="c46-muted">Document JSON associé exclusivement à cette boutique. Conservez les clés attendues par votre configuration métier.</p>' +
      '<label for="c46-settings">Données de réglage (JSON)</label><textarea id="c46-settings" spellcheck="false">' +
      escapeHtml(JSON.stringify(state.settings || {}, null, 2)) + '</textarea>' +
      '<div class="c46-actions"><button class="c46-primary" data-c46="save-settings">Enregistrer les réglages</button></div></div>';
  }
  function businessView() {
    var resources = ["drivers", "payments", "reviews", "referrals", "notifications"];
    var labels = { drivers: "Livreurs", payments: "Paiements", reviews: "Avis", referrals: "Parrainage", notifications: "Notifications" };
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
      state.tab === "business" ? businessView() : state.tab === "categories" ? categoriesView() : productsView();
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
    if (name === "delete-business") {
      if (!window.confirm("Supprimer cet enregistrement de cette boutique ?")) return;
      call(state.businessResource, "delete", { id: action.getAttribute("data-id") })
        .then(function () { return refreshCurrent(); }).then(render)
        .catch(function (e) { message(e.message, "error"); });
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
        call("settings", "save", { data: parsed }).then(loadAll).catch(function (e) { message(e.message, "error"); });
      } catch (e) { message("JSON invalide : " + e.message, "error"); }
    }
  });

  root.addEventListener("submit", function (event) {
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
    if (!id || !name || !Number.isFinite(price) || price < 0) {
      message("Identifiant, nom et prix valide obligatoires.", "error");
      return;
    }
    call("products", "save", { id: id, data: { id: id, nom: name, prix: price, rayon: category, actif: true } })
      .then(loadAll).catch(function (e) { message(e.message, "error"); });
  });

  readSession();
  if (state.token) acceptPendingInvitations().then(loadAll).catch(function (error) {
    shell('<div class="c46-empty">Impossible de vérifier l’activation du compte ou de charger les données.</div>');
    message(error.message, "error");
  });
  else renderLogin("");
}());
