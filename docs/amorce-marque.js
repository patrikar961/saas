/* ShopTavitrine V283 — en-tête de la vitrine sans « ShopTavitrine » au démarrage.
   Avant : le nom de la plateforme s'affichait une fraction de seconde (en-tête et onglet), puis celui de la boutique.
   Maintenant, sur la vitrine d'une boutique : l'onglet prend tout de suite le nom retenu à la visite précédente
   (sinon il reste vide), et le nom en en-tête reste invisible jusqu'à ce que la boutique soit chargée (app.js).
   Sécurité : au bout de 8 s, l'en-tête réapparaît quoi qu'il arrive. Sur la plateforme elle-même, rien ne change. */
(function () {
  "use strict";
  var racine = document.documentElement, slug = "", hote = String(location.hostname || "").toLowerCase();
  try { slug = (new URLSearchParams(location.search).get("boutique") || "").trim().toLowerCase(); } catch (e) {}
  var plateforme = /^(www\.)?shoptavitrine\.(com|fr)$|^localhost$|^127\.0\.0\.1$|\.github\.io$/.test(hote);
  if (!slug && plateforme) return;
  var cle = "stv.nom." + (slug || ("host:" + hote)), nom = "";
  try { nom = localStorage.getItem(cle) || ""; } catch (e) {}
  window.STVMarqueAttente = { cle: cle };
  document.title = nom ? nom : "\u200e";
  racine.setAttribute("data-marque-attente", "1");
  var st = document.createElement("style");
  st.textContent = "html[data-marque-attente] #marqueNom,html[data-marque-attente] #marqueTag{visibility:hidden}";
  (document.head || racine).appendChild(st);
  setTimeout(function () { racine.removeAttribute("data-marque-attente"); }, 8000);
}());
