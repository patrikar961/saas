/* ShopTavitrine — préchargeur personnalisé de la boutique (logo ou photo du commerçant).
   Partagé par la vitrine (écran de chargement) et la gestion (aperçus des styles).
   Réglage enregistré par le commerçant : reglages.prechargeur, publié par le résolveur de boutique.
   Sans réglage actif, rien ne change : la barre de chargement neutre reste affichée. */
(function () {
  "use strict";
  var STYLES = [
    ["anneau", "Anneau"], ["arc", "Arc dégradé"], ["double", "Double anneau"], ["orbite", "Orbite"],
    ["points", "Trois points"], ["vague", "Égaliseur"], ["barre", "Barre"], ["remplissage", "Jauge"],
    ["pulsation", "Pulsation"], ["battement", "Battement"], ["halo", "Halo"], ["ondes", "Ondes"],
    ["rebond", "Rebond"], ["flottement", "Flottement"], ["rotation", "Pièce qui tourne"], ["eclat", "Reflet"],
    ["fondu", "Fondu"], ["zoom", "Zoom"]
  ];
  var FORMES = [["arrondi", "Arrondi"], ["cercle", "Rond"], ["carre", "Carré"], ["libre", "Sans cadre"]];
  var COULEURS = ["#e8a33d", "#ff5a5f", "#ff7a00", "#ffd23f", "#2ecc71", "#00b894", "#22d3ee", "#3b82f6",
    "#6c5ce7", "#a855f7", "#ec4899", "#f5f5f5", "#111827", "#b08d57"];
  var IDS = STYLES.map(function (s) { return s[0]; });
  var HEX = /^#[0-9a-f]{6}$/i;
  var DEBUT = Date.now(), PERSO = false;

  function borne(v, min, max, defaut) { var n = Math.round(Number(v)); return isFinite(n) && n >= min && n <= max ? n : (isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut); }
  function normaliser(c) {
    c = c && typeof c === "object" ? c : {};
    var img = c.image && typeof c.image === "object" ? c.image : null;
    /* https (boutique réelle) ou photo stockée sur l'appareil (démo : data:image/…). */
    var okUrl = function (u) { return typeof u === "string" && (/^https:\/\//.test(u) || /^data:image\/(png|jpe?g|webp|gif|avif);base64,/.test(u)); };
    var url = img && okUrl(img.url) ? img.url : (okUrl(c.image) ? c.image : "");
    return {
      actif: c.actif === true,
      style: IDS.indexOf(c.style) !== -1 ? c.style : "anneau",
      forme: FORMES.some(function (f) { return f[0] === c.forme; }) ? c.forme : "arrondi",
      image: url,
      taille_logo: borne(c.taille_logo, 40, 240, 112),
      taille: borne(c.taille, 50, 200, 100),
      couleur: HEX.test(c.couleur || "") ? c.couleur : "",
      fond: HEX.test(c.fond || "") ? c.fond : "",
      nom: c.nom !== false
    };
  }
  /* Fond clair → texte foncé (et inversement) : le nom reste lisible quel que soit le fond choisi. */
  function clair(hex) {
    var n = parseInt(String(hex).slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (x) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[x]; }); }

  var CSS = [
    ".stv-pl{--pl-c:var(--c-accent,#e8a33d);--pl-logo:112px;--pl-s:1;--pl-fond:var(--c-fond,#0b0908);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(14px*var(--pl-s));color:var(--c-texte,#fff);text-align:center}",
    ".stv-pl__scene{position:relative;display:grid;place-items:center;width:calc(var(--pl-logo) + 44px*var(--pl-s));height:calc(var(--pl-logo) + 44px*var(--pl-s))}",
    ".stv-pl__logo{position:relative;z-index:2;width:var(--pl-logo);height:var(--pl-logo);display:grid;place-items:center;overflow:hidden;border-radius:22%;background:color-mix(in srgb,var(--pl-c) 18%,transparent);font-weight:800;font-size:calc(var(--pl-logo)*.42);color:var(--pl-c)}",
    ".stv-pl__logo img{width:100%;height:100%;object-fit:cover;display:block}",
    ".stv-pl--f-cercle .stv-pl__logo{border-radius:50%}.stv-pl--f-carre .stv-pl__logo{border-radius:6px}",
    ".stv-pl--f-libre .stv-pl__logo{border-radius:0;background:none;overflow:visible}.stv-pl--f-libre .stv-pl__logo img{object-fit:contain}",
    ".stv-pl__fx{position:absolute;inset:0;pointer-events:none}.stv-pl__fx i{position:absolute;display:block}",
    ".stv-pl__nom{margin:0;font-weight:800;font-size:calc(17px*var(--pl-s));letter-spacing:-.3px;max-width:80vw}",
    ".stv-pl__bas{display:none;width:calc(110px*var(--pl-s));height:calc(4px*var(--pl-s));border-radius:9px;background:color-mix(in srgb,var(--pl-c) 22%,transparent);overflow:hidden}",
    ".stv-pl__bas i{display:block;height:100%;background:var(--pl-c);border-radius:9px}",
    /* anneaux */
    ".stv-pl--anneau .stv-pl__fx i:nth-child(1),.stv-pl--double .stv-pl__fx i:nth-child(1),.stv-pl--double .stv-pl__fx i:nth-child(2){inset:0;border-radius:50%;border:calc(4px*var(--pl-s)) solid color-mix(in srgb,var(--pl-c) 20%,transparent);border-top-color:var(--pl-c);animation:stv-tour 1s linear infinite}",
    ".stv-pl--double .stv-pl__fx i:nth-child(2){inset:calc(9px*var(--pl-s));border-top-color:transparent;border-bottom-color:var(--pl-c);animation-direction:reverse;animation-duration:1.4s}",
    ".stv-pl--arc .stv-pl__fx i:nth-child(1){inset:0;border-radius:50%;background:conic-gradient(from 0deg,transparent,var(--pl-c));-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 5px*var(--pl-s)),#000 calc(100% - 4px*var(--pl-s)));mask:radial-gradient(farthest-side,transparent calc(100% - 5px*var(--pl-s)),#000 calc(100% - 4px*var(--pl-s)));animation:stv-tour 1.1s linear infinite}",
    ".stv-pl--orbite .stv-pl__fx{animation:stv-tour 1.6s linear infinite}.stv-pl--orbite .stv-pl__fx i:nth-child(1){top:0;left:50%;width:calc(12px*var(--pl-s));height:calc(12px*var(--pl-s));margin-left:calc(-6px*var(--pl-s));border-radius:50%;background:var(--pl-c);box-shadow:0 0 12px var(--pl-c)}",
    ".stv-pl--orbite .stv-pl__fx i:nth-child(2){top:50%;right:0;width:calc(7px*var(--pl-s));height:calc(7px*var(--pl-s));border-radius:50%;background:var(--pl-c);opacity:.5}",
    /* sous le logo */
    ".stv-pl--points .stv-pl__bas,.stv-pl--vague .stv-pl__bas{display:flex;gap:calc(7px*var(--pl-s));justify-content:center;align-items:flex-end;background:none;overflow:visible;height:calc(22px*var(--pl-s))}",
    ".stv-pl--points .stv-pl__bas i{width:calc(10px*var(--pl-s));height:calc(10px*var(--pl-s));border-radius:50%;animation:stv-saut .9s ease-in-out infinite}",
    ".stv-pl--vague .stv-pl__bas i{width:calc(5px*var(--pl-s));height:100%;border-radius:3px;animation:stv-egal 1s ease-in-out infinite;transform-origin:bottom}",
    ".stv-pl__bas i:nth-child(2){animation-delay:.12s!important}.stv-pl__bas i:nth-child(3){animation-delay:.24s!important}.stv-pl__bas i:nth-child(4){animation-delay:.36s!important}.stv-pl__bas i:nth-child(5){animation-delay:.48s!important}",
    ".stv-pl--points .stv-pl__bas i:nth-child(n+4){display:none}",
    ".stv-pl--barre .stv-pl__bas,.stv-pl--remplissage .stv-pl__bas{display:block}.stv-pl--barre .stv-pl__bas i:nth-child(n+2),.stv-pl--remplissage .stv-pl__bas i:nth-child(n+2){display:none}",
    ".stv-pl--barre .stv-pl__bas i{width:40%;animation:stv-va 1s ease-in-out infinite}",
    ".stv-pl--remplissage .stv-pl__bas i{width:0;animation:stv-jauge 1.6s ease-in-out infinite}",
    /* le logo bouge */
    ".stv-pl--pulsation .stv-pl__logo{animation:stv-pouls 1.1s ease-in-out infinite}",
    ".stv-pl--battement .stv-pl__logo{animation:stv-coeur 1.2s ease-in-out infinite}",
    ".stv-pl--rebond .stv-pl__logo{animation:stv-rebond .8s cubic-bezier(.3,0,.4,1) infinite alternate}",
    ".stv-pl--rebond .stv-pl__fx i:nth-child(1){left:22%;right:22%;bottom:0;height:calc(8px*var(--pl-s));border-radius:50%;background:var(--pl-c);opacity:.25;filter:blur(3px);animation:stv-ombre .8s cubic-bezier(.3,0,.4,1) infinite alternate}",
    ".stv-pl--flottement .stv-pl__logo{animation:stv-flotte 2.4s ease-in-out infinite;box-shadow:0 0 calc(30px*var(--pl-s)) color-mix(in srgb,var(--pl-c) 45%,transparent)}",
    ".stv-pl--rotation .stv-pl__logo{animation:stv-piece 1.8s linear infinite}",
    ".stv-pl--fondu .stv-pl__logo{animation:stv-fondu 1.4s ease-in-out infinite}",
    ".stv-pl--zoom .stv-pl__logo{animation:stv-zoom 1.6s ease-in-out infinite}",
    ".stv-pl--eclat .stv-pl__logo::after{content:\"\";position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);background-size:250% 100%;animation:stv-reflet 1.5s linear infinite}",
    /* autour du logo */
    ".stv-pl--halo .stv-pl__logo{animation:stv-halo 1.4s ease-in-out infinite}",
    ".stv-pl--ondes .stv-pl__fx i:nth-child(-n+2){inset:calc(22px*var(--pl-s));border-radius:50%;border:2px solid var(--pl-c);animation:stv-onde 1.8s ease-out infinite}",
    ".stv-pl--ondes .stv-pl__fx i:nth-child(2){animation-delay:.9s}",
    ".stv-pl--points .stv-pl__bas i,.stv-pl--vague .stv-pl__bas i{background:var(--pl-c)}",
    "@keyframes stv-tour{to{transform:rotate(360deg)}}",
    "@keyframes stv-saut{0%,80%,100%{transform:translateY(0);opacity:.45}40%{transform:translateY(-10px);opacity:1}}",
    "@keyframes stv-egal{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}",
    "@keyframes stv-va{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}",
    "@keyframes stv-jauge{0%{width:0}70%{width:100%}100%{width:100%;opacity:0}}",
    "@keyframes stv-pouls{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}",
    "@keyframes stv-coeur{0%,40%,100%{transform:scale(1)}15%{transform:scale(1.12)}28%{transform:scale(1.04)}}",
    "@keyframes stv-rebond{from{transform:translateY(calc(6px*var(--pl-s)))}to{transform:translateY(calc(-14px*var(--pl-s)))}}",
    "@keyframes stv-ombre{from{transform:scaleX(1);opacity:.35}to{transform:scaleX(.6);opacity:.12}}",
    "@keyframes stv-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(calc(-8px*var(--pl-s)))}}",
    "@keyframes stv-piece{to{transform:rotateY(360deg)}}",
    "@keyframes stv-fondu{0%,100%{opacity:1}50%{opacity:.35}}",
    "@keyframes stv-zoom{0%,100%{transform:scale(.88)}50%{transform:scale(1.04)}}",
    "@keyframes stv-reflet{from{background-position:150% 0}to{background-position:-100% 0}}",
    "@keyframes stv-halo{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--pl-c) 55%,transparent)}50%{box-shadow:0 0 0 calc(16px*var(--pl-s)) color-mix(in srgb,var(--pl-c) 0%,transparent),0 0 calc(34px*var(--pl-s)) color-mix(in srgb,var(--pl-c) 40%,transparent)}}",
    "@keyframes stv-onde{from{transform:scale(1);opacity:.8}to{transform:scale(1.6);opacity:0}}",
    "@media (prefers-reduced-motion:reduce){.stv-pl *,.stv-pl *::after{animation-duration:3s!important}}",
    ".charge-ecran.stv-perso{background:var(--pl-fond,var(--c-fond))}",
    ".charge-ecran.stv-perso .charge-ecran__nom b{color:var(--pl-c,var(--c-accent))}",
    ".charge-ecran.stv-perso .charge-ecran__barre i{background:var(--pl-c,var(--c-accent))}"
  ].join("\n");

  function injecterCss(doc) {
    doc = doc || document;
    if (doc.getElementById("stv-pl-css")) return;
    var s = doc.createElement("style"); s.id = "stv-pl-css"; s.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(s);
  }
  /* Rendu du préchargeur. `nom` sert d'initiale si aucune image n'est déposée. */
  function html(cfg, nom) {
    var c = normaliser(cfg), n = String(nom || "").trim();
    var style = "--pl-logo:" + c.taille_logo + "px;--pl-s:" + (c.taille / 100) + (c.couleur ? ";--pl-c:" + c.couleur : "") +
      (c.fond ? ";--pl-fond:" + c.fond + ";color:" + (clair(c.fond) ? "#15120f" : "#fdf8f3") : "");
    var logo = c.image ? '<img src="' + esc(c.image) + '" alt="">' : esc((n.charAt(0) || "•").toUpperCase());
    return '<div class="stv-pl stv-pl--' + c.style + ' stv-pl--f-' + c.forme + '" style="' + style + '" data-pl-style="' + c.style + '">' +
      '<div class="stv-pl__scene"><div class="stv-pl__fx"><i></i><i></i></div><div class="stv-pl__logo">' + logo + '</div></div>' +
      (c.nom && n ? '<p class="stv-pl__nom">' + esc(n) + '</p>' : '') +
      '<div class="stv-pl__bas"><i></i><i></i><i></i><i></i><i></i></div></div>';
  }
  function cle() {
    var p = new URLSearchParams(location.search);
    var slug = (p.get("boutique") || "").trim().toLowerCase();
    return "stv.prechargeur." + (slug || ("host:" + location.hostname.toLowerCase()));
  }
  function lireCache() { try { return JSON.parse(localStorage.getItem(cle()) || "null"); } catch (e) { return null; } }
  function ecrireCache(v) { try { if (v) localStorage.setItem(cle(), JSON.stringify(v)); else localStorage.removeItem(cle()); } catch (e) {} }
  /* Applique le préchargeur sur l'écran de chargement de la vitrine. */
  function appliquer(cfg, nom) {
    var el = document.getElementById("chargeEcran");
    var c = normaliser(cfg);
    if (!el || !c.actif) return false;
    injecterCss();
    if (c.fond) el.style.setProperty("--pl-fond", c.fond);
    else { el.style.removeProperty("--pl-fond"); document.documentElement.style.removeProperty("--pl-fond"); }
    if (c.couleur) el.style.setProperty("--pl-c", c.couleur);
    else el.style.removeProperty("--pl-c");
    el.classList.add("stv-perso");
    el.innerHTML = html(c, nom);
    if (!PERSO) { PERSO = true; DEBUT = Date.now(); }
    return true;
  }
  /* Appelé dès que la boutique est connue (résolveur) : met à jour l'écran et le cache de la prochaine visite. */
  function depuisBoutique(b) {
    if (!b || b.localDemo) return;
    var c = b.prechargeur ? normaliser(b.prechargeur) : null;
    var nom = (b.prechargeur && b.prechargeur.titre) || b.nom || "";
    if (c && c.actif) { ecrireCache({ cfg: c, nom: nom }); appliquer(c, nom); }
    else { ecrireCache(null); document.documentElement.style.removeProperty("--pl-fond"); }
  }
  /* Masque l'écran ; un préchargeur personnalisé reste visible au moins 0,35 s pour que le logo soit vu. */
  function masquer(el) {
    if (!el) return;
    var reste = PERSO ? Math.max(0, 350 - (Date.now() - DEBUT)) : 0; /* V183 : 0,35 s suffisent pour voir le logo */
    setTimeout(function () { el.classList.add("fini"); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320); }, reste);
  }

  window.STVPrechargeur = { STYLES: STYLES, FORMES: FORMES, COULEURS: COULEURS, normaliser: normaliser, html: html,
    injecterCss: injecterCss, appliquer: appliquer, depuisBoutique: depuisBoutique, masquer: masquer };

  /* Visite suivante : le préchargeur du commerçant s'affiche tout de suite, avant même la réponse du serveur. */
  if (document.getElementById("chargeEcran")) {
    var mem = lireCache();
    if (mem && mem.cfg) appliquer(mem.cfg, mem.nom);
  }
}());
