/* ShopTavitrine V253 — protection légère des images et vidéos de la vitrine.
   Empêche les gestes qui proposent d'enregistrer ou d'ouvrir une image : appui long (iPhone), clic droit,
   glisser-déposer, bouton « Télécharger » des vidéos. C'est un frein, pas un verrou : une capture d'écran
   ou les outils du navigateur restent possibles, comme pour tout site qui affiche des images. */
(function () {
  "use strict";
  var MEDIA = "img,video,picture,canvas";
  function surMedia(t) { return !!(t && t.closest && t.closest(MEDIA)); }
  function marquer(racine) {
    if (!racine || !racine.querySelectorAll) return;
    var l = racine.querySelectorAll("img,video");
    for (var i = 0; i < l.length; i++) {
      var e = l[i];
      if (e.tagName === "IMG") { e.draggable = false; e.setAttribute("draggable", "false"); }
      else { e.setAttribute("controlsList", "nodownload noplaybackrate"); e.setAttribute("disablePictureInPicture", ""); e.setAttribute("disableRemotePlayback", ""); }
    }
  }
  document.addEventListener("contextmenu", function (e) { if (surMedia(e.target)) e.preventDefault(); }, true);
  document.addEventListener("dragstart", function (e) { if (surMedia(e.target)) e.preventDefault(); }, true);
  /* Chrome et Safari sur iPhone : l'appui long ne doit pas viser l'image (le menu « Enregistrer l'image » vient de là). */
  document.documentElement.setAttribute("data-protege", "1");
  marquer(document);
  try {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
        var n = ms[i].addedNodes[j];
        if (n.nodeType !== 1) continue;
        if (n.tagName === "IMG" || n.tagName === "VIDEO") marquer({ querySelectorAll: function () { return [n]; } });
        else marquer(n);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}
})();
