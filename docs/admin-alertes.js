/* SHOPTAVITRINE V281 — l'administrateur est prévenu sur son téléphone à chaque nouvelle inscription.
   Bloc ajouté en haut du poste de pilotage (après connexion). Utilise les notifications du site (notif-push.js),
   avec la session de l'administrateur ; le serveur vérifie qu'il s'agit bien d'un administrateur. */
(function () {
  "use strict";
  var a = window.CORNER69_ADMIN_CONFIG || {};
  /* notif-push.js lit cette configuration (même projet que l'administration). */
  window.CORNER69_TENANT_CONFIG = Object.assign({}, window.CORNER69_TENANT_CONFIG || {}, { centralUrl: a.supabaseUrl, centralPublishableKey: a.publishableKey });
  function $(id) { return document.getElementById(id); }
  function dire(t, ok) { var m = $("alertesMsg"); if (m) { m.textContent = t; m.setAttribute("data-ok", ok ? "1" : "0"); } }
  function jeton() { return window.STVAdmin && window.STVAdmin.jeton ? window.STVAdmin.jeton() : ""; }
  function majEtat() {
    var P = window.STVPush, e = $("alertesEtat"), b = $("alertesActiver"), t = $("alertesTester");
    if (!P || !e) return;
    P.etat().then(function (s) {
      var txt = { actif: "✅ Actives sur ce téléphone", inactif: "Pas encore activées sur ce téléphone", refuse: "Bloquées dans les réglages du téléphone",
        "ios-installer": "Sur iPhone : ajoutez d'abord cette page à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-la depuis l'icône.",
        indisponible: "Ce navigateur ne permet pas les notifications." }[s] || "";
      e.textContent = txt; b.textContent = s === "actif" ? "Réactiver" : "Activer"; t.hidden = s !== "actif";
      b.disabled = s === "indisponible" || s === "ios-installer";
    });
  }
  function bloc() {
    if ($("alertesAdmin")) return;
    var app = $("app"); if (!app) return;
    var s = document.createElement("section");
    s.id = "alertesAdmin"; s.className = "panel alertes-admin"; s.setAttribute("aria-label", "Alertes d'inscription");
    s.innerHTML = '<div class="alertes-admin__tete"><div><h2>🔔 Être prévenu des inscriptions</h2><p>Une notification sur ce téléphone dès qu\u2019un commerçant s\u2019inscrit (nom, offre, e-mail), pour l\u2019encaisser sans attendre.</p>' +
      '<p id="alertesEtat" class="alertes-admin__etat"></p></div><div class="alertes-admin__btns"><button type="button" id="alertesActiver">Activer</button>' +
      '<button type="button" id="alertesTester" class="secondary" hidden>Envoyer un essai</button></div></div><p id="alertesMsg" class="alertes-admin__msg" role="status" aria-live="polite"></p>';
    var apres = app.querySelector(".toolbar");
    if (apres && apres.nextSibling) app.insertBefore(s, apres.nextSibling); else app.insertBefore(s, app.firstChild);
    $("alertesActiver").addEventListener("click", function () {
      var b = this; b.disabled = true; dire("Activation…", true);
      window.STVPush.activerAdmin(jeton()).then(function () { dire("C\u2019est activé : vous serez prévenu ici à chaque inscription.", true); })
        .catch(function (e) { dire((e && e.message) || "Activation impossible.", false); })
        .then(function () { b.disabled = false; majEtat(); });
    });
    $("alertesTester").addEventListener("click", function () {
      var b = this; b.disabled = true;
      window.STVPush.testerAdmin(jeton()).then(function (r) { dire(r.envoyes ? "Essai envoyé : regardez vos notifications." : "Aucun téléphone n\u2019a répondu : réactivez les alertes.", !!r.envoyes); })
        .catch(function (e) { dire((e && e.message) || "Essai impossible.", false); }).then(function () { b.disabled = false; });
    });
    majEtat();
  }
  /* Le poste de pilotage apparaît après la connexion : on attend qu'il soit visible. */
  function guetter() {
    var app = $("app");
    if (!app) return;
    var voir = function () { if (!app.hidden) bloc(); };
    voir();
    new MutationObserver(voir).observe(app, { attributes: true, attributeFilter: ["hidden"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", guetter); else guetter();
}());
