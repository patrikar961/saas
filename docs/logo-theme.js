/* ShopTavitrine V252 — logo de la boutique : fond de page et couleurs du site tirées du logo.
   Deux options, réglées par chaque commerçant dans Réglages → Préchargeur, désactivées par défaut :
     infos.logo_fond   le logo est posé en filigrane derrière la boutique
     infos.theme_logo  les couleurs du site s'adaptent aux couleurs du logo (le choix clair/sombre de la palette est conservé)
   Aucune donnée nouvelle côté serveur : les deux interrupteurs vivent dans « infos », déjà enregistré et publié.
   Le logo est celui déposé dans le Préchargeur. Si l'image ne peut pas être lue, rien ne change. */
(function () {
  "use strict";
  var RACINE = document.documentElement;
  var HTTPS = /^https:\/\/[a-z0-9.-]+\/[^\s"'<>]{1,500}$/i;
  var ETAT = { fond: false, theme: false, banniere: false, url: "", palette: null, enCours: "" };
  var APPLIQUER_ORIGINE = null;

  /* ---------- Logo de la boutique ---------- */
  function urlLogo() {
    var T = window.CORNER69_TENANT;
    var u = T && !T.localDemo && ((T.logo && T.logo.url) || (T.prechargeur && T.prechargeur.image && T.prechargeur.image.url));
    return typeof u === "string" && HTTPS.test(u) ? u : "";
  }

  /* ---------- Logo en arrière-plan ---------- */
  function poserFond() {
    var el = document.getElementById("stv-logo-fond");
    if (!ETAT.fond || !ETAT.url) {
      if (el) el.parentNode.removeChild(el);
      RACINE.removeAttribute("data-logo-fond");
      return;
    }
    if (!el) {
      el = document.createElement("div");
      el.id = "stv-logo-fond";
      el.setAttribute("aria-hidden", "true");
      document.body.insertBefore(el, document.body.firstChild);
    }
    el.style.backgroundImage = 'url("' + ETAT.url.replace(/"/g, "%22") + '")';
    RACINE.setAttribute("data-logo-fond", "1");
  }

  /* ---------- Mini bannière avec logo, en tête de la carte d'accueil ---------- */
  function poserBanniere(reglages) {
    var hero = document.querySelector(".heros");
    var el = document.getElementById("stv-banniere");
    if (!hero || !ETAT.banniere || !ETAT.url) {
      if (el) el.parentNode.removeChild(el);
      RACINE.removeAttribute("data-banniere-logo");
      return;
    }
    var r = reglages && typeof reglages === "object" ? reglages : {};
    var T = window.CORNER69_TENANT || {};
    var nom = String(r.nom || T.nom || "").trim().slice(0, 60);
    var slogan = String(r.slogan || "").trim().slice(0, 80);
    if (!el) {
      el = document.createElement("div");
      el.id = "stv-banniere"; el.className = "heros-banniere";
      el.innerHTML = '<span class="hb-logo" aria-hidden="true"></span><span class="hb-txt"><b></b><small></small></span>';
      hero.insertBefore(el, hero.firstChild);
    }
    var u = 'url("' + ETAT.url.replace(/"/g, "%22") + '")';
    el.style.setProperty("--hb-img", u);
    el.querySelector("b").textContent = nom;
    el.querySelector("small").textContent = slogan;
    el.querySelector("small").hidden = !slogan;
    RACINE.setAttribute("data-banniere-logo", "1");
  }

  /* ---------- Couleurs tirées du logo ---------- */
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function hsl(h, s, l, a) {
    h = ((h % 360) + 360) % 360;
    return a === undefined ? "hsl(" + Math.round(h) + "," + Math.round(s * 100) + "%," + Math.round(l * 100) + "%)"
      : "hsla(" + Math.round(h) + "," + Math.round(s * 100) + "%," + Math.round(l * 100) + "%," + a + ")";
  }
  /* Les variables --c-* sont lues par d'autres modules sous forme de #rrggbb : on convertit. */
  function hex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var a = s * Math.min(l, 1 - l);
    function f(n) { var k = (n + h / 30) % 12, c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return ("0" + Math.round(c * 255).toString(16)).slice(-2); }
    return "#" + f(0) + f(8) + f(4);
  }
  function luminance(hx) {
    var n = parseInt(hx.slice(1), 16);
    return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  }

  /* Couleur dominante : les pixels vifs comptent plus que les pixels ternes ; blanc, noir et transparent sont ignorés. */
  function dominante(img) {
    var N = 48, c = document.createElement("canvas");
    c.width = c.height = N;
    var x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, N, N);
    var d = x.getImageData(0, 0, N, N).data, vx = 0, vy = 0, poids = 0, sS = 0, lS = 0, n = 0, gris = 0, grisN = 0;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue;
      var p = rgb2hsl(d[i], d[i + 1], d[i + 2]), h = p[0], s = p[1], l = p[2];
      if (l < 0.1 || l > 0.93) continue;
      if (s < 0.2) { gris += l; grisN++; continue; }
      var w = s * (1 - Math.abs(2 * l - 1)) + 0.001;
      vx += Math.cos(h * Math.PI / 180) * w; vy += Math.sin(h * Math.PI / 180) * w;
      poids += w; sS += s * w; lS += l * w; n++;
    }
    if (n < 12 || poids < 1) return { neutre: true, l: grisN ? gris / grisN : 0.5 };
    var h2 = Math.atan2(vy, vx) * 180 / Math.PI;
    return { neutre: false, h: (h2 + 360) % 360, s: sS / poids, l: lS / poids };
  }

  function construire(dom, clair) {
    var p;
    if (dom.neutre) {
      /* Logo noir, blanc ou gris : palette neutre, sans teinte inventée. */
      p = clair
        ? { fond: "#f4f4f4", carte: "#ffffff", carte2: "#ececec", texte: "#141414", doux: "#5f5f5f", accent: "#2b2b2b", aTexte: "#ffffff", degrade: "#555555", lueur: "rgba(0,0,0,.12)" }
        : { fond: "#0c0c0c", carte: "#161616", carte2: "#202020", texte: "#f7f7f7", doux: "#a8a8a8", accent: "#e8e8e8", aTexte: "#111111", degrade: "#ffffff", lueur: "rgba(255,255,255,.16)" };
      return p;
    }
    var h = dom.h;
    if (clair) {
      var lc = clamp(dom.l, 0.36, 0.46), ac = hex(h, clamp(dom.s, 0.5, 0.9), lc);
      /* Jaune, vert clair… : sur fond clair l'accent doit rester lisible (prix, liens). */
      while (luminance(ac) > 135 && lc > 0.2) { lc -= 0.03; ac = hex(h, clamp(dom.s, 0.5, 0.9), lc); }
      p = { fond: hex(h, 0.35, 0.96), carte: "#ffffff", carte2: hex(h, 0.3, 0.92), texte: hex(h, 0.35, 0.1), doux: hex(h, 0.15, 0.38),
        accent: ac, aTexte: luminance(ac) > 150 ? hex(h, 0.4, 0.08) : "#ffffff", degrade: hex(h, clamp(dom.s, 0.5, 0.9), 0.55), lueur: hsl(h, 0.7, 0.4, 0.16) };
    } else {
      var ac2 = hex(h, clamp(dom.s, 0.55, 0.95), clamp(dom.l, 0.5, 0.62));
      p = { fond: hex(h, clamp(dom.s * 0.5, 0.2, 0.4), 0.05), carte: hex(h, clamp(dom.s * 0.45, 0.18, 0.35), 0.09), carte2: hex(h, clamp(dom.s * 0.4, 0.16, 0.3), 0.13),
        texte: hex(h, 0.3, 0.97), doux: hex(h, 0.15, 0.72), accent: ac2, aTexte: luminance(ac2) > 150 ? hex(h, 0.45, 0.07) : "#ffffff",
        degrade: hex(h, clamp(dom.s, 0.55, 0.95), 0.68), lueur: hsl(h, 0.8, 0.55, 0.2) };
    }
    return p;
  }

  /* V301 : certains modèles (Streetwear, Néon, Signature…) imposent leurs couleurs avec « !important » et lisent aussi
     les variables --c-pm-* : les couleurs du logo sont donc posées en « important » et recopiées dans --c-pm-*,
     sinon le réglage « couleurs du logo » restait sans effet sur ces modèles. */
  var VARS_LOGO = ["--c-fond", "--c-carte", "--c-carte2", "--c-texte", "--c-doux", "--c-accent", "--c-accent-texte", "--c-degrade", "--c-lueur",
    "--c-pm-fond", "--c-pm-fond2", "--c-pm-carte", "--c-pm-carte2", "--c-pm-accent", "--c-pm-accent2", "--c-pm-accent-texte"];
  function poserPalette(p) {
    var s = RACINE.style, I = "important";
    s.setProperty("--c-fond", p.fond, I); s.setProperty("--c-carte", p.carte, I); s.setProperty("--c-carte2", p.carte2, I);
    s.setProperty("--c-texte", p.texte, I); s.setProperty("--c-doux", p.doux, I); s.setProperty("--c-accent", p.accent, I);
    s.setProperty("--c-accent-texte", p.aTexte, I); s.setProperty("--c-degrade", p.degrade, I); s.setProperty("--c-lueur", p.lueur, I);
    s.setProperty("--c-pm-fond", p.fond, I); s.setProperty("--c-pm-fond2", p.carte, I); s.setProperty("--c-pm-carte", p.carte, I);
    s.setProperty("--c-pm-carte2", p.carte2, I); s.setProperty("--c-pm-accent", p.accent, I); s.setProperty("--c-pm-accent2", p.degrade, I);
    s.setProperty("--c-pm-accent-texte", p.aTexte, I);
    var mc = document.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute("content", p.fond);
    var cl = luminance(p.fond) > 148;
    RACINE.style.colorScheme = cl ? "light" : "dark";
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute("content", cl ? "light" : "dark");
    RACINE.setAttribute("data-theme-logo", "1");
  }

  var CLE = function (u, clair) { return "stv.logotheme.v1." + (clair ? "c:" : "s:") + u; };
  function lireCache(u, clair) { try { var v = JSON.parse(localStorage.getItem(CLE(u, clair)) || "null"); return v && /^#[0-9a-f]{6}$/i.test(v.fond || "") ? v : null; } catch (e) { return null; } }
  function ecrireCache(u, clair, p) { try { localStorage.setItem(CLE(u, clair), JSON.stringify(p)); } catch (e) {} }

  /* Le mode clair/sombre vient de la palette choisie par le commerçant (avant adaptation) : on le garde. */
  var MODE_CLAIR = null;
  function modeClair() {
    /* V301 : Streetwear et Néon sont des modèles sombres : la palette tirée du logo reste sombre. */
    var tid = RACINE.getAttribute("data-template-id") || "";
    var sty = RACINE.getAttribute("data-template-style");
    if (tid === "c69-51" || sty === "neon" || sty === "minuit" || sty === "enseigne-noir" || /^c69-(6[1-9]|70|8[1-9]|90|10[1-9]|110)$/.test(tid)) return false;
    if (sty === "lumiere" || sty === "enseigne" || /^c69-(7[1-9]|80|9[1-9]|100)$/.test(tid)) return true; /* V306-V307 : modèles clairs */
    if (MODE_CLAIR !== null) return MODE_CLAIR;
    var f = (getComputedStyle(RACINE).getPropertyValue("--c-fond") || "").trim();
    return /^#[0-9a-f]{6}$/i.test(f) ? luminance(f) > 148 : false;
  }

  function appliquerTheme() {
    if (!ETAT.theme || !ETAT.url) { ETAT.palette = null; return; }
    var clair = modeClair();
    var memo = lireCache(ETAT.url, clair);
    if (memo) { ETAT.palette = memo; poserPalette(memo); memoriser(); return; }
    if (ETAT.enCours === ETAT.url + clair) return;
    ETAT.enCours = ETAT.url + clair;
    var u = ETAT.url, img = new Image();
    img.crossOrigin = "anonymous"; img.referrerPolicy = "no-referrer";
    img.onload = function () {
      try {
        if (!ETAT.theme || ETAT.url !== u) return;
        var p = construire(dominante(img), clair);
        ecrireCache(u, clair, p);
        ETAT.palette = p; poserPalette(p); memoriser();
      } catch (e) { /* image non lisible (CORS) : les couleurs du commerçant restent */ }
    };
    img.onerror = function () {};
    img.src = u;
  }
  function memoriser() { if (window.STVAmorce) { try { window.STVAmorce.memoriser(); } catch (e) {} } }

  /* Retour aux couleurs choisies par le commerçant quand l'option est coupée. */
  function retirerTheme() {
    if (!RACINE.hasAttribute("data-theme-logo")) return;
    RACINE.removeAttribute("data-theme-logo");
    VARS_LOGO.forEach(function (k) { RACINE.style.removeProperty(k); });
    var nom = RACINE.getAttribute("data-theme");
    if (APPLIQUER_ORIGINE && nom) { try { APPLIQUER_ORIGINE(nom); } catch (e) {} }
  }

  /* Corner69Theme.appliquer est rappelé à plusieurs moments (résolveur, réglages) : on repose le thème du logo par-dessus. */
  function envelopper() {
    var T = window.Corner69Theme;
    if (!T || T.__logo || typeof T.appliquer !== "function") return;
    APPLIQUER_ORIGINE = T.appliquer;
    T.appliquer = function (nom) {
      var r = APPLIQUER_ORIGINE.apply(this, arguments);
      MODE_CLAIR = null;
      try {
        var p = T.palettes && T.palettes[nom];
        if (p && /^#[0-9a-f]{6}$/i.test(p.fond)) MODE_CLAIR = luminance(p.fond) > 148;
      } catch (e) {}
      if (ETAT.theme && ETAT.url) appliquerTheme();
      return r;
    };
    T.__logo = true;
  }

  /* Point d'entrée : appelé avec les réglages de la boutique (infos.logo_fond, infos.theme_logo). */
  function definir(infos, reglages) {
    envelopper();
    infos = infos && typeof infos === "object" ? infos : {};
    var u = urlLogo();
    ETAT.url = u;
    ETAT.fond = infos.logo_fond === true && !!u;
    var avant = ETAT.theme;
    ETAT.theme = infos.theme_logo === true && !!u;
    ETAT.banniere = infos.banniere_logo === true && !!u;
    if (document.body) poserBanniere(reglages);
    if (document.body) poserFond(); else document.addEventListener("DOMContentLoaded", poserFond, { once: true });
    if (ETAT.theme) appliquerTheme();
    else if (avant) retirerTheme();
  }

  /* V301 : rappelé quand une autre couche repose ses couleurs (palettes des modèles) : le logo garde la main. */
  function reposer() { if (ETAT.theme && ETAT.palette && RACINE.hasAttribute("data-theme-logo")) poserPalette(ETAT.palette); }

  window.STVLogoTheme = { definir: definir, reposer: reposer, _construire: construire, _dominante: dominante };
})();
