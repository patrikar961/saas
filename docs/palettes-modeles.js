/* ShopTavitrine V285 — palettes des modèles Streetwear (c69-51) et Néon (c69-61 à c69-70).
   Ces modèles ont leurs propres couleurs (fond noir, accent vert acide). Le commerçant peut choisir une autre
   palette sombre toute prête, ou « Ma couleur » (son accent ; le fond est teinté automatiquement).
   Réglage : reglages.infos.palette_modele = { id: "orange" | … | "perso", accent: "#rrggbb" (perso seulement) }.
   Les feuilles de style de ces modèles lisent les variables --c-pm-* ; sans palette choisie, elles ne sont pas
   posées et les couleurs d'origine restent exactement les mêmes. Les autres modèles ne lisent pas ces variables. */
(function () {
  "use strict";
  var HEX = /^#[0-9a-f]{6}$/i;
  var PALETTES = [
    { id: "", nom: "Vert acide", sous: "Couleurs d'origine" },
    { id: "orange", nom: "Orange", fond: "#0d0a08", fond2: "#14100c", carte: "#1b1510", carte2: "#241c15", accent: "#ff7a1a", accent2: "#ffd23f" },
    { id: "rouge", nom: "Rouge", fond: "#0d0809", fond2: "#150d0f", carte: "#1d1215", carte2: "#27181c", accent: "#ff3b4d", accent2: "#ff9f1a" },
    { id: "rose", nom: "Rose fluo", fond: "#0d080c", fond2: "#160d14", carte: "#1e121b", carte2: "#281824", accent: "#ff4fb8", accent2: "#7c5cff" },
    { id: "violet", nom: "Violet", fond: "#0b0812", fond2: "#120d1d", carte: "#1a1428", carte2: "#231b35", accent: "#a46bff", accent2: "#4fd1ff" },
    { id: "bleu", nom: "Bleu électrique", fond: "#070a12", fond2: "#0c1220", carte: "#121a2b", carte2: "#192338", accent: "#3d8bff", accent2: "#5ee6ff" },
    { id: "glace", nom: "Bleu glace", fond: "#080c0e", fond2: "#0d1418", carte: "#131c21", carte2: "#1a262c", accent: "#5ee6ff", accent2: "#3d8bff" },
    { id: "or", nom: "Or", fond: "#0b0a07", fond2: "#12100b", carte: "#1a1710", carte2: "#242017", accent: "#e2b44a", accent2: "#fff3c4" },
    { id: "blanc", nom: "Noir et blanc", fond: "#0a0a0a", fond2: "#111111", carte: "#181818", carte2: "#222222", accent: "#f2f2f2", accent2: "#9a9a9a" },
    { id: "perso", nom: "Ma couleur", sous: "Choisissez votre accent" }
  ];
  var VARS = ["--c-pm-fond", "--c-pm-fond2", "--c-pm-carte", "--c-pm-carte2", "--c-pm-accent", "--c-pm-accent2", "--c-pm-accent-texte"];
  var ORIGINE = { streetwear: { fond: "#0a0a0f", accent: "#d4f24a", carte: "#14141b" }, neon: { fond: "#050605", accent: "#dcff4f", carte: "#0e100d" } };

  /* Modèles concernés. */
  function famille(tid) {
    tid = String(tid || "");
    if (tid === "c69-51") return "streetwear";
    if (/^c69-(6[1-9]|70)$/.test(tid)) return "neon";
    return "";
  }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function melange(a, b, t) { var x = rgb(a), y = rgb(b); return hex([0, 1, 2].map(function (i) { return x[i] * t + y[i] * (1 - t); })); }
  function luminance(h) {
    return rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
      .reduce(function (t, v, i) { return t + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  function contraste(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* Texte posé sur l'accent (boutons) : noir ou blanc, celui qui se lit le mieux. */
  function texteSur(accent) { return contraste(accent, "#0b0b0b") >= contraste(accent, "#ffffff") ? "#0b0b0b" : "#ffffff"; }

  /* Choix enregistré → palette complète, ou null (couleurs d'origine). */
  function normaliser(choix) {
    if (!choix || typeof choix !== "object") return null;
    var id = String(choix.id || "");
    if (id === "perso") return HEX.test(choix.accent || "") ? { id: "perso", accent: choix.accent.toLowerCase() } : null;
    return PALETTES.some(function (p) { return p.id && p.id === id && p.id !== "perso"; }) ? { id: id } : null;
  }
  function valeurs(choix) {
    var c = normaliser(choix);
    if (!c) return null;
    var p;
    if (c.id === "perso") {
      var a = c.accent;
      p = { fond: melange(a, "#08080a", 0.05), fond2: melange(a, "#0b0b0e", 0.08), carte: melange(a, "#111115", 0.1), carte2: melange(a, "#18181d", 0.12),
        accent: a, accent2: melange(a, "#ffffff", 0.55) };
    } else {
      p = PALETTES.filter(function (x) { return x.id === c.id; })[0];
    }
    return { "--c-pm-fond": p.fond, "--c-pm-fond2": p.fond2, "--c-pm-carte": p.carte, "--c-pm-carte2": p.carte2,
      "--c-pm-accent": p.accent, "--c-pm-accent2": p.accent2, "--c-pm-accent-texte": texteSur(p.accent) };
  }
  /* Accent assez visible sur fond sombre ? (sinon la gestion prévient le commerçant) */
  function lisible(accent) { return HEX.test(accent || "") && contraste(accent, "#0b0b0e") >= 3; }

  /* Vitrine : pose (ou retire) la palette sur la page. */
  function appliquer(tid, choix, racine) {
    racine = racine || document.documentElement;
    var v = famille(tid) ? valeurs(choix) : null;
    VARS.forEach(function (k) { if (v) racine.style.setProperty(k, v[k]); else racine.style.removeProperty(k); });
    if (v) racine.setAttribute("data-palette-modele", normaliser(choix).id); else racine.removeAttribute("data-palette-modele");
    if (v) { var mc = document.querySelector('meta[name="theme-color"]'); if (mc) mc.setAttribute("content", v["--c-pm-fond"]); }
    /* V301 : si le commerçant a demandé les couleurs de son logo, elles restent prioritaires. */
    if (racine === document.documentElement && window.STVLogoTheme && window.STVLogoTheme.reposer) { try { window.STVLogoTheme.reposer(); } catch (e) {} }
    return !!v;
  }

  window.STVPalettesModeles = { PALETTES: PALETTES, ORIGINE: ORIGINE, famille: famille, normaliser: normaliser, valeurs: valeurs,
    lisible: lisible, texteSur: texteSur, appliquer: appliquer };
}());
