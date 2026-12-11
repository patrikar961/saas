/* ShopTavitrine V178 — information sur les cookies et la confidentialité.
   Le site n'utilise ni cookie publicitaire ni mesure d'audience : seulement le stockage nécessaire
   (panier, coordonnées pour la prochaine commande, connexion). Aucun consentement n'est donc requis ;
   ce bandeau informe, une seule fois, et renvoie vers la politique de confidentialité.
   Usage : <script src="info-cookies.js" data-lien="confidentialite.html"></script>
   (data-legal="confidentialite" : lien interne de la vitrine vers sa page Confidentialité). */
(function () {
  "use strict";
  var CLE = "stv.info-cookies.vu";
  var script = document.currentScript;
  try { if (localStorage.getItem(CLE)) return; } catch (e) { /* stockage bloqué : on affiche quand même */ }
  function afficher() {
    if (document.getElementById("stvInfoCookies")) return;
    var lien = (script && script.getAttribute("data-lien")) || "confidentialite.html";
    var interne = script && script.getAttribute("data-legal");
    var b = document.createElement("div");
    b.id = "stvInfoCookies";
    b.setAttribute("role", "region");
    b.setAttribute("aria-label", "Information sur les cookies");
    b.innerHTML = '<span aria-hidden="true">🍪</span><p>Aucun cookie publicitaire ni de suivi : seulement le nécessaire au site. ' +
      (interne
        ? '<a href="#/legal" data-aller="legal" data-legal="' + interne + '">En savoir plus</a>'
        : '<a href="' + lien + '">En savoir plus</a>') +
      '</p><button type="button" aria-label="Fermer ce message">✕</button>';
    var st = document.createElement("style");
    st.textContent = "#stvInfoCookies{display:flex;align-items:center;gap:8px;margin:0;padding:7px 10px 7px 14px;font:13px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;" +
      "background:#14181f;color:#e9edf2;border-bottom:1px solid #2a3240}#stvInfoCookies p{margin:0;flex:1}#stvInfoCookies a{color:inherit;text-decoration:underline;font-weight:600}" +
      "#stvInfoCookies button{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:#e9edf2;font-size:16px;cursor:pointer}";
    document.head.appendChild(st);
    document.body.insertBefore(b, document.body.firstChild);
    b.querySelector("button").addEventListener("click", function () {
      try { localStorage.setItem(CLE, "1"); } catch (e) {}
      b.remove();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", afficher); else afficher();
})();
