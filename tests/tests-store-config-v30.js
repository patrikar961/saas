const fs = require("fs");
const vm = require("vm");
const path = require("path");
const root = require("path").resolve(__dirname, "..");
const store = new Map([
  ["corner69.reglages.demo", JSON.stringify({theme:"cacao", infos:{secteur:"restaurant", catalogue_layout:"premium", template_id:"demo-template"}})],
  ["corner69.theme", JSON.stringify("nuit-cafe")],
  ["corner69.catalogue.layout", JSON.stringify("grid")],
  ["corner69.template.design.v1.demo-template", JSON.stringify({primary:"#112233",accent:"#abcdef",background:"#fefefe",text:"#111111",blockBackground:"#ffffff",secondary:"#666666",blockBorder:"#dddddd",font:"serif",titleSize:30,bodySize:14,buttonStyle:"pill",buttonRadius:12,blockSpacing:20,blockRadius:16,blockMargin:4,productColumns:"2",workflowPosition:"after",showWorkflow:false})]
]);
const props = {};
const attrs = {};
const rootEl = {style:{setProperty:(k,v)=>props[k]=v},setAttribute:(k,v)=>attrs[k]=v};
const document = {documentElement:rootEl,querySelector:()=>null};
const context = {
  window:{Corner69Theme:{secteurs:{restaurant:{palette:"cacao",layout:"elegant"}},appliquer:(v)=>{context.appliedTheme=v;}}},
  document, localStorage:{getItem:k=>store.has(k)?store.get(k):null},
  JSON, String, Number, Math, isFinite
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,"docs/template-design.js"),"utf8"),context);
vm.runInContext(fs.readFileSync(path.join(root,"docs/store-config.js"),"utf8"),context);
const result = context.window.Corner69StoreConfig.apply();
function ok(condition,message){if(!condition)throw new Error(message);console.log("PASS V30 — "+message);}
ok(result.theme==="cacao" && context.appliedTheme==="cacao","configuration partagée applique le thème enregistré");
ok(result.layout==="premium" && attrs["data-catalog-layout"]==="premium","configuration partagée applique la disposition enregistrée");
ok(result.sector==="restaurant" && attrs["data-sector"]==="restaurant","secteur enregistré propagé aux interfaces");
ok(props["--c-accent"]==="#abcdef" && props["--c-fond"]==="#fefefe","couleurs du studio appliquées au rendu réel");
ok(props["--c-font-boutique"].includes("Georgia") && props["--c-product-columns"]==="2","typographie et colonnes du studio appliquées");
ok(attrs["data-corner69-workflow"]==="hidden" && attrs["data-corner69-workflow-position"]==="after","visibilité et position du parcours métier appliquées");
