/* SHOPTAVITRINE — moteur de templates sectoriels
   Les templates ne contiennent aucune donnée produit : ils décrivent
   uniquement l'architecture et la présentation de la boutique. */
(function () {
  "use strict";
  var ARCHITECTURES = {
    fashion: { name: "Mode & streetwear", card: "editorial", layout: "editorial", sections: ["campaign", "drops", "collections", "products", "lookbook"], workflow: { productOptions: ["taille", "couleur"], merchandising: ["collections", "drops", "marques"], filters: ["taille", "couleur", "prix", "disponibilite"], fulfillment: ["livraison", "retrait"], content: ["lookbook", "guide_des_tailles"] } },
    cafe: { name: "Café & coffee shop", card: "menu", layout: "elegant", sections: ["specials", "menu", "formulas", "pickup", "story"], workflow: { productOptions: ["taille", "temperature", "lait", "sirop"], merchandising: ["boissons_chaudes", "boissons_froides", "formules", "patisseries"], filters: ["type", "temperature", "sans_lactose"], fulfillment: ["retrait", "sur_place"], content: ["carte", "allergenes"] } },
    florist: { name: "Fleuriste", card: "floral", layout: "visual", sections: ["season", "occasions", "bouquets", "custom", "delivery"], workflow: { productOptions: ["taille", "couleurs", "composition"], merchandising: ["occasions", "saisons", "bouquets"], filters: ["occasion", "couleur", "budget"], fulfillment: ["livraison_datee", "retrait"], content: ["conseils_entretien", "personnalisation"] } },
    restaurant: { name: "Restaurant", card: "menu", layout: "elegant", sections: ["daily", "menu", "formulas", "extras", "service"], workflow: { productOptions: ["cuisson", "accompagnements", "extras"], merchandising: ["entrees", "plats", "desserts", "menus"], filters: ["categorie", "regime", "allergenes"], fulfillment: ["retrait", "livraison", "sur_place"], content: ["allergenes", "menu_du_jour"] } },
    artisan: { name: "Artisan & créateur", card: "craft", layout: "signature", sections: ["story", "collections", "handmade", "custom", "workshop"], workflow: { productOptions: ["matiere", "dimensions", "finition"], merchandising: ["collections", "pieces_uniques", "sur_mesure"], filters: ["matiere", "delai", "prix"], fulfillment: ["livraison", "retrait", "devis"], content: ["portfolio", "fabrication", "delais"] } },
    service: { name: "Coiffure, beauté & services", card: "service", layout: "premium", sections: ["services", "team", "booking", "gallery", "reviews"], workflow: { productOptions: ["duree", "professionnel", "option"], merchandising: ["prestations", "forfaits", "equipe"], filters: ["type_prestation", "duree", "prix"], fulfillment: ["reservation"], content: ["galerie", "avis", "disponibilites"] } },
    grocery: { name: "Épicerie & alimentation", card: "grocery", layout: "grid", sections: ["fresh", "departments", "products", "bundles", "delivery"], workflow: { productOptions: ["poids", "unite", "quantite"], merchandising: ["rayons", "produits_frais", "paniers"], filters: ["origine", "regime", "disponibilite"], fulfillment: ["livraison", "retrait"], content: ["origine", "conservation"] } },
    tech: { name: "High-tech", card: "tech", layout: "compact", sections: ["featured", "categories", "specs", "offers", "support"], workflow: { productOptions: ["capacite", "couleur", "compatibilite"], merchandising: ["categories", "nouveautes", "offres"], filters: ["marque", "specifications", "compatibilite", "prix"], fulfillment: ["livraison", "retrait"], content: ["fiches_techniques", "garantie", "support"] } },
    home: { name: "Maison & décoration", card: "home", layout: "editorial", sections: ["inspiration", "rooms", "collections", "materials", "products"], workflow: { productOptions: ["dimensions", "materiaux", "couleur"], merchandising: ["pieces", "collections", "ambiances"], filters: ["piece", "style", "materiau", "dimensions"], fulfillment: ["livraison", "retrait"], content: ["inspirations", "entretien", "dimensions"] } },
    sport: { name: "Sport & outdoor", card: "sport", layout: "dynamic", sections: ["campaign", "activities", "equipment", "brands", "guides"], workflow: { productOptions: ["taille", "niveau", "discipline"], merchandising: ["disciplines", "equipements", "marques"], filters: ["discipline", "taille", "niveau", "marque"], fulfillment: ["livraison", "retrait"], content: ["guides", "compatibilite", "conseils"] } }
  };
  var SECTOR_ARCH = {
    mode:"fashion", cafe:"cafe", restaurant:"restaurant", fleuriste:"florist", beaute:"service", bijoux:"fashion", maison:"home", alimentation:"grocery", tech:"tech", sport:"sport", animaux:"grocery", enfants:"fashion", livres:"craft", artisanat:"artisan", jardin:"florist", auto:"tech", loisirs:"sport", luxe:"fashion", general:"grocery", services:"service"
  };
  var FAMILIES = [
    ["editorial", "Éditorial", "Grandes images, composition magazine et narration"],
    ["minimal", "Minimal", "Espace, sobriété et hiérarchie simple"],
    ["immersive", "Immersif", "Bannière dominante et parcours visuel"],
    ["masonry", "Mosaïque", "Grille asymétrique et rythme irrégulier"],
    ["premium", "Premium", "Mise en valeur des pièces et finitions"]
  ];
  var TEMPLATES = [];
  var CUSTOM_KEY = "corner69.templates.custom.v1";
  var HISTORY_KEY = "corner69.templates.history.v1";
  var HISTORY_LIMIT = 20;
  function readCustom() {
    try {
      var raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter(function (t) {
        return t && /^custom-[a-z0-9-]+$/.test(t.id) && ARCHITECTURES[t.architecture] && FAMILIES.some(function (f) { return f[0] === t.family; });
      }) : [];
    } catch (e) { return []; }
  }
  var CUSTOM = readCustom();
  function persistCustom() {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(CUSTOM)); return true; }
    catch (e) { return false; }
  }
  /* Historique local des changements de modèle. Il ne contient que des
     identifiants de templates, jamais de données catalogue ou client. */
  function readHistory() {
    try {
      var raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter(function (entry) {
        return entry && typeof entry.from === "string" && typeof entry.to === "string";
      }).slice(-HISTORY_LIMIT) : [];
    } catch (e) { return []; }
  }
  function writeHistory(history) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-HISTORY_LIMIT))); return true; }
    catch (e) { return false; }
  }
  function recordSelection(previousId, nextId) {
    var from = String(previousId || ""), to = String(nextId || "");
    if (from === to) return false;
    var history = readHistory();
    history.push({ from: from, to: to, at: new Date().toISOString() });
    if (!writeHistory(history)) throw new Error("Historique local indisponible : le modèle n'a pas été changé.");
    return true;
  }
  function getHistory() { return readHistory().slice(); }
  function rollbackSelection(currentId) {
    var history = readHistory();
    if (!history.length) return null;
    var last = history[history.length - 1];
    if (String(currentId || "") !== last.to) return null;
    if (last.from && !getTemplate(last.from)) return null;
    history.pop();
    if (!writeHistory(history)) throw new Error("Impossible d'enregistrer le retour arrière.");
    return last.from || "";
  }
  function refreshList() {
    var base = TEMPLATES.filter(function (t) { return !t.custom; });
    TEMPLATES.length = 0;
    base.concat(CUSTOM.filter(function (t) { return t.status === "published"; })).forEach(function (t) { TEMPLATES.push(t); });
    return TEMPLATES;
  }
  Object.keys(ARCHITECTURES).forEach(function (arch) {
    FAMILIES.forEach(function (fam, i) {
      var n = TEMPLATES.length + 1;
      TEMPLATES.push({ id: "c69-" + String(n).padStart(2, "0"), name: ARCHITECTURES[arch].name + " · " + fam[1], family: fam[0], familyName: fam[1], architecture: arch, description: fam[2], recommended: i === 0 });
    });
  });
  /* V192 : modèles Signature — un style complet propre à l'activité (police, mise en page, couleurs),
     dessiné dans styles-signature.css. Numéros c69-51 à c69-60 : activité = numéro - 51 (même ordre que ARCHITECTURES). */
  [["c69-51", "fashion", "Streetwear", "Noir et jaune acide, titres massifs, grandes photos produit"],
   ["c69-52", "cafe", "Comptoir", "Papier kraft, ardoise du jour et carte façon comptoir"],
   ["c69-53", "florist", "Atelier floral", "Tons poudrés, titres en italique, photos en arche"],
   ["c69-54", "restaurant", "Bistrot", "Vert profond et or, carte avec prix en pointillés"],
   ["c69-55", "artisan", "Atelier", "Lin naturel et terre cuite, photos encadrées comme des tirages"],
   ["c69-56", "service", "Institut", "Ivoire épuré, typographie fine, lignes aérées"],
   ["c69-57", "grocery", "Marché", "Couleurs franches, étiquettes de prix façon marché"],
   ["c69-58", "tech", "Labo", "Graphite et bleu électrique, fiches produit en liste"],
   ["c69-59", "home", "Nordique", "Blanc cassé et olive, grandes photos arrondies"],
   ["c69-60", "sport", "Arène", "Bleu nuit et orange, titres condensés, étiquettes inclinées"]].forEach(function (x) {
    TEMPLATES.push({ id: x[0], name: ARCHITECTURES[x[1]].name + " · " + x[2], family: "signature", familyName: x[2], architecture: x[1], description: x[3], recommended: false, signature: true });
  });
  /* V279 : modèle Néon — noir profond, vert acide, titres condensés inclinés, grands boutons de contact.
     Proposé pour chaque activité : c69-61 à c69-70 (activité = numéro - 61, même ordre que ARCHITECTURES).
     Dessiné dans styles-neon.css, uniquement sous data-template-style="neon" : aucun autre modèle n'est touché. */
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (61 + i), name: ARCHITECTURES[arch].name + " · Néon", family: "signature", familyName: "Néon", architecture: arch,
      description: "Noir et vert acide, grande photo, titres inclinés, gros boutons de contact", recommended: false, signature: true, style: "neon" });
  });
  /* V306 : deux modèles modernes pour chaque activité, dans l'esprit des sites qui marchent le mieux aujourd'hui
     (grands titres, cartes arrondies, boutons « pilule », grilles type « bento »), dessinés de zéro.
     Lumière (clair) : c69-71 à c69-80 ; Minuit (sombre) : c69-81 à c69-90 (activité = numéro - 71 ou - 81).
     Dessinés dans styles-moderne.css, uniquement sous data-template-style="lumiere" ou "minuit". */
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (71 + i), name: ARCHITECTURES[arch].name + " · Lumière", family: "signature", familyName: "Lumière", architecture: arch,
      description: "Clair et épuré : grands titres, cartes arrondies, boutons pilule", recommended: false, signature: true, style: "lumiere" });
  });
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (81 + i), name: ARCHITECTURES[arch].name + " · Minuit", family: "signature", familyName: "Minuit", architecture: arch,
      description: "Sombre et moderne : reflets dégradés, cartes en verre, grands titres", recommended: false, signature: true, style: "minuit" });
  });
  /* V307 : style « grande enseigne » (codes des sites des grandes marques de sport et de mode, dessiné de zéro) :
     bandeau d'infos en haut, grande photo bord à bord, gros titre en capitales centré, grille produits sans cadre.
     Enseigne (clair) : c69-91 à c69-100 ; Enseigne Noir (sombre) : c69-101 à c69-110.
     Dessinés dans styles-tendance.css, uniquement sous data-template-style="enseigne" ou "enseigne-noir". */
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (91 + i), name: ARCHITECTURES[arch].name + " · Enseigne", family: "signature", familyName: "Enseigne", architecture: arch,
      description: "Comme les grandes marques : grande photo titrée, catégories, carrousel de produits, fiche avec bouton toujours visible", recommended: false, signature: true, style: "enseigne", ton: "clair" });
  });
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (101 + i), name: ARCHITECTURES[arch].name + " · Enseigne Noir", family: "signature", familyName: "Enseigne Noir", architecture: arch,
      description: "Version noire : grande photo titrée, catégories, carrousel de produits, fiche avec bouton toujours visible", recommended: false, signature: true, style: "enseigne-noir", ton: "sombre" });
  });
  /* V309 : structure « Drop » (sorties limitées, façon streetwear) : compte à rebours jusqu'à la prochaine sortie,
     sorties à venir avec « Me prévenir », catalogue en grille nette. Drop (sombre) : c69-111 à c69-120 ;
     Drop Blanc (clair) : c69-121 à c69-130 (activité = numéro - 111 ou - 121). Base commune avec Enseigne
     (styles-tendance.css, structures.css), habillage propre sous data-template-style="drop" ou "drop-clair". */
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (111 + i), name: ARCHITECTURES[arch].name + " · Drop", family: "signature", familyName: "Drop", architecture: arch,
      description: "Sorties limitées : compte à rebours, sorties à venir avec « Me prévenir », grille nette sur fond noir", recommended: false, signature: true, style: "drop", ton: "sombre" });
  });
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (121 + i), name: ARCHITECTURES[arch].name + " · Drop Blanc", family: "signature", familyName: "Drop Blanc", architecture: arch,
      description: "Sorties limitées sur fond clair : compte à rebours, sorties à venir avec « Me prévenir », grille nette", recommended: false, signature: true, style: "drop-clair", ton: "clair" });
  });
  /* V310 : structure « Éditorial » — affichée « Magazine » / « Magazine Nuit » depuis V312, pour ne pas la confondre
     avec la famille classique « Éditorial » (c69-x1). (lookbook, façon marque de créateur) : grands titres à empattements, grande photo
     d'ambiance avec le produit mis en avant, texte de la maison, catalogue aéré en quinconce, avis client en citation.
     Éditorial (clair, tons chauds) : c69-131 à c69-140 ; Éditorial Nuit (sombre) : c69-141 à c69-150
     (activité = numéro - 131 ou - 141). Base commune avec Enseigne, habillage sous data-template-style="edito" ou "edito-nuit". */
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (131 + i), name: ARCHITECTURES[arch].name + " · Magazine", family: "signature", familyName: "Magazine", architecture: arch,
      description: "Comme un magazine : grands titres élégants, photo d'ambiance, catalogue aéré, tons chauds", recommended: false, signature: true, style: "edito", ton: "clair" });
  });
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (141 + i), name: ARCHITECTURES[arch].name + " · Magazine Nuit", family: "signature", familyName: "Magazine Nuit", architecture: arch,
      description: "Comme un magazine, version sombre : grands titres élégants, photo d'ambiance, catalogue aéré", recommended: false, signature: true, style: "edito-nuit", ton: "sombre" });
  });
  /* V311 : structure « Appli rapide » (café, restaurant, épicerie, commande en quelques gestes) : recherche en premier,
     mode de réception (livraison, retrait…) choisi dès l'accueil, rayons en vignettes, carte en liste avec photo à droite,
     barre panier flottante. Appli (clair) : c69-151 à c69-160 ; Appli Nuit (sombre) : c69-161 à c69-170
     (activité = numéro - 151 ou - 161). Base commune avec Enseigne, habillage sous data-template-style="appli" ou "appli-nuit". */
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (151 + i), name: ARCHITECTURES[arch].name + " · Appli", family: "signature", familyName: "Appli", architecture: arch,
      description: "Comme une appli de commande : recherche, livraison ou retrait dès l'accueil, carte en liste, panier flottant", recommended: false, signature: true, style: "appli", ton: "clair" });
  });
  Object.keys(ARCHITECTURES).forEach(function (arch, i) {
    TEMPLATES.push({ id: "c69-" + (161 + i), name: ARCHITECTURES[arch].name + " · Appli Nuit", family: "signature", familyName: "Appli Nuit", architecture: arch,
      description: "Appli de commande en version sombre : recherche, livraison ou retrait dès l'accueil, carte en liste, panier flottant", recommended: false, signature: true, style: "appli-nuit", ton: "sombre" });
  });
  /* V307 : ton de chaque modèle à couleurs fixes, pour le filtre « Clairs / Sombres » de la gestion
     (les autres suivent les couleurs choisies par le commerçant). */
  TEMPLATES.forEach(function (t) {
    if (t.ton) return;
    if (t.style === "neon" || t.style === "minuit") t.ton = "sombre";
    else if (t.style === "lumiere") t.ton = "clair";
    else if (t.signature && !t.style) t.ton = ({ fashion: "sombre", cafe: "sombre", florist: "clair", restaurant: "sombre", service: "clair", grocery: "sombre" })[t.architecture] || "";
  });
  function getSector(id) { return SECTOR_ARCH[id] || "grocery"; }
  function getWorkflow(sectorOrArchitecture) {
    var arch = ARCHITECTURES[sectorOrArchitecture] ? sectorOrArchitecture : getSector(sectorOrArchitecture);
    var profile = ARCHITECTURES[arch];
    return profile ? JSON.parse(JSON.stringify(profile.workflow)) : null;
  }
  function getTemplate(id) { return TEMPLATES.filter(function (t) { return t.id === id; })[0] || CUSTOM.filter(function (t) { return t.id === id; })[0] || null; }
  function saveCustom(t) {
    var idx = CUSTOM.findIndex(function (x) { return x.id === t.id; });
    if (idx >= 0) CUSTOM[idx] = t; else CUSTOM.push(t);
    if (!persistCustom()) throw new Error("Stockage local indisponible ou saturé.");
    refreshList(); return t;
  }
  function createCustom(data, sourceId) {
    var source = sourceId ? getTemplate(sourceId) : null;
    var arch = data.architecture || (source && source.architecture) || "cafe";
    var family = data.family || (source && source.family) || "editorial";
    if (!ARCHITECTURES[arch] || !FAMILIES.some(function (f) { return f[0] === family; })) throw new Error("Architecture ou style invalide.");
    var id = "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    return saveCustom({ id:id, name:String(data.name || (source ? source.name + " — copie" : "Nouveau modèle")).trim().slice(0,80), family:family, familyName:(FAMILIES.filter(function(f){return f[0]===family;})[0]||[])[1] || family, architecture:arch, description:String(data.description || (source && source.description) || "Modèle personnalisé").trim().slice(0,180), recommended:false, custom:true, status:"draft", version:1, sectors:Array.isArray(data.sectors) ? data.sectors : [] });
  }
  function updateCustom(id, data) {
    var t = CUSTOM.filter(function (x) { return x.id === id; })[0];
    if (!t) throw new Error("Modèle personnalisé introuvable.");
    if (data.name !== undefined) t.name = String(data.name).trim().slice(0,80);
    if (data.description !== undefined) t.description = String(data.description).trim().slice(0,180);
    if (data.architecture && ARCHITECTURES[data.architecture]) t.architecture = data.architecture;
    if (data.family && FAMILIES.some(function(f){return f[0]===data.family;})) { t.family=data.family; t.familyName=FAMILIES.filter(function(f){return f[0]===data.family;})[0][1]; }
    if (data.status && ["draft","published","archived"].indexOf(data.status) >= 0) t.status = data.status;
    if (data.sectors) t.sectors = data.sectors;
    t.version = (t.version || 1) + 1;
    saveCustom(t); return t;
  }
  function duplicateCustom(id) {
    var t = getTemplate(id); if (!t) throw new Error("Modèle introuvable.");
    return createCustom({name:t.name + " — copie", description:t.description, architecture:t.architecture, family:t.family, sectors:t.sectors || []}, id);
  }
  function archiveCustom(id) { return updateCustom(id, {status:"archived"}); }
  function apply(sector, templateId) {
    var arch = getSector(sector);
    var t = getTemplate(templateId);
    if (t) arch = t.architecture;
    var profile = ARCHITECTURES[arch];
    var root = document.documentElement;
    root.setAttribute("data-storefront", arch);
    root.setAttribute("data-template-family", t ? t.family : "editorial");
    root.setAttribute("data-template-id", t ? t.id : "auto-" + (sector || "general"));
    root.setAttribute("data-storefront-card", profile.card);
    if (t && t.style) root.setAttribute("data-template-style", t.style); else if (root.removeAttribute) root.removeAttribute("data-template-style");
    if (!templateId || !t) root.setAttribute("data-catalog-layout", profile.layout);
    return { architecture: arch, profile: profile, template: t };
  }
  refreshList();
  window.Corner69Templates = { architectures: ARCHITECTURES, sectorArchitecture: SECTOR_ARCH, families: FAMILIES, list: TEMPLATES, getSector: getSector, getWorkflow: getWorkflow, get: getTemplate, apply: apply, custom: function(){return CUSTOM.slice();}, create: createCustom, update: updateCustom, duplicate: duplicateCustom, archive: archiveCustom, refresh: refreshList, recordSelection: recordSelection, history: getHistory, rollbackSelection: rollbackSelection };
})();
