/* CORNER69 V30 — source commune de configuration d'affichage.
   Lit les réglages de la boutique, puis applique le thème, le catalogue
   et le studio visuel sur toutes les interfaces qui chargent ce module.
   Le stockage reste local en mode démo : aucune promesse de synchronisation. */
(function () {
  "use strict";
  var KEY = "corner69.reglages.demo";
  function parse(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; }
  }
  function lire() {
    var saved = parse(KEY) || {};
    var secteur = (saved.infos && saved.infos.secteur) || (window.CORNER69_TENANT && window.CORNER69_TENANT.secteur) || "cafe";
    var profil = window.Corner69Theme && window.Corner69Theme.secteurs[secteur];
    var theme = saved.theme || parse("corner69.theme") || (profil && profil.palette) || "nuit-cafe";
    var layout = (saved.infos && saved.infos.catalogue_layout) ||
      parse("corner69.catalogue.layout") || (profil && profil.layout) || "grid";
    return { settings: saved, sector: secteur, theme: theme, layout: layout,
      templateId: (saved.infos && saved.infos.template_id) || (window.CORNER69_TENANT && window.CORNER69_TENANT.template_id) || "" };
  }
  function appliquerDesign(id) {
    if (!id || !window.Corner69TemplateDesign) return null;
    var d = window.Corner69TemplateDesign.load(id), root = document.documentElement, s = root.style;
    var fonts = {system:"system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      serif:"Georgia, 'Times New Roman', serif", sans:"Arial, Helvetica, sans-serif",
      mono:"'Courier New', monospace"};
    s.setProperty("--c-fond", d.background);
    s.setProperty("--c-carte", d.blockBackground);
    s.setProperty("--c-carte2", d.blockBackground);
    s.setProperty("--c-texte", d.text);
    s.setProperty("--c-doux", d.secondary);
    s.setProperty("--c-accent", d.accent);
    s.setProperty("--c-degrade", d.primary);
    s.setProperty("--c-bordure", d.blockBorder);
    s.setProperty("--c-font-boutique", fonts[d.font] || fonts.system);
    s.setProperty("--c-titre-taille", d.titleSize + "px");
    s.setProperty("--c-texte-taille", d.bodySize + "px");
    s.setProperty("--c-bouton-rayon", (d.buttonStyle === "pill" ? 999 : d.buttonStyle === "square" ? 0 : d.buttonRadius) + "px");
    s.setProperty("--c-bloc-rayon", d.blockRadius + "px");
    s.setProperty("--c-bloc-espace", d.blockSpacing + "px");
    s.setProperty("--c-bloc-marge", d.blockMargin + "px");
    s.setProperty("--c-product-columns", String(d.productColumns));
    root.setAttribute("data-corner69-template-design", id);
    root.setAttribute("data-corner69-workflow", d.showWorkflow ? "visible" : "hidden");
    root.setAttribute("data-corner69-workflow-position", d.workflowPosition);
    root.setAttribute("data-corner69-product-columns", String(d.productColumns));
    return d;
  }
  function appliquer(source) {
    var current = lire(), settings = source || current.settings;
    var secteur = (settings.infos && settings.infos.secteur) || current.sector;
    var profil = window.Corner69Theme && window.Corner69Theme.secteurs[secteur];
    var theme = settings.theme || current.theme || (profil && profil.palette) || "nuit-cafe";
    var layout = (settings.infos && settings.infos.catalogue_layout) || current.layout;
    document.documentElement.setAttribute("data-sector", secteur);
    if (window.Corner69Theme) window.Corner69Theme.appliquer(theme);
    document.documentElement.setAttribute("data-catalog-layout", layout || "grid");
    var id = (settings.infos && settings.infos.template_id) || current.templateId || (window.CORNER69_TENANT && window.CORNER69_TENANT.template_id);
    appliquerDesign(id);
    return {settings:settings, sector:secteur, theme:theme, layout:layout, templateId:id};
  }
  window.Corner69StoreConfig = { read:lire, apply:appliquer, applyDesign:appliquerDesign };
})();
