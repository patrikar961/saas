/* SHOPTAVITRINE V181 — Espace commerçant sans lien de boutique.
   Le commerçant se connecte avec son e-mail ; on retrouve la ou les boutiques dont il est
   propriétaire, puis on ouvre sa console (gestion.html?boutique=…) déjà connectée.
   La session est rangée exactement comme la console la range : aucune deuxième connexion. */
(function () {
  "use strict";
  var cfg = window.CORNER69_TENANT_CONFIG || {};
  var SESSION_KEY = "corner69.central.owner.session";
  var api = String(cfg.centralUrl || "").replace(/\/+$/, "");
  var cle = cfg.centralPublishableKey || "";
  var cible = document.getElementById("gCorpsGestion") || document.body;
  document.title = "Espace commerçant — ShopTavitrine";
  Array.prototype.forEach.call(document.querySelectorAll(".liens--interne"), function (n) { n.hidden = true; });

  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function gestionDe(slug) { return "gestion.html?boutique=" + encodeURIComponent(slug); }

  var style = '<style>' +
    '.stv-cx{--bg:#090b12;--panel:#111522;--line:#283044;--ink:#f4f6fb;--muted:#aeb7c9;--accent:#b8ff45;--accent-ink:#10150a;' +
    'min-height:100vh;margin:0;display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;' +
    'background:radial-gradient(900px 500px at 85% -10%,rgba(184,255,69,.10),transparent 60%),var(--bg);color:var(--ink);' +
    'font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
    '.stv-cx *{box-sizing:border-box}.stv-cx-carte{width:100%;max-width:420px;background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:28px 22px;box-shadow:0 24px 60px rgba(0,0,0,.35)}' +
    '.stv-cx-marque{display:flex;align-items:center;gap:0;font-weight:800;font-size:18px;margin:0 0 22px;color:var(--ink);text-decoration:none}.stv-cx-marque span{color:var(--accent)}' +
    '.stv-cx h1{font-size:26px;line-height:1.15;margin:0 0 8px;letter-spacing:-.02em}.stv-cx p{color:var(--muted);margin:0 0 18px;line-height:1.5;font-size:15px}' +
    '.stv-cx label{display:block;font-weight:600;font-size:14px;margin:14px 0 6px}' +
    '.stv-cx input{width:100%;min-height:50px;border-radius:14px;border:1px solid var(--line);background:#0c0f18;color:var(--ink);padding:0 14px;font-size:16px}' +
    '.stv-cx input:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}' +
    '.stv-cx-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin-top:20px;border:0;border-radius:14px;background:var(--accent);color:var(--accent-ink);font-weight:800;font-size:16px;cursor:pointer;text-decoration:none}' +
    '.stv-cx-btn[disabled]{opacity:.6}.stv-cx-btn.sec{background:transparent;color:var(--ink);border:1px solid var(--line);margin-top:10px}' +
    '.stv-cx-lien{display:inline-block;margin-top:16px;color:var(--accent);font-size:14px;text-decoration:none;background:none;border:0;padding:0;cursor:pointer;font:inherit}' +
    '.stv-cx-msg{border-radius:12px;padding:11px 13px;font-size:14px;margin:0 0 14px;line-height:1.45}.stv-cx-msg.err{background:rgba(255,120,110,.12);color:#ffb4ac}.stv-cx-msg.ok{background:rgba(184,255,69,.12);color:#d8ff9c}' +
    '.stv-cx-liste{display:grid;gap:10px;margin-top:6px}.stv-cx-liste a{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px;border:1px solid var(--line);border-radius:14px;color:var(--ink);text-decoration:none;font-weight:700}' +
    '.stv-cx-liste a small{color:var(--muted);font-weight:500}.stv-cx-pied{margin-top:22px;padding-top:16px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}.stv-cx-pied a{color:var(--accent);text-decoration:none;font-weight:600}' +
    '</style>';

  function page(contenu) {
    cible.innerHTML = style + '<div class="stv-cx"><div class="stv-cx-carte"><a class="stv-cx-marque" href="lancer.html">Shop<span>Tavitrine</span></a>' + contenu + '</div></div>';
  }
  function messageFr(data, status) {
    var code = String((data && (data.error_code || data.code)) || "").toLowerCase();
    var brut = String((data && (data.msg || data.message || data.error_description)) || "").toLowerCase();
    if (code === "invalid_credentials" || brut.indexOf("invalid login") >= 0) return "E-mail ou mot de passe incorrect.";
    if (code === "email_not_confirmed" || brut.indexOf("not confirmed") >= 0) return "Votre adresse e-mail n’est pas encore confirmée. Ouvrez le message de confirmation reçu par e-mail.";
    if (status === 429 || brut.indexOf("rate limit") >= 0) return "Trop de tentatives. Patientez une minute avant de réessayer.";
    return "Connexion impossible. Vérifiez vos informations et réessayez.";
  }
  function mesBoutiques(token) {
    /* Les invitations en attente (boutique créée pour vous) sont activées avant la recherche. */
    return fetch(api + "/functions/v1/tenant-owner-accept", { method: "POST", headers: { apikey: cle, Authorization: "Bearer " + token } })
      .catch(function () {})
      .then(function () {
        return fetch(api + "/rest/v1/rpc/platform_mes_boutiques_v181", {
          method: "POST", headers: { apikey: cle, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}"
        });
      })
      .then(function (r) {
        if (!r.ok) throw new Error("Impossible de retrouver votre boutique pour le moment. Réessayez dans un instant.");
        return r.json();
      });
  }
  function choisir(boutiques, suffixe) {
    var ouvertes = (boutiques || []).filter(function (b) { return b && b.slug; });
    if (ouvertes.length === 1) { location.replace(gestionDe(ouvertes[0].slug) + (suffixe || "")); return; }
    if (!ouvertes.length) {
      page('<h1>Aucune boutique sur ce compte</h1><p>Ce compte n’est propriétaire d’aucune boutique pour l’instant.</p>' +
        '<a class="stv-cx-btn" href="inscription.html">Créer ma boutique</a>' +
        '<button type="button" class="stv-cx-btn sec" id="stv-cx-autre">Utiliser un autre compte</button>');
      document.getElementById("stv-cx-autre").addEventListener("click", function () { try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {} formulaire(""); });
      return;
    }
    page('<h1>Quelle boutique ?</h1><p>Votre compte gère plusieurs boutiques.</p><div class="stv-cx-liste">' +
      ouvertes.map(function (b) {
        return '<a href="' + esc(gestionDe(b.slug) + (suffixe || "")) + '">' + esc(b.nom || b.slug) + '<small>' + (b.statut === "active" ? "Ouvrir →" : "En préparation") + '</small></a>';
      }).join("") + '</div>');
  }
  function formulaire(erreur, info, email) {
    page('<h1>Espace commerçant</h1><p>Connectez-vous pour gérer votre boutique.</p>' +
      (erreur ? '<div class="stv-cx-msg err">' + esc(erreur) + '</div>' : '') +
      (info ? '<div class="stv-cx-msg ok">' + esc(info) + '</div>' : '') +
      '<form id="stv-cx-form"><label for="stv-cx-email">Adresse e-mail</label><input id="stv-cx-email" type="email" autocomplete="username" required value="' + esc(email || "") + '">' +
      '<label for="stv-cx-mdp">Mot de passe</label><input id="stv-cx-mdp" type="password" autocomplete="current-password" required>' +
      '<button class="stv-cx-btn" type="submit">Se connecter</button></form>' +
      '<button type="button" class="stv-cx-lien" id="stv-cx-oubli">Mot de passe oublié ?</button>' +
      '<div class="stv-cx-pied">Pas encore de boutique ? <a href="inscription.html">Essai gratuit de 14 jours</a></div>');
    document.getElementById("stv-cx-oubli").addEventListener("click", function () {
      var em = document.getElementById("stv-cx-email").value.trim();
      if (!em) { formulaire("Indiquez d’abord votre adresse e-mail, puis touchez « Mot de passe oublié ».", "", ""); return; }
      var retour = location.origin + location.pathname;
      fetch(api + "/auth/v1/recover?redirect_to=" + encodeURIComponent(retour), {
        method: "POST", headers: { apikey: cle, "Content-Type": "application/json" }, body: JSON.stringify({ email: em })
      }).then(function (r) {
        if (r.ok) formulaire("", "Si un compte existe pour cette adresse, un lien pour choisir un nouveau mot de passe vient d’être envoyé.", em);
        else r.json().catch(function () { return {}; }).then(function (d) { formulaire(messageFr(d, r.status), "", em); });
      }).catch(function () { formulaire("Connexion au service impossible. Vérifiez votre réseau.", "", em); });
    });
    document.getElementById("stv-cx-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var em = document.getElementById("stv-cx-email").value.trim(), mdp = document.getElementById("stv-cx-mdp").value;
      var bt = this.querySelector("button[type=submit]"); bt.disabled = true; bt.textContent = "Connexion…";
      fetch(api + "/auth/v1/token?grant_type=password", {
        method: "POST", headers: { apikey: cle, "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: mdp })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok || !d.access_token || !d.user) throw new Error(messageFr(d, r.status));
          try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: d.access_token, user: d.user })); } catch (e) {}
          return mesBoutiques(d.access_token);
        });
      }).then(function (liste) { choisir(liste, ""); })
        .catch(function (e) { formulaire(e.message, "", em); });
    });
  }

  if (!/^https:\/\//.test(api) || !cle) { formulaire("Le service de connexion n’est pas disponible pour le moment."); return; }
  var hash = location.hash || "";
  var jeton = /(?:^|[#&])access_token=([^&]+)/.exec(hash);
  if (/(?:^|[#&])error_code=/.test(hash)) {
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    formulaire("Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau avec « Mot de passe oublié ».");
  } else if (jeton) {
    /* Lien « nouveau mot de passe » ou invitation : on retrouve la boutique et la console prend le relais avec le même lien. */
    page('<h1>Un instant…</h1><p>Nous retrouvons votre boutique.</p>');
    mesBoutiques(decodeURIComponent(jeton[1])).then(function (liste) { choisir(liste, hash); })
      .catch(function (e) { formulaire(e.message); });
  } else {
    var deja = null;
    try { deja = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch (e) {}
    if (deja && deja.access_token) {
      page('<h1>Un instant…</h1><p>Nous ouvrons votre boutique.</p>');
      mesBoutiques(deja.access_token).then(function (liste) { choisir(liste, ""); })
        .catch(function () { try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {} formulaire(""); });
    } else formulaire("");
  }
}());
