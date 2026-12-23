/* V305 : une seule adresse pour le site — https://shoptavitrine.com.
   Ouvert depuis « www.shoptavitrine.com » ou en « http:// », le navigateur n'était pas reconnu par le serveur
   (inscription, connexion, commandes refusées). On renvoie aussitôt vers la bonne adresse, page et paramètres gardés. */
(function () {
  try {
    var h = location.hostname;
    if ((h === "www.shoptavitrine.com" || h === "shoptavitrine.com") && (h !== "shoptavitrine.com" || location.protocol !== "https:")) {
      location.replace("https://shoptavitrine.com" + location.pathname + location.search + location.hash);
    }
  } catch (e) {}
})();
