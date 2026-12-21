/* ShopTavitrine V289 — son de la boutique.
   Le commerçant dépose un son dans sa gestion (Réglages → Ma boutique → Son de la boutique) et règle :
   volume, durée, déclenchements (arrivée sur la boutique, ajout au panier, ouverture d'une fiche produit,
   commande validée), lecture en boucle (ambiance) et « une seule fois par visite ».
   Réglage : reglages.infos.son = { actif, url, path, nom, volume 0-100, duree (s, 0 = son entier), boucle,
             une_fois, fondu, declencheurs: ["arrivee", "panier", "fiche", "commande"] }.
   Règles pour le client :
   - les navigateurs interdisent le son avant un premier geste : le son d'arrivée attend le premier toucher ;
   - un bouton rond permet toujours de couper le son ; ce choix est retenu sur l'appareil ;
   - le son s'arrête quand le client quitte l'onglet, et l'ambiance reprend à son retour. */
(function () {
  "use strict";
  var DECLENCHEURS = ["arrivee", "panier", "fiche", "commande"];
  var CLE_COUPE = "stv.son.coupe", CLE_UNE_FOIS = "stv.son.joue.";
  var cfg = null, audio = null, minuterie = null, fonduEnCours = null, bouton = null, ambianceVoulue = false, attenteGeste = false;

  function nombre(v, min, max, def) { v = Number(v); return isFinite(v) ? Math.min(max, Math.max(min, v)) : def; }
  /* Réglage enregistré → réglage sûr (URL https du stockage ou URL locale de la démo, valeurs bornées). */
  function normaliser(s) {
    if (!s || typeof s !== "object" || s.actif !== true) return null;
    var url = String(s.url || "");
    if (!/^(https:\/\/[^\s"'<>]+|blob:[^\s"'<>]+|data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)$/i.test(url)) return null;
    var d = Array.isArray(s.declencheurs) ? s.declencheurs.filter(function (x) { return DECLENCHEURS.indexOf(x) >= 0; }) : [];
    if (!d.length) return null;
    return { url: url, nom: String(s.nom || "").slice(0, 120), volume: nombre(s.volume, 0, 100, 60), duree: nombre(s.duree, 0, 300, 0),
      boucle: s.boucle === true && d.indexOf("arrivee") >= 0, une_fois: s.une_fois === true, fondu: s.fondu !== false, declencheurs: d };
  }
  function coupe() { try { return localStorage.getItem(CLE_COUPE) === "1"; } catch (e) { return false; } }
  function lecteur() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = "auto";
    audio.setAttribute("playsinline", "");
    audio.src = cfg.url;
    return audio;
  }
  function arreter(avecFondu) {
    clearTimeout(minuterie); minuterie = null;
    if (!audio || audio.paused) { majBouton(); return; }
    if (!avecFondu || !cfg || !cfg.fondu) { audio.pause(); majBouton(); return; }
    clearInterval(fonduEnCours);
    var depart = audio.volume, pas = 0;
    fonduEnCours = setInterval(function () {
      pas++;
      audio.volume = Math.max(0, depart * (1 - pas / 10));
      if (pas >= 10) { clearInterval(fonduEnCours); fonduEnCours = null; audio.pause(); audio.volume = depart; majBouton(); }
    }, 60);
  }
  /* Joue le son depuis le début. Rejeté par le navigateur (pas encore de geste) : renvoie false. */
  function jouer(boucle) {
    if (!cfg || coupe()) return Promise.resolve(false);
    var a = lecteur();
    clearInterval(fonduEnCours); fonduEnCours = null;
    clearTimeout(minuterie);
    a.loop = !!boucle && cfg.duree === 0;
    a.volume = cfg.volume / 100;
    try { a.currentTime = 0; } catch (e) {}
    var p;
    try { p = a.play(); } catch (e) { return Promise.resolve(false); }
    return Promise.resolve(p).then(function () {
      if (cfg.duree > 0) minuterie = setTimeout(function () { arreter(true); }, cfg.duree * 1000);
      majBouton();
      return true;
    }, function () { majBouton(); return false; });
  }

  /* ---- Bouton « couper le son » (toujours proposé au client) ---- */
  function majBouton() {
    if (!bouton) return;
    var c = coupe(), joue = audio && !audio.paused;
    bouton.textContent = c ? "🔇" : "🔊";
    bouton.setAttribute("aria-pressed", String(c));
    bouton.setAttribute("aria-label", c ? "Remettre le son de la boutique" : "Couper le son de la boutique");
    bouton.title = bouton.getAttribute("aria-label");
    bouton.classList.toggle("stv-son-bouton--joue", !!joue);
  }
  function creerBouton() {
    if (bouton || !document.body) return;
    var st = document.createElement("style");
    st.textContent = ".stv-son-bouton{position:fixed;left:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:70;width:44px;height:44px;border-radius:50%;" +
      "border:1px solid rgba(255,255,255,.18);background:rgba(15,17,22,.78);color:#fff;font-size:19px;line-height:1;display:flex;align-items:center;justify-content:center;" +
      "box-shadow:0 6px 18px rgba(0,0,0,.35);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);cursor:pointer;padding:0}" +
      ".stv-son-bouton--joue{box-shadow:0 0 0 3px rgba(255,255,255,.22),0 6px 18px rgba(0,0,0,.35)}" +
      ".stv-son-bouton:focus-visible{outline:3px solid #fff;outline-offset:2px}";
    document.head.appendChild(st);
    bouton = document.createElement("button");
    bouton.type = "button"; bouton.className = "stv-son-bouton"; bouton.id = "stvSonBouton";
    bouton.addEventListener("click", function (e) {
      e.stopPropagation();
      var c = !coupe();
      try { localStorage.setItem(CLE_COUPE, c ? "1" : "0"); } catch (er) {}
      if (c) arreter(false);
      else if (ambianceVoulue) jouer(cfg.boucle);
      majBouton();
    });
    document.body.appendChild(bouton);
    majBouton();
  }

  /* ---- Son d'arrivée : au chargement si le navigateur le permet, sinon au premier geste du client ---- */
  function cleUneFois() { return CLE_UNE_FOIS + (location.search || "") ; }
  function dejaJoue() { try { return sessionStorage.getItem(cleUneFois()) === "1"; } catch (e) { return false; } }
  function noterJoue() { try { sessionStorage.setItem(cleUneFois(), "1"); } catch (e) {} }
  function surPremierGeste() {
    ["pointerdown", "keydown", "touchstart"].forEach(function (t) { document.removeEventListener(t, surPremierGeste, true); });
    attenteGeste = false;
    if (ambianceVoulue && !coupe()) jouer(cfg.boucle).then(function (ok) { if (ok) noterJoue(); });
  }
  function lancerArrivee() {
    if (cfg.declencheurs.indexOf("arrivee") < 0) return;
    if (cfg.une_fois && dejaJoue()) return;
    ambianceVoulue = true;
    jouer(cfg.boucle).then(function (ok) {
      if (ok) { noterJoue(); return; }
      if (attenteGeste) return;
      attenteGeste = true;
      ["pointerdown", "keydown", "touchstart"].forEach(function (t) { document.addEventListener(t, surPremierGeste, true); });
    });
  }
  /* Onglet quitté : silence. Retour : l'ambiance (son en boucle) reprend. */
  document.addEventListener("visibilitychange", function () {
    if (!audio) return;
    if (document.hidden) { if (!audio.paused) { audio.pause(); audio.dataset.reprendre = cfg && cfg.boucle ? "1" : ""; } majBouton(); return; }
    if (audio.dataset.reprendre === "1" && !coupe()) { audio.dataset.reprendre = ""; var p = audio.play(); if (p && p.catch) p.catch(function () {}); majBouton(); }
  });

  window.STVSonBoutique = {
    DECLENCHEURS: DECLENCHEURS,
    normaliser: normaliser,
    /* Appelé par la vitrine une fois les réglages connus (et à chaque nouvel enregistrement). */
    appliquer: function (brut) {
      var n = normaliser(brut);
      if (!n) { if (audio) arreter(false); cfg = null; if (bouton) bouton.hidden = true; return false; }
      var change = !cfg || cfg.url !== n.url;
      cfg = n;
      if (change && audio) { audio.pause(); audio = null; }
      creerBouton(); if (bouton) bouton.hidden = false;
      lancerArrivee();
      return true;
    },
    /* Événements de la vitrine : "panier", "fiche", "commande". L'ambiance en cours n'est pas coupée. */
    declencher: function (evenement) {
      if (!cfg || cfg.declencheurs.indexOf(evenement) < 0 || coupe()) return;
      if (cfg.boucle && audio && !audio.paused) return;
      jouer(false);
    },
    etat: function () { return { actif: !!cfg, joue: !!(audio && !audio.paused), coupe: coupe(), volume: audio ? audio.volume : null, boucle: audio ? audio.loop : null, attenteGeste: attenteGeste }; }
  };
}());
