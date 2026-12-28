/* ShopTavitrine V236 — amorce du thème (chargée dans <head>, avant le premier affichage).
   Problème corrigé : la vitrine d'une boutique réelle montrait d'abord une palette provisoire
   (celle du secteur, « Nuit café »), puis les vraies couleurs du commerçant une fois les réglages reçus.
   Principe : les couleurs RÉELLES de la boutique (celles de la visite précédente) sont posées ici,
   avant même le premier tracé ; le résolveur de boutique peut les corriger dès qu'il répond
   (thème publié), sans palette intermédiaire. Aucune couleur n'est imposée : tout vient du commerçant.
   - Mémoire : localStorage « stv.theme.<boutique> » (instantané des variables --c-*, thème, fond du préchargeur).
   - Aucune mémoire (toute première visite) : on ne pose rien, les valeurs CSS neutres restent. */
(function () {
  "use strict";
  var racine = document.documentElement;
  var SUR_NOM = /^--c-[a-z0-9-]{1,40}$/;
  var SUR_VAL = /^[#a-z0-9 ,.%()'"\/_-]{1,200}$/i;
  var HEX = /^#[0-9a-f]{6}$/i;

  function cle() {
    var slug = "";
    try { slug = (new URLSearchParams(location.search).get("boutique") || "").trim().toLowerCase(); } catch (e) {}
    return "stv.theme." + (slug || ("host:" + String(location.hostname || "").toLowerCase()));
  }
  function lire() { try { return JSON.parse(localStorage.getItem(cle()) || "null"); } catch (e) { return null; } }
  function ecrire(v) { try { localStorage.setItem(cle(), JSON.stringify(v)); } catch (e) {} }

  function claire(hex) {
    if (!HEX.test(hex || "")) return null;
    var n = parseInt(hex.slice(1), 16);
    return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 148;
  }
  /* Pose l'instantané mémorisé : variables, thème, schéma clair/sombre, barre d'état, fond du préchargeur. */
  function poser(m) {
    if (!m || typeof m !== "object") return false;
    var vars = m.vars && typeof m.vars === "object" ? m.vars : {}, n = 0;
    Object.keys(vars).forEach(function (k) {
      if (SUR_NOM.test(k) && typeof vars[k] === "string" && SUR_VAL.test(vars[k])) { racine.style.setProperty(k, vars[k]); n++; }
    });
    if (!n) return false;
    if (typeof m.theme === "string" && /^[a-z0-9-]{1,40}$/.test(m.theme)) racine.setAttribute("data-theme", m.theme);
    /* V284 : le modèle de vitrine (ex. Streetwear, qui impose ses propres couleurs) est posé lui aussi dès le premier
       tracé ; sinon l'écran de chargement montrait d'abord les couleurs du studio (fond clair), puis passait au noir. */
    if (typeof m.tpl === "string" && /^c69-\d{2,3}$/.test(m.tpl) && !racine.getAttribute("data-template-id")) {
      racine.setAttribute("data-template-id", m.tpl);
      if (typeof m.tplStyle === "string" && /^[a-z0-9-]{1,30}$/.test(m.tplStyle)) racine.setAttribute("data-template-style", m.tplStyle);
    }
    var cl = claire(vars["--c-fond"]);
    if (cl !== null) racine.style.colorScheme = cl ? "light" : "dark";
    var mc = document.querySelector('meta[name="theme-color"]');
    if (mc && HEX.test(vars["--c-fond"] || "")) mc.setAttribute("content", vars["--c-fond"]);
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs && cl !== null) cs.setAttribute("content", cl ? "light" : "dark");
    return true;
  }
  /* Fond du préchargeur du commerçant, connu dès le premier tracé : lu dans la mémoire de prechargeur.js
     (même clé), posé sur la variable que lit .charge-ecran. */
  function poserFondPrechargeur() {
    try {
      var k = cle().replace(/^stv\.theme\./, "stv.prechargeur.");
      var m = JSON.parse(localStorage.getItem(k) || "null");
      if (m && m.cfg && m.cfg.actif === true && HEX.test(m.cfg.fond || "")) racine.style.setProperty("--pl-fond", m.cfg.fond);
    } catch (e) {}
  }
  /* Instantané de ce qui est réellement affiché (palette + studio visuel), pour la visite suivante. */
  function memoriser() {
    var vars = {}, s = racine.style;
    for (var i = 0; i < s.length; i++) {
      var k = s[i];
      if (SUR_NOM.test(k)) { var v = s.getPropertyValue(k).trim(); if (v && SUR_VAL.test(v)) vars[k] = v; }
    }
    if (!vars["--c-fond"]) return;
    var tpl = racine.getAttribute("data-template-id") || "";
    ecrire({ theme: racine.getAttribute("data-theme") || "", vars: vars,
      tpl: /^c69-\d{2,3}$/.test(tpl) ? tpl : "", tplStyle: racine.getAttribute("data-template-style") || "" });
  }

  /* Toute première visite d'une boutique (aucune mémoire) : on ne montre RIEN tant que les vraies couleurs
     ne sont pas connues (réponse du résolveur ou des réglages), au lieu d'afficher des couleurs neutres
     qui changeraient aussitôt. Sécurité : l'affichage est libéré après 4 s dans tous les cas. */
  function liberer() { racine.removeAttribute("data-attente"); }

  var memo = lire();
  if (memo) poser(memo);
  poserFondPrechargeur();
  var enLocal = false, avecBoutique = false;
  try { var q = new URLSearchParams(location.search); enLocal = q.get("mode") === "local" || q.get("local") === "1"; avecBoutique = !!(q.get("boutique") || "").trim(); } catch (e) {}
  if (!memo && avecBoutique && !enLocal) { racine.setAttribute("data-attente", "1"); setTimeout(liberer, 4000); }

  window.STVAmorce = { poser: poser, memoriser: function () { memoriser(); liberer(); }, liberer: liberer, avait: !!memo };
}());
