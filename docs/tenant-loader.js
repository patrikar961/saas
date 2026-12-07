/* CORNER69 V36 — résolution publique de boutique par slug ou domaine.
   IMPORTANT : le runtime multi-tenant métier reste volontairement fermé
   jusqu'à la migration tenant-aware des tables/RPC et à la recette RLS. */
(function(){"use strict";
  var cfg=window.CORNER69_TENANT_CONFIG||{};
  var params=new URLSearchParams(location.search);
  var slug=params.get("boutique")||"";
  var host=String(location.hostname||"").toLowerCase();
  var base=String(cfg.platformBaseDomain||"").toLowerCase();
  var local=/^(localhost|127\.0\.0\.1)$/.test(host);
  var rootHost=base&&(host===base||host==="www."+base);
  var pagesHost=/\.github\.io$/.test(host);
  var notConfigured=/VOTRE/i.test(String(cfg.centralUrl||""))||!cfg.centralPublishableKey||/VOTRE/i.test(String(cfg.centralPublishableKey||""));
  var shouldResolve=!!slug||(!local&&!rootHost&&!pagesHost&&!notConfigured);
  var path=location.pathname.toLowerCase();
  var common=["catalog.js","config.js","supabase.js","theme.js","template-design.js?v=36","store-config.js?v=36"];
  var pages={
    "gestion.html":["gestion.js?v=36","demo-mode.js?v=36"],
    "livreur.html":["nav.js","livreur.js?v=36","demo-mode.js?v=36"],
    "reglages.html":["storefront-templates.js?v=210","reglages.js?v=36","demo-mode.js?v=36"],
    "index.html":["storefront-templates.js","contacts.js","paiement.js","app.js?v=36","demo-mode.js?v=36"]
  };
  var page=Object.keys(pages).find(function(name){return path.endsWith("/"+name)||path===name;})||"index.html";
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function afficherErreur(message,titre){document.body.innerHTML='<main style="max-width:620px;margin:12vh auto;padding:24px;font:16px system-ui;color:#f5f5f5;background:#171717;border-radius:16px"><h1>'+escapeHtml(titre||"Boutique indisponible")+'</h1><p>'+escapeHtml(message)+'</p><p>Contacte le propriétaire de cette boutique.</p></main>';}
  function charger(urls){return urls.reduce(function(p,src){return p.then(function(){return new Promise(function(resolve,reject){var s=document.createElement("script");s.src=src;s.onload=resolve;s.onerror=function(){reject(new Error("Impossible de charger "+src));};document.body.appendChild(s);});});},Promise.resolve());}
  function demarrer(){charger(common.concat(pages[page])).catch(function(e){afficherErreur(e.message);});}
  if(!shouldResolve){window.CORNER69_TENANT=null;demarrer();return;}
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.centralUrl||"")||!cfg.centralPublishableKey){afficherErreur("Le résolveur central n'est pas configuré. L'administrateur doit installer tenant-config.js.");return;}
  var fn=cfg.resolveFunction||"boutique-resolve";
  var query=slug?"slug="+encodeURIComponent(slug):"host="+encodeURIComponent(host);
  fetch(cfg.centralUrl.replace(/\/$/,"")+"/functions/v1/"+fn+"?"+query,{headers:{apikey:cfg.centralPublishableKey,Authorization:"Bearer "+cfg.centralPublishableKey}})
    .then(function(r){return r.json().then(function(d){if(!r.ok){var e=new Error(d.error||"Boutique introuvable.");e.code=d.code;e.data=d;throw e;}return d;});})
    .then(function(d){if(!d.boutique||d.runtime_ready!==true)throw new Error("Le moteur central de cette boutique n'est pas encore activé.");
      window.CORNER69_TENANT=d.boutique;
      window.URL_BASE=cfg.centralUrl.replace(/\/$/,"");
      window.CLE_PUBLIQUE=cfg.centralPublishableKey;
      document.documentElement.setAttribute("data-corner69-store",d.boutique.slug);
      document.title=d.boutique.nom+" — CORNER69";
      // Ne pas poursuivre tant que les RPC métier ne sont pas explicitement
      // tenant-aware. Le flag runtime_ready n'est activé qu'après leur recette.
      return charger(common.concat(pages[page]));
    }).catch(function(e){
      var msg=e.message||"Impossible de charger cette boutique.";
      var title=e.code==="TENANT_RUNTIME_NOT_READY"?"Boutique en préparation":"Boutique indisponible";
      afficherErreur(msg,title);
    });
})();
