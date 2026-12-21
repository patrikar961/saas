/* SHOPTAVITRINE V282 — bloc « 🩺 État du site » du poste de pilotage.
   Dernière vérification automatique (toutes les 15 minutes) service par service, pannes en cours,
   journal des dernières 24 h et bouton « Vérifier maintenant ». Les données viennent de la fonction « surveillance »,
   réservée à l'administrateur (le serveur vérifie). */
(function () {
  "use strict";
  var cfg = window.CORNER69_ADMIN_CONFIG || {};
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function jeton() { return window.STVAdmin && window.STVAdmin.jeton ? window.STVAdmin.jeton() : ""; }
  function appel(action) {
    return fetch(String(cfg.supabaseUrl || "").replace(/\/+$/, "") + "/functions/v1/surveillance", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.publishableKey || "", Authorization: "Bearer " + jeton() },
      body: JSON.stringify({ action: action })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || "Surveillance indisponible."); return j; }); });
  }
  function heure(s) { var d = new Date(s); return isNaN(d) ? "" : d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
  function ilya(s) { var m = Math.round((Date.now() - new Date(s).getTime()) / 60000); return m < 1 ? "à l’instant" : m < 60 ? "il y a " + m + " min" : "il y a " + Math.round(m / 60) + " h"; }
  var NOMS = {};
  function afficher(etat, direct) {
    var z = $("survContenu"); if (!z) return;
    NOMS = etat.noms || NOMS;
    var j = etat.journal || [], dernier = direct ? { verif_le: new Date().toISOString(), ok: direct.tout_ok, resultats: direct.resultats } : j[0];
    if (!dernier) { z.innerHTML = '<p class="surv-vide">Aucune vérification pour l’instant : la première a lieu dans les 15 minutes, ou touchez « Vérifier maintenant ».</p>'; return; }
    var res = dernier.resultats || {}, cles = Object.keys(res);
    var enPanne = cles.filter(function (k) { return !res[k].ok; });
    var tete = '<p class="surv-resume ' + (enPanne.length ? "surv-resume--ko" : "surv-resume--ok") + '">' + (enPanne.length ? "⚠️ " + enPanne.length + " service" + (enPanne.length > 1 ? "s" : "") + " en difficulté" : "✅ Tout fonctionne") +
      ' <small>· vérifié ' + esc(ilya(dernier.verif_le)) + '</small></p>';
    var liste = '<ul class="surv-liste">' + cles.map(function (k) { var r = res[k];
      return '<li class="' + (r.ok ? "ok" : "ko") + '"><span>' + (r.ok ? "✅" : "❌") + ' ' + esc(NOMS[k] || k) + '</span><small>' + (r.ok ? esc(r.ms + " ms") : esc(r.detail || "en panne")) + '</small></li>'; }).join("") + '</ul>';
    var incidents = j.filter(function (x) { return !x.ok; });
    var hist = '<p class="surv-hist">Dernières 24 h : ' + j.length + ' vérification' + (j.length > 1 ? 's' : '') + ', ' + (incidents.length ? incidents.length + ' avec un problème (dernier à ' + esc(heure(incidents[0].verif_le)) + ')' : 'aucun problème') + '.</p>';
    z.innerHTML = tete + liste + hist;
  }
  function charger() { var z = $("survContenu"); if (!z) return; appel("etat").then(function (e) { afficher(e); }).catch(function (e) { z.innerHTML = '<p class="surv-vide">' + esc(e.message) + '</p>'; }); }
  function bloc() {
    if ($("surveillance")) return;
    var app = $("app"); if (!app) return;
    var s = document.createElement("section"); s.id = "surveillance"; s.className = "panel surveillance"; s.setAttribute("aria-label", "État du site");
    s.innerHTML = '<div class="surveillance__tete"><div><h2>🩺 État du site</h2><p>Vérifié automatiquement toutes les 15 minutes. En cas de panne, une alerte arrive sur les téléphones où « Être prévenu » est activé.</p></div>' +
      '<button type="button" id="survVerifier" class="secondary">Vérifier maintenant</button></div><div id="survContenu" aria-live="polite"><p class="surv-vide">Chargement…</p></div>';
    var avant = $("alertesAdmin") || app.querySelector(".toolbar");
    if (avant && avant.nextSibling) app.insertBefore(s, avant.nextSibling); else app.appendChild(s);
    $("survVerifier").addEventListener("click", function () {
      var b = this; b.disabled = true; b.textContent = "Vérification…";
      appel("verifier").then(function (r) { afficher({ journal: [] }, r); setTimeout(charger, 400); })
        .catch(function (e) { $("survContenu").innerHTML = '<p class="surv-vide">' + esc(e.message) + '</p>'; })
        .then(function () { b.disabled = false; b.textContent = "Vérifier maintenant"; });
    });
    charger();
    if (location.hash === "#surveillance") setTimeout(function () { s.scrollIntoView({ block: "start" }); }, 300);
  }
  function guetter() {
    var app = $("app"); if (!app) return;
    var voir = function () { if (!app.hidden) setTimeout(bloc, 0); };
    voir(); new MutationObserver(voir).observe(app, { attributes: true, attributeFilter: ["hidden"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", guetter); else guetter();
}());
