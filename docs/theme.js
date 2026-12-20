/* =========================================================
   SHOPTAVITRINE — THÈMES
   24 palettes, pensées pour un écran de téléphone : fond très
   sombre, accent saturé, contraste texte/fond élevé.

   Une palette = des variables CSS. En changer une ligne dans
   config.js (ou depuis Réglages) change tout le site : aucun
   style n'est écrit en dur ailleurs.

   Chaque thème porte :
     fond      le fond de page, presque noir
     carte     les blocs posés dessus
     carte2    un cran plus clair (champs, pastilles)
     texte     la couleur de lecture
     doux      le texte secondaire, choisi lisible sur `fond`
     accent    la couleur qui porte : boutons, prix, actifs
     aTexte    l'écriture SUR l'accent (contraste garanti)
     degrade   la teinte des dégradés d'en-tête et de héros
     lueur     la couleur de halo, utilisée avec parcimonie
   ========================================================= */
(function () {
  "use strict";

  var PALETTES = {

    /* ---------------- Épuré : fonds neutres, un seul vert, aucun halo ---------------- */
    "epure-clair": {
      nom: "Épuré clair", fond: "#f6f7f4", carte: "#ffffff", carte2: "#eceee9",
      texte: "#161a17", doux: "#6a726c", accent: "#1f7a4d", aTexte: "#ffffff",
      degrade: "#1f7a4d", lueur: "rgba(31,122,77,.08)"
    },
    "epure-sombre": {
      nom: "Épuré sombre", fond: "#0d0f0e", carte: "#151816", carte2: "#1e221f",
      texte: "#f3f6f3", doux: "#98a39b", accent: "#6fd39c", aTexte: "#07150e",
      degrade: "#6fd39c", lueur: "rgba(111,211,156,.08)"
    },

    /* ---------------- Les 6 d'origine ---------------- */
    "nuit-cafe": {
      nom: "Nuit café", fond: "#0b0908", carte: "#171310", carte2: "#201a15",
      texte: "#fdf8f3", doux: "#b6a898", accent: "#e8a33d", aTexte: "#1a1206",
      degrade: "#ff9d2e", lueur: "rgba(232,163,61,.20)"
    },
    "brume-claire": {
      nom: "Brume claire", fond: "#f7f3ee", carte: "#ffffff", carte2: "#efe7dd",
      texte: "#241a10", doux: "#7d6c58", accent: "#b4622a", aTexte: "#ffffff",
      degrade: "#e0894a", lueur: "rgba(180,98,42,.16)"
    },
    "vert-torrefie": {
      nom: "Vert torréfié", fond: "#08120d", carte: "#0f1d16", carte2: "#152a20",
      texte: "#f1fdf6", doux: "#95bfa8", accent: "#39d98a", aTexte: "#04170d",
      degrade: "#5cff9d", lueur: "rgba(57,217,138,.18)"
    },
    "violet-nuit": {
      nom: "Violet nuit", fond: "#0b0716", carte: "#160f27", carte2: "#1f1636",
      texte: "#f7f3ff", doux: "#a99dc7", accent: "#a855f7", aTexte: "#12041f",
      degrade: "#c77dff", lueur: "rgba(168,85,247,.20)"
    },
    "rouge-cerise": {
      nom: "Rouge cerise", fond: "#120709", carte: "#1e0f13", carte2: "#2a161c",
      texte: "#fff5f6", doux: "#c49ba2", accent: "#ff4d6d", aTexte: "#1c0309",
      degrade: "#ff7a95", lueur: "rgba(255,77,109,.20)"
    },
    "cyan-glace": {
      nom: "Cyan glace", fond: "#04121a", carte: "#0b1f2b", carte2: "#102938",
      texte: "#f0fbff", doux: "#93bfd1", accent: "#22d3ee", aTexte: "#02161d",
      degrade: "#6bf0ff", lueur: "rgba(34,211,238,.20)"
    },

    /* ---------------- Les néons ---------------- */
    "neon-rose": {
      nom: "Néon rose", fond: "#10040c", carte: "#1c0a16", carte2: "#2a1022",
      texte: "#fff2f9", doux: "#cc9cba", accent: "#ff2e88", aTexte: "#1a0310",
      degrade: "#ff6bb0", lueur: "rgba(255,46,136,.24)"
    },
    "neon-magenta": {
      nom: "Néon magenta", fond: "#0e0410", carte: "#190a1c", carte2: "#26102a",
      texte: "#fdf2ff", doux: "#c49ccb", accent: "#ff00a0", aTexte: "#1b0313",
      degrade: "#ff5cc8", lueur: "rgba(255,0,160,.24)"
    },
    "neon-fuchsia": {
      nom: "Néon fuchsia", fond: "#12040d", carte: "#1e0a16", carte2: "#2c0f21",
      texte: "#fff1f8", doux: "#cb9cbb", accent: "#ff1f8f", aTexte: "#1d0311",
      degrade: "#ff66b8", lueur: "rgba(255,31,143,.24)"
    },
    "neon-cyan": {
      nom: "Néon cyan", fond: "#03121a", carte: "#08202c", carte2: "#0d2a39",
      texte: "#eefdff", doux: "#8fc4d6", accent: "#00f0ff", aTexte: "#02161d",
      degrade: "#6bfaff", lueur: "rgba(0,240,255,.24)"
    },
    "neon-turquoise": {
      nom: "Néon turquoise", fond: "#03130f", carte: "#0a2019", carte2: "#0f2a22",
      texte: "#f0fffb", doux: "#93c6b8", accent: "#00ffc8", aTexte: "#02170f",
      degrade: "#6bffdc", lueur: "rgba(0,255,200,.24)"
    },
    "neon-menthe": {
      nom: "Néon menthe", fond: "#04120d", carte: "#0a1e16", carte2: "#0f291e",
      texte: "#f0fff9", doux: "#94c7b6", accent: "#00ffa3", aTexte: "#03180f",
      degrade: "#6bffc4", lueur: "rgba(0,255,163,.24)"
    },
    "neon-lime": {
      nom: "Néon lime", fond: "#0b1204", carte: "#151f0a", carte2: "#1e2a0e",
      texte: "#fbfff0", doux: "#b3c68f", accent: "#b6ff00", aTexte: "#101704",
      degrade: "#d6ff5c", lueur: "rgba(182,255,0,.24)"
    },
    "neon-jaune": {
      nom: "Néon jaune", fond: "#12110a", carte: "#1e1c10", carte2: "#292616",
      texte: "#fffdf0", doux: "#c9c395", accent: "#ffe600", aTexte: "#1a1804",
      degrade: "#fff16b", lueur: "rgba(255,230,0,.24)"
    },
    "neon-orange": {
      nom: "Néon orange", fond: "#140902", carte: "#22130a", carte2: "#2e1a0e",
      texte: "#fff7f0", doux: "#cdab93", accent: "#ff7a1a", aTexte: "#1d0c02",
      degrade: "#ffa85c", lueur: "rgba(255,122,26,.24)"
    },
    "neon-corail": {
      nom: "Néon corail", fond: "#140706", carte: "#22100e", carte2: "#2e1512",
      texte: "#fff8f6", doux: "#cfaca7", accent: "#ff5c3d", aTexte: "#1d0603",
      degrade: "#ff8f78", lueur: "rgba(255,92,61,.24)"
    },
    "neon-rouge": {
      nom: "Néon rouge", fond: "#130306", carte: "#210a0f", carte2: "#2c0e14",
      texte: "#fff3f5", doux: "#cfa2a9", accent: "#ff2e4d", aTexte: "#1c0308",
      degrade: "#ff6b82", lueur: "rgba(255,46,77,.24)"
    },
    "neon-violet": {
      nom: "Néon violet", fond: "#0e0618", carte: "#1a0f29", carte2: "#241437",
      texte: "#f9f2ff", doux: "#b6a3cf", accent: "#a855ff", aTexte: "#150526",
      degrade: "#c98bff", lueur: "rgba(168,85,255,.24)"
    },
    "neon-indigo": {
      nom: "Néon indigo", fond: "#070718", carte: "#101026", carte2: "#181835",
      texte: "#f4f4ff", doux: "#9d9dc9", accent: "#5a5aff", aTexte: "#05051a",
      degrade: "#8f8fff", lueur: "rgba(90,90,255,.24)"
    },
    "neon-bleu": {
      nom: "Néon bleu électrique", fond: "#050a1a", carte: "#0d1529", carte2: "#142039",
      texte: "#f0f5ff", doux: "#9aa9c9", accent: "#2f6dff", aTexte: "#030818",
      degrade: "#6b9bff", lueur: "rgba(47,109,255,.24)"
    },
    "neon-azur": {
      nom: "Néon azur", fond: "#03101f", carte: "#0a1b2e", carte2: "#0f263d",
      texte: "#eff8ff", doux: "#95b0c9", accent: "#00b3ff", aTexte: "#02111f",
      degrade: "#5cd0ff", lueur: "rgba(0,179,255,.24)"
    },
    "neon-emeraude": {
      nom: "Néon émeraude", fond: "#021a10", carte: "#06301e", carte2: "#0a3d28",
      texte: "#eafff4", doux: "#93cfb0", accent: "#00e676", aTexte: "#02170e",
      degrade: "#5cffab", lueur: "rgba(0,230,118,.24)"
    },
    "neon-jade": {
      nom: "Néon jade", fond: "#04120c", carte: "#0a1e15", carte2: "#0f2a1e",
      texte: "#f0fff9", doux: "#96c7b2", accent: "#00e6a8", aTexte: "#03170f",
      degrade: "#5cffc8", lueur: "rgba(0,230,168,.24)"
    },
    "neon-prune": {
      nom: "Néon prune", fond: "#0f0613", carte: "#1b0e20", carte2: "#26142d",
      texte: "#fdf2ff", doux: "#b8a2c4", accent: "#b14fff", aTexte: "#160822",
      degrade: "#d18bff", lueur: "rgba(177,79,255,.24)"
    },
    "neon-laser": {
      nom: "Néon laser", fond: "#0a0412", carte: "#150a1f", carte2: "#1f0f2d",
      texte: "#fbf2ff", doux: "#a89dc4", accent: "#ff00ff", aTexte: "#100520",
      degrade: "#ff6bff", lueur: "rgba(255,0,255,.24)"
    },

    /* ---------------- Clairs ---------------- */
    "bonbon": {
      nom: "Bonbon", fond: "#fff0f8", carte: "#ffffff", carte2: "#ffe4f2",
      texte: "#3a0a2e", doux: "#8a5a7e", accent: "#ff3ea5", aTexte: "#ffffff",
      degrade: "#ff7ac4", lueur: "rgba(255,62,165,.18)"
    },
    "peche": {
      nom: "Pêche", fond: "#fff6f0", carte: "#ffffff", carte2: "#ffe9dd",
      texte: "#3d1d10", doux: "#9a6a55", accent: "#ff7e5f", aTexte: "#ffffff",
      degrade: "#ffa98f", lueur: "rgba(255,126,95,.18)"
    },

    /* ---------------- Palette sobre étendue ---------------- */
    "ivoire": { nom:"Ivoire & champagne", fond:"#f6f2e9", carte:"#fffdf8", carte2:"#eee8dc", texte:"#28251f", doux:"#777064", accent:"#a98755", aTexte:"#ffffff", degrade:"#c7aa7b", lueur:"rgba(169,135,85,.12)" },
    "sable": { nom:"Sable naturel", fond:"#f3eee5", carte:"#fbf8f2", carte2:"#e9dfd1", texte:"#30271f", doux:"#817363", accent:"#a77b54", aTexte:"#ffffff", degrade:"#c69a72", lueur:"rgba(167,123,84,.12)" },
    "lin": { nom:"Lin & pierre", fond:"#efeee9", carte:"#faf9f5", carte2:"#e4e2da", texte:"#282b29", doux:"#777b73", accent:"#777e70", aTexte:"#ffffff", degrade:"#a5a99c", lueur:"rgba(119,126,112,.12)" },
    "greige": { nom:"Grège minimal", fond:"#eeece8", carte:"#fbfaf8", carte2:"#e4e0da", texte:"#292724", doux:"#77716a", accent:"#81776d", aTexte:"#ffffff", degrade:"#aaa095", lueur:"rgba(129,119,109,.12)" },
    "argile": { nom:"Argile douce", fond:"#f3ebe5", carte:"#fffaf6", carte2:"#e9d8cb", texte:"#35251f", doux:"#8b7164", accent:"#a7654b", aTexte:"#ffffff", degrade:"#c58a70", lueur:"rgba(167,101,75,.12)" },
    "terracotta": { nom:"Terracotta", fond:"#f4ebe5", carte:"#fffaf6", carte2:"#ead8cc", texte:"#38251f", doux:"#8a6a5d", accent:"#b86b50", aTexte:"#ffffff", degrade:"#d18b70", lueur:"rgba(184,107,80,.12)" },
    "sauge": { nom:"Sauge poudrée", fond:"#edf0e9", carte:"#fafbf7", carte2:"#dfe6da", texte:"#263128", doux:"#718071", accent:"#71866d", aTexte:"#ffffff", degrade:"#9aaa91", lueur:"rgba(113,134,109,.12)" },
    "olive": { nom:"Olive & crème", fond:"#f0efe5", carte:"#fbfaf3", carte2:"#e2e0cc", texte:"#2e3024", doux:"#77785f", accent:"#7d8050", aTexte:"#ffffff", degrade:"#a5a575", lueur:"rgba(125,128,80,.12)" },
    "foret": { nom:"Forêt profonde", fond:"#101b17", carte:"#192720", carte2:"#23352c", texte:"#f2f5ef", doux:"#a7b6aa", accent:"#91a982", aTexte:"#182319", degrade:"#b7c6a5", lueur:"rgba(145,169,130,.14)" },
    "bleu-ardoise": { nom:"Bleu ardoise", fond:"#17212b", carte:"#202d38", carte2:"#2b3a47", texte:"#f1f4f6", doux:"#aab8c2", accent:"#8da9bd", aTexte:"#14202a", degrade:"#b4c8d5", lueur:"rgba(141,169,189,.14)" },
    "bleu-brume": { nom:"Bleu brume", fond:"#edf2f4", carte:"#fbfdfe", carte2:"#dfe8ed", texte:"#24313a", doux:"#71818b", accent:"#64869a", aTexte:"#ffffff", degrade:"#91aebb", lueur:"rgba(100,134,154,.12)" },
    "marine": { nom:"Marine classique", fond:"#111c2a", carte:"#1a293a", carte2:"#24364a", texte:"#f4f6fa", doux:"#a8b5c5", accent:"#9bb2cb", aTexte:"#172536", degrade:"#c0d0df", lueur:"rgba(155,178,203,.13)" },
    "lavande": { nom:"Lavande grisée", fond:"#f0eef4", carte:"#fcfbff", carte2:"#e5e0ed", texte:"#302b38", doux:"#80788e", accent:"#8d7eaa", aTexte:"#ffffff", degrade:"#b2a5c7", lueur:"rgba(141,126,170,.12)" },
    "rose-poudre": { nom:"Rose poudré", fond:"#f5edef", carte:"#fffafb", carte2:"#ecdee3", texte:"#34282d", doux:"#8d747d", accent:"#ad7e8d", aTexte:"#ffffff", degrade:"#cba5b0", lueur:"rgba(173,126,141,.12)" },
    "peche-pale": { nom:"Pêche pastel", fond:"#f8f0e9", carte:"#fffdf9", carte2:"#f0e1d4", texte:"#3a2c25", doux:"#92796a", accent:"#c18a68", aTexte:"#ffffff", degrade:"#d9aa8d", lueur:"rgba(193,138,104,.12)" },
    "charbon": { nom:"Charbon & platine", fond:"#17191b", carte:"#222528", carte2:"#2d3235", texte:"#f4f5f5", doux:"#aeb4b6", accent:"#c0c5c6", aTexte:"#202426", degrade:"#e0e3e3", lueur:"rgba(192,197,198,.12)" },
    "graphite": { nom:"Graphite", fond:"#202326", carte:"#292e32", carte2:"#353c41", texte:"#f2f4f5", doux:"#adb5b9", accent:"#a7b4bd", aTexte:"#20272b", degrade:"#c4cdd2", lueur:"rgba(167,180,189,.12)" },
    "bordeaux": { nom:"Bordeaux feutré", fond:"#21171b", carte:"#302127", carte2:"#3c2a31", texte:"#f8f1f3", doux:"#c0aab1", accent:"#c18b9b", aTexte:"#28181e", degrade:"#d5a9b5", lueur:"rgba(193,139,155,.13)" },
    "miel": { nom:"Miel doux", fond:"#f4efe4", carte:"#fffdf7", carte2:"#e9dfca", texte:"#352d20", doux:"#897b61", accent:"#ad8b4d", aTexte:"#ffffff", degrade:"#c5a96f", lueur:"rgba(173,139,77,.12)" },
    "cacao": { nom:"Cacao & crème", fond:"#211b17", carte:"#2d2520", carte2:"#3a3028", texte:"#f7f1e9", doux:"#c1b09d", accent:"#c39a6b", aTexte:"#261b12", degrade:"#dfbd91", lueur:"rgba(195,154,107,.14)" },
    "menthe-pale": { nom:"Menthe légère", fond:"#edf3ef", carte:"#fbfdfb", carte2:"#dfeae3", texte:"#26332c", doux:"#74877b", accent:"#6f9a82", aTexte:"#ffffff", degrade:"#a3c5ae", lueur:"rgba(111,154,130,.12)" },
    "gris-perle": { nom:"Gris perle", fond:"#eff0f1", carte:"#ffffff", carte2:"#e3e6e8", texte:"#292e32", doux:"#777f85", accent:"#788b98", aTexte:"#ffffff", degrade:"#a9b7bf", lueur:"rgba(120,139,152,.12)" }
  };

  var ORDRE = [
    "epure-clair", "epure-sombre",
    "nuit-cafe", "neon-rose", "neon-magenta", "neon-fuchsia",
    "neon-rouge", "neon-corail", "neon-orange", "neon-jaune",
    "neon-lime", "neon-emeraude", "neon-jade", "neon-menthe",
    "neon-turquoise", "neon-cyan", "neon-azur", "neon-bleu",
    "neon-indigo", "neon-violet", "neon-prune", "neon-laser",
    "vert-torrefie", "violet-nuit", "rouge-cerise",
    "cyan-glace", "bonbon", "peche", "brume-claire",
    "ivoire", "sable", "lin", "greige", "argile", "terracotta", "sauge", "olive",
    "foret", "bleu-ardoise", "bleu-brume", "marine", "lavande", "rose-poudre",
    "peche-pale", "charbon", "graphite", "bordeaux", "miel", "cacao", "menthe-pale", "gris-perle"
  ];

  var SECTEURS = {
    cafe: { nom:"Café, thé & boissons", emoji:"☕", description:"Chaleureux, artisanal et gourmand", palette:"nuit-cafe", layout:"signature", hero:"Le goût du bon", accent:"commence ici" },
    restaurant: { nom:"Restaurant & restauration", emoji:"✦", description:"Une carte claire, gourmande et facile à commander", palette:"cacao", layout:"elegant", hero:"À table", accent:"les bonnes choses" },
    fleuriste: { nom:"Fleuriste & compositions", emoji:"✿", description:"Des bouquets de saison et des attentions à offrir", palette:"rose-poudre", layout:"visual", hero:"Faites fleurir", accent:"vos envies" },
    mode: { nom:"Mode & accessoires", emoji:"👗", description:"Éditorial, photos fortes et élégance", palette:"greige", layout:"editorial", hero:"Le style", accent:"à votre image" },
    beaute: { nom:"Beauté & soins", emoji:"✦", description:"Doux, lumineux et épuré", palette:"rose-poudre", layout:"visual", hero:"Prenez soin", accent:"de vous" },
    bijoux: { nom:"Bijoux & montres", emoji:"💍", description:"Précieux, contrasté et raffiné", palette:"charbon", layout:"framed", hero:"Les détails", accent:"font la différence" },
    maison: { nom:"Maison & décoration", emoji:"⌂", description:"Naturel, aéré et inspirant", palette:"sauge", layout:"editorial", hero:"Un intérieur", accent:"qui vous ressemble" },
    alimentation: { nom:"Alimentation & épicerie", emoji:"🥬", description:"Frais, lisible et convivial", palette:"ivoire", layout:"grid", hero:"Le meilleur", accent:"à partager" },
    tech: { nom:"Électronique & high-tech", emoji:"⌘", description:"Précis, moderne et fonctionnel", palette:"bleu-ardoise", layout:"compact", hero:"La technologie", accent:"en toute simplicité" },
    sport: { nom:"Sport & outdoor", emoji:"🏃", description:"Énergique, robuste et direct", palette:"foret", layout:"dynamic", hero:"Passez", accent:"à l'action" },
    animaux: { nom:"Animaux & accessoires", emoji:"🐾", description:"Bienveillant, doux et naturel", palette:"menthe-pale", layout:"grid", hero:"Le bonheur", accent:"de vos compagnons" },
    enfants: { nom:"Enfants & jouets", emoji:"🧸", description:"Ludique, pastel et rassurant", palette:"peche-pale", layout:"grid", hero:"Des idées", accent:"pour grandir" },
    livres: { nom:"Livres & papeterie", emoji:"📚", description:"Calme, éditorial et culturel", palette:"lin", layout:"editorial", hero:"La curiosité", accent:"à chaque page" },
    artisanat: { nom:"Artisanat & créations", emoji:"🧵", description:"Authentique, texturé et singulier", palette:"argile", layout:"signature", hero:"Fait avec", accent:"intention" },
    jardin: { nom:"Jardin & plantes", emoji:"🌿", description:"Végétal, frais et apaisant", palette:"olive", layout:"visual", hero:"Un peu de nature", accent:"chez vous" },
    auto: { nom:"Auto & accessoires", emoji:"🚘", description:"Technique, sobre et structuré", palette:"graphite", layout:"compact", hero:"L'équipement", accent:"bien choisi" },
    loisirs: { nom:"Loisirs & culture", emoji:"🎨", description:"Créatif, coloré avec mesure", palette:"lavande", layout:"dynamic", hero:"Vos passions", accent:"prennent vie" },
    luxe: { nom:"Luxe & belles pièces", emoji:"◇", description:"Minimal, espace et finitions soignées", palette:"ivoire", layout:"premium", hero:"L'exception", accent:"dans chaque détail" },
    general: { nom:"Boutique généraliste", emoji:"▦", description:"Polyvalent, clair et équilibré", palette:"bleu-brume", layout:"grid", hero:"Découvrez", accent:"notre sélection" },
    services: { nom:"Services & réservations", emoji:"✧", description:"Clair, professionnel et rassurant", palette:"marine", layout:"premium", hero:"Un service", accent:"simple et efficace" }
  };

  var RACINE = document.documentElement;

  function appliquer(nom) {
    var p = PALETTES[nom] || PALETTES["nuit-cafe"];
    var s = RACINE.style;
    s.setProperty("--c-fond", p.fond);
    s.setProperty("--c-carte", p.carte);
    s.setProperty("--c-carte2", p.carte2);
    s.setProperty("--c-texte", p.texte);
    s.setProperty("--c-doux", p.doux);
    s.setProperty("--c-accent", p.accent);
    s.setProperty("--c-accent-texte", p.aTexte);
    s.setProperty("--c-degrade", p.degrade || p.accent);
    s.setProperty("--c-lueur", p.lueur || "rgba(255,255,255,.12)");

    /* La barre d'état de Telegram suit la page : sans ça, une
       mini app sombre s'ouvre avec une barre blanche. */
    var mc = document.querySelector('meta[name="theme-color"]');
    if (!mc) {
      mc = document.createElement("meta");
      mc.setAttribute("name", "theme-color");
      document.head.appendChild(mc);
    }
    mc.setAttribute("content", p.fond);
    var rgb = /^#([0-9a-f]{6})$/i.exec(p.fond);
    var clair = false;
    if (rgb) {
      var hx = rgb[1];
      var rr = parseInt(hx.slice(0, 2), 16), gg = parseInt(hx.slice(2, 4), 16), bb = parseInt(hx.slice(4, 6), 16);
      clair = (rr * 299 + gg * 587 + bb * 114) / 1000 > 148;
    }
    RACINE.style.colorScheme = clair ? "light" : "dark";
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute("content", clair ? "light" : "dark");
    RACINE.setAttribute("data-theme", nom);
    return p;
  }

  /* Une vignette de thème : le fond, l'accent, et le nom.
     Sert à la grille de choix dans Compte et Réglages. */
  function vignette(nom, actif) {
    var p = PALETTES[nom];
    if (!p) return "";
    return '<button class="theme" type="button" data-theme="' + nom + '" ' +
      'aria-pressed="' + (actif ? "true" : "false") + '" title="' + p.nom + '">' +
      '<span class="theme__apercu" style="background:' + p.fond + '">' +
        '<i style="background:' + p.accent + '"></i>' +
        '<i style="background:' + (p.degrade || p.accent) + '"></i>' +
        '<i style="background:' + p.texte + '"></i>' +
      '</span>' +
      '<span class="theme__nom">' + p.nom + '</span>' +
    '</button>';
  }

  window.Corner69Theme = {
    palettes: PALETTES,
    ordre: ORDRE.filter(function (k) { return !!PALETTES[k]; }),
    liste: Object.keys(PALETTES),
    secteurs: SECTEURS,
    appliquer: appliquer,
    appliquerSecteur: function (id) {
      var profil = SECTEURS[id] || SECTEURS.general;
      RACINE.setAttribute("data-sector", id in SECTEURS ? id : "general");
      appliquer(profil.palette);
      RACINE.setAttribute("data-catalog-layout", profil.layout);
      return profil;
    },
    vignette: vignette
  };
})();
