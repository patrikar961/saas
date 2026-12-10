/* SHOPTAVITRINE V29 — persistance isolée des personnalisations visuelles.
   Ce module ne lit et n'écrit que les clés corner69.template.design.v1.*. */
(function () {
  "use strict";
  var DEFAULTS = {
    primary: "#302c29", secondary: "#74675a", accent: "#9a6a43",
    background: "#f3efe8", text: "#26221e", blockBackground: "#ffffff", blockBorder: "#d5cec3",
    font: "system", titleSize: 28, bodySize: 12, buttonRadius: 8,
    buttonStyle: "rounded", blockSpacing: 16, blockRadius: 10, blockMargin: 0,
    productColumns: "3", workflowPosition: "before", showWorkflow: true
  };
  var COLORS = ["primary", "secondary", "accent", "background", "text", "blockBackground", "blockBorder"];
  function key(id) { return "corner69.template.design.v1." + String(id || ""); }
  function normalize(raw) {
    var out = {}, source = raw && typeof raw === "object" ? raw : {};
    Object.keys(DEFAULTS).forEach(function (k) { out[k] = source[k] !== undefined ? source[k] : DEFAULTS[k]; });
    COLORS.forEach(function (k) { if (!/^#[0-9a-f]{6}$/i.test(String(out[k]))) out[k] = DEFAULTS[k]; });
    if (["system", "serif", "sans", "mono"].indexOf(out.font) < 0) out.font = "system";
    if (["rounded", "pill", "square"].indexOf(out.buttonStyle) < 0) out.buttonStyle = "rounded";
    if (["2", "3"].indexOf(String(out.productColumns)) < 0) out.productColumns = "3";
    if (["before", "after"].indexOf(out.workflowPosition) < 0) out.workflowPosition = "before";
    ["titleSize", "bodySize", "buttonRadius", "blockSpacing", "blockRadius", "blockMargin"].forEach(function (k) {
      var n = Number(out[k]); if (!isFinite(n)) n = DEFAULTS[k];
      var limits = {titleSize:[18,42], bodySize:[10,18], buttonRadius:[0,28], blockSpacing:[8,32], blockRadius:[0,24], blockMargin:[0,24]};
      out[k] = Math.max(limits[k][0], Math.min(limits[k][1], n));
    });
    out.showWorkflow = out.showWorkflow !== false;
    return out;
  }
  function load(id) {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(key(id)) || "null"); } catch (e) { raw = null; }
    return normalize(raw);
  }
  function save(id, design) {
    if (!id) throw new Error("Identifiant de template manquant.");
    var value = normalize(design), serialized = JSON.stringify(value), storageKey = key(id);
    localStorage.setItem(storageKey, serialized);
    if (localStorage.getItem(storageKey) !== serialized) throw new Error("La vérification après écriture a échoué.");
    return value;
  }
  function reset(id) {
    if (!id) throw new Error("Identifiant de template manquant.");
    var storageKey = key(id);
    localStorage.removeItem(storageKey);
    if (localStorage.getItem(storageKey) !== null) throw new Error("La suppression locale n'a pas été confirmée.");
    return normalize(null);
  }
  window.Corner69TemplateDesign = { defaults: DEFAULTS, key: key, normalize: normalize, load: load, save: save, reset: reset };
})();
