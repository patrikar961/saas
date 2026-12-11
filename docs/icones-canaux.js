/* SHOPTAVITRINE V182 — icônes des canaux (messagerie, SMS, téléphone, itinéraire).
   Icônes simples dessinées pour ShopTavitrine (pas les logos des marques), dans les couleurs de chaque service.
   Si des fichiers d'icônes officiels sont déposés plus tard, il suffira de remplacer le contenu de ce module. */
(function () {
  "use strict";
  function svg(chemin) { return '<svg class="stv-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + chemin + '</svg>'; }
  var I = {
    /* bulle de discussion */
    whatsapp: svg('<path fill="currentColor" d="M12 3C6.9 3 3 6.6 3 11.1c0 2.3 1 4.4 2.7 5.9L5 21l4.2-2c.9.2 1.8.3 2.8.3 5.1 0 9-3.6 9-8.2S17.1 3 12 3z"/><circle cx="8.5" cy="11.2" r="1.2" fill="var(--stv-ico-fond,#0d3d22)"/><circle cx="12" cy="11.2" r="1.2" fill="var(--stv-ico-fond,#0d3d22)"/><circle cx="15.5" cy="11.2" r="1.2" fill="var(--stv-ico-fond,#0d3d22)"/>'),
    /* flèche d'envoi */
    telegram: svg('<path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6l.01 6.5L15 12 3.41 13.9z"/>'),
    /* message texte */
    sms: svg('<path fill="currentColor" d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4.2 3.3c-.3.2-.8 0-.8-.4V17a2 2 0 0 1-1-1.7V6a2 2 0 0 1 2-2z"/><path fill="var(--stv-ico-fond,#1b1712)" d="M7 8.5h10v1.6H7zm0 3.2h7v1.6H7z"/>'),
    /* combiné */
    phone: svg('<path fill="currentColor" d="M6.6 3.5 9 3c.5-.1 1 .2 1.2.6l1.2 3c.2.5 0 1-.4 1.3L9.5 9.1a11 11 0 0 0 5.4 5.4l1.2-1.5c.3-.4.9-.6 1.3-.4l3 1.2c.5.2.7.7.6 1.2l-.5 2.4c-.1.6-.6 1-1.2 1C10.8 18.4 5.6 13.2 5.6 4.7c0-.6.4-1.1 1-1.2z"/>'),
    /* repère de carte */
    maps: svg('<path fill="currentColor" d="M12 2.5c-3.9 0-7 3-7 6.9 0 5 6 11.4 6.3 11.7.4.4 1 .4 1.4 0 .3-.3 6.3-6.7 6.3-11.7 0-3.9-3.1-6.9-7-6.9z"/><circle cx="12" cy="9.4" r="2.6" fill="var(--stv-ico-fond,#fff)"/>'),
    /* flèche de guidage */
    waze: svg('<path fill="currentColor" d="M12 2.8 20 20.2c.2.5-.3 1-.8.8L12 17.6 4.8 21c-.5.2-1-.3-.8-.8z"/>')
  };
  /* Couleur de chaque service (fond du bouton) et couleur du pictogramme. */
  var COULEURS = {
    whatsapp: ["#25D366", "#fff"], telegram: ["#229ED9", "#fff"], sms: ["#34C759", "#fff"],
    phone: ["#34C759", "#fff"], maps: ["#1A73E8", "#fff"], waze: ["#33CCFF", "#0b2a33"]
  };
  window.STVIcones = {
    svg: function (nom) { return I[nom] || ""; },
    /* Pastille ronde colorée contenant le pictogramme. */
    pastille: function (nom) {
      var c = COULEURS[nom] || ["#555", "#fff"];
      return '<span class="stv-ico-pastille" style="background:' + c[0] + ';color:' + c[1] + ';--stv-ico-fond:' + c[0] + '">' + (I[nom] || "") + '</span>';
    }
  };
  /* Styles communs, injectés une seule fois. */
  if (!document.getElementById("stv-icones-style")) {
    var st = document.createElement("style"); st.id = "stv-icones-style";
    st.textContent = ".stv-ico{width:1.15em;height:1.15em;display:block;flex:none}" +
      ".stv-ico-pastille{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;flex:none}.stv-ico-pastille .stv-ico{width:17px;height:17px}";
    (document.head || document.documentElement).appendChild(st);
  }
}());
