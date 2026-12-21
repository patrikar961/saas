(function(){"use strict";
  var cfg=window.CORNER69_ADMIN_CONFIG||{},token="",$=function(id){return document.getElementById(id);};
  /* V281 : la session sert aussi au bloc « Alertes sur ce téléphone » (admin-alertes.js). */
  window.STVAdmin={jeton:function(){return token;}};
  var notice=$("notice"),login=$("login"),app=$("app"),stores=$("stores");
  function say(msg,bad){msg=String(msg||"");if(/RLS|runtime/i.test(msg))msg="Activation impossible : cette boutique n'est pas encore prête. Elle peut rester en brouillon.";else if(/supabase|PLATFORM_|ADMIN_USER_IDS|secret serveur/i.test(msg))msg="Service d'administration indisponible pour le moment.";notice.textContent=msg;notice.style.borderColor=bad?"#a94b4b":"#53633a";}
  function ready(){return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.supabaseUrl||"")&&!!cfg.publishableKey;}
  function api(path,body){return fetch(cfg.supabaseUrl+path,{method:body?"POST":"GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.msg||d.message||d.error_description||d.error||"Erreur serveur "+r.status);return d;});}
  function admin(body){return fetch(cfg.supabaseUrl+"/functions/v1/"+(cfg.functionName||"admin-boutiques"),{method:body?"POST":"GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok){var err=new Error(d.error||"Erreur administration "+r.status);err.statut=r.status;throw err;}return d;});}
  function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  /* V229 : boutiques inscrites qui attendent leur règlement (paiement en ligne pas encore ouvert) — en tête de liste. */
  function aEncaisser(items){var l=items.filter(function(b){var a=abos[b.slug];return a&&a.offre==="aucune"&&b.statut!=="archivee"&&b.statut!=="suspendue";});if(!l.length)return "";
    return '<section class="a-encaisser" aria-label="À encaisser"><h3>📥 À encaisser ('+l.length+')</h3><p>Ces commerçants se sont inscrits et attendent votre réponse pour régler leur offre. Une fois payé, ouvrez leur boutique pour la durée réglée.</p><ul>'+
      l.map(function(b){return '<li><b>'+esc(b.nom)+'</b> <small>'+esc(b.slug)+' · inscrit le '+esc(dateFr(b.cree_le))+'</small><br><a href="mailto:'+esc(b.owner_email||"")+'?subject='+encodeURIComponent("Votre boutique "+b.nom+" sur ShopTavitrine")+'">'+esc(b.owner_email||"")+'</a></li>';}).join("")+
      '</ul><p class="a-encaisser__aide">Sur sa fiche, ouvrez « Réglages et informations avancées » : le bouton « Offrir la Complète » ouvre la boutique (7 à 90 jours). Chaque nouvel ajout s’ajoute à la date déjà prévue.</p></section>';}
  var selectedStoreSlug="";
  function normaliserRecherche(v){return String(v||"").toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();}
  function etatAttention(b){return b.statut!=="active"||b.central_runtime_status!=="ready"||(b.domains||[]).some(function(d){return d.kind==="custom_domain"&&d.statut!=="verified";});}
  function mettreAJourSelectBoutiques(items){
    var sel=$("storeSelect"),current=selectedStoreSlug;
    var ordered=(items||[]).slice().sort(function(a,b){return String(a.nom||a.slug).localeCompare(String(b.nom||b.slug),"fr");});
    sel.innerHTML='<option value="">Toutes les boutiques ('+ordered.length+')</option>'+ordered.map(function(b){return '<option value="'+esc(b.slug)+'">'+esc(b.nom||b.slug)+' · '+esc(b.slug)+' · '+esc(b.statut||"")+'</option>';}).join("");
    sel.value=ordered.some(function(b){return b.slug===current;})?current:"";
    selectedStoreSlug=sel.value;
  }
  function afficher(items){
    var q=normaliserRecherche($("storeSearch").value),status=$("storeStatus").value,selected=$("storeSelect").value;
    selectedStoreSlug=selected;
    var filtered=(items||[]).filter(function(b){
      if(selected&&b.slug!==selected)return false;
      if(q){
        var hay=[b.nom,b.slug,b.owner_email,b.secteur,b.template_id].concat((b.domains||[]).map(function(d){return d.hostname;})).join(" ");
        if(normaliserRecherche(hay).indexOf(q)<0)return false;
      }
      if(status==="active"&&b.statut!=="active")return false;
      if(status==="attention"&&!etatAttention(b))return false;
      if(status==="a_encaisser"){var pa=abos[b.slug];if(!pa||pa.offre!=="aucune"||b.statut==="archivee"||b.statut==="suspendue")return false;}
      if(status==="impayee"){var pi=abos[b.slug];if(!pi||pi.statut!=="impayee")return false;}
      if(status==="suspendue"&&b.statut!=="suspendue")return false;
      if(status==="brouillon"&&b.statut!=="brouillon")return false;
      if(status==="archivee"&&b.statut!=="archivee")return false;
      return true;
    });
    var total=(items||[]).length,active=(items||[]).filter(function(b){return b.statut==="active";}).length,attention=(items||[]).filter(etatAttention).length,archives=(items||[]).filter(function(b){return b.statut==="archivee";}).length,encaisser=(items||[]).filter(function(b){var a=abos[b.slug];return a&&a.offre==="aucune"&&b.statut!=="archivee"&&b.statut!=="suspendue";}).length,impayees=(items||[]).filter(function(b){return abos[b.slug]&&abos[b.slug].statut==="impayee";}).length;
    $("storeMetrics").innerHTML='<button type="button" class="store-metric" data-store-filter=""><span>Portefeuille</span><b>'+total+'</b><small>Toutes les boutiques</small></button><button type="button" class="store-metric" data-store-filter="active"><span>Actives</span><b>'+active+'</b><small>En service</small></button><button type="button" class="store-metric store-metric--attention" data-store-filter="attention"><span>À vérifier</span><b>'+attention+'</b><small>Statut ou domaine à contrôler</small></button><button type="button" class="store-metric" data-store-filter="archivee"><span>Archivées</span><b>'+archives+'</b><small>Hors portefeuille actif</small></button><button type="button" class="store-metric" data-store-filter="a_encaisser"><span>À encaisser</span><b>'+encaisser+'</b><small>Offre non réglée</small></button><button type="button" class="store-metric store-metric--attention" data-store-filter="impayee"><span>Paiement en retard</span><b>'+impayees+'</b><small>Abonnement impayé</small></button>';
    $("storeResultCount").textContent=filtered.length+" boutique(s) affichée(s) sur "+total;
    stores.innerHTML=aEncaisser(filtered)+(filtered.length?filtered.map(function(b){
      var domains=(b.domains||[]).map(function(d){return esc(d.hostname)+" · "+esc(d.statut)+(d.is_primary?" · principal":"");}).join("<br>");
      var domainAttention=(b.domains||[]).some(function(d){return d.statut!=="verified";});
      var alertText=b.statut!=="active"?"Statut : "+b.statut:(b.central_runtime_status!=="ready"?"Infrastructure : "+(b.central_runtime_status||"à vérifier"):(domainAttention?"Domaine à vérifier":"Aucune alerte de statut détectée"));
      var verified=(b.domains||[]).find(function(d){return d.kind==="custom_domain"&&d.statut==="verified";})||(b.domains||[]).find(function(d){return d.statut==="verified";});
      var mail=b.owner_email||"";
      return '<article class="store'+(selected&&selected===b.slug?' store--selected':'')+'" data-store-card="'+esc(b.slug)+'"><div class="storetop"><div><b>'+esc(b.nom)+'</b><small>'+esc(b.slug)+' · '+esc(b.secteur)+'</small></div><span class="status">'+esc(b.statut)+'</span></div><div class="store-summary"><span>👤 '+(mail?'<a href="mailto:'+esc(mail)+'">'+esc(mail)+'</a>':'Email non renseigné')+'</span><span class="store-health '+(etatAttention(b)?"store-health--attention":"")+'">'+(etatAttention(b)?"À contrôler":"En ordre")+' · '+esc(alertText)+'</span><span class="store-subscription">Abonnement : <b>'+texteAbo(abos[b.slug])+'</b></span></div><div class="store-actions store-actions--primary"><button type="button" data-edit="'+esc(b.slug)+'">Modifier la fiche</button>'+(verified?' <a class="store-link" href="https://'+encodeURIComponent(verified.hostname)+'" target="_blank" rel="noopener">Voir la boutique ↗</a>':"")+(b.assistance_fin?' <a class="store-link" href="gestion.html?boutique='+encodeURIComponent(b.slug)+'" target="_blank" rel="noopener">Ouvrir sa gestion ↗</a>':"")+'</div><details class="store-details"><summary>Réglages et informations avancées <span>Domaines · Telegram · modèles · liens légaux</span></summary><div class="store-details__body"><div class="store-facts"><p><b>Domaines</b><br>'+domains+'</p><p><b>Infrastructure</b><br>'+esc(({ready:"Prête",migration_pending:"En préparation",blocked:"Bloquée"})[b.central_runtime_status]||"À vérifier")+'</p><p><b>Telegram</b><br>'+(b.telegram_active?'@'+esc(b.telegram_bot_username||"configuré"):"Non configuré")+' · '+esc(b.telegram_mode||"off")+(b.telegram_shared_allowed===false?" · bot partagé refusé":"")+'</p><p><b>Modèle</b><br>'+esc(b.template_id?nomModele(b.template_id):"Automatique")+esc(({activite:" · choix limité à son activité",attribue:" · modèle imposé"})[b.modeles_autorises]||"")+'</p><p><b>Assistance</b><br>'+(b.assistance_fin?'Autorisée jusqu’au '+esc(new Date(b.assistance_fin).toLocaleString("fr-FR",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"})):"Non autorisée par le commerçant")+'</p></div><div class="legal-switches"><b>Liens légaux visibles sur la boutique</b>'+[['mentions',"Mentions légales"],['cgv',"CGV"],['confidentialite',"Confidentialité"]].map(function(x){return '<label class="checkline"><input type="checkbox" data-legal-link="'+x[0]+'" data-slug="'+esc(b.slug)+'"'+((!b.liens_legaux||b.liens_legaux[x[0]]!==false)?" checked":"")+'> '+x[1]+'</label>';}).join("")+'</div><div class="store-actions store-actions--secondary">'+boutonsAbo(b.slug)+'</div></div></details></article>';
    }).join(""):'<div class="store-empty"><b>Aucune boutique trouvée.</b><p>Essaie un autre nom, identifiant, email ou filtre.</p><button type="button" class="secondary" id="emptyReset">Effacer les filtres</button></div>');
  }
  var cache=[],abos={};
  /* V189 : galerie des modèles de vitrine (proposé aux commerçants / conseillé) et modèle attribué choisi dans une liste. */
  var modelesReg={},filtreArch="";
  function TPL(){return window.Corner69Templates||null;}
  function nomModele(id){var t=TPL()&&TPL().get(id);return t?t.name:String(id||"");}
  function remplirSelectModeles(){var sel=$("template"),T=TPL();if(!T||sel.querySelector("optgroup"))return;
    Object.keys(T.architectures).forEach(function(a){var g=document.createElement("optgroup");g.label=T.architectures[a].name;
      T.list.filter(function(t){return !t.custom&&t.architecture===a;}).forEach(function(t){var o=document.createElement("option");o.value=t.id;o.textContent=t.familyName+" ("+t.id+")";g.appendChild(o);});sel.appendChild(g);});}
  function nettoyerLibres(){Array.prototype.forEach.call($("template").querySelectorAll("[data-libre]"),function(o){o.remove();});}
  function choisirModele(v){var sel=$("template");v=String(v||"");nettoyerLibres();
    if(!Array.prototype.some.call(sel.options,function(o){return o.value===v;})){var o=document.createElement("option");o.value=v;o.textContent=v+" (identifiant conservé)";o.setAttribute("data-libre","1");sel.appendChild(o);}
    sel.value=v;}
  function regle(id){return modelesReg[id]||{propose:true,conseille:false};}
  function afficherGalerie(){var T=TPL(),zone=$("galerieListe"),filtres=$("galerieFiltres");if(!T||!zone)return;
    filtres.innerHTML=[["","Toutes"]].concat(Object.keys(T.architectures).map(function(a){return [a,T.architectures[a].name];})).map(function(f){return '<button type="button" data-g-arch="'+esc(f[0])+'" aria-pressed="'+(f[0]===filtreArch)+'">'+esc(f[1])+'</button>';}).join("");
    var liste=T.list.filter(function(t){return !t.custom&&(!filtreArch||t.architecture===filtreArch);});
    zone.innerHTML=liste.map(function(t){var r=regle(t.id),n=cache.filter(function(b){return b.template_id===t.id;}).length;
      return '<article class="g-carte'+(r.propose?'':' off')+'"><div class="g-apercu g-apercu--'+esc(t.family)+'"><i></i><i></i><i></i><i></i><i></i><i></i></div><b>'+(r.propose&&r.conseille?'⭐ ':'')+esc(t.name)+'</b><small>'+esc(t.description)+' · '+esc(t.id)+'</small>'+
        (n?'<span class="g-usage">Attribué à '+n+' boutique'+(n>1?'s':'')+'</span>':'')+
        '<label class="checkline"><input type="checkbox" data-g-propose="'+esc(t.id)+'"'+(r.propose?' checked':'')+'> Proposé aux commerçants</label>'+
        '<label class="checkline"><input type="checkbox" data-g-conseille="'+esc(t.id)+'"'+(r.conseille&&r.propose?' checked':'')+(r.propose?'':' disabled')+'> ⭐ Conseillé</label></article>';}).join("");}
  function lireModeles(l){modelesReg={};(l||[]).forEach(function(m){modelesReg[m.template_id]={propose:m.propose!==false,conseille:m.conseille===true};});}
  document.addEventListener("click",function(e){var f=e.target.closest("[data-g-arch]");if(!f)return;filtreArch=f.getAttribute("data-g-arch");afficherGalerie();});
  document.addEventListener("change",function(e){var c=e.target.closest("[data-g-propose],[data-g-conseille]");if(!c)return;
    var id=c.getAttribute("data-g-propose")||c.getAttribute("data-g-conseille"),carte=c.closest(".g-carte");
    var pr=carte.querySelector("[data-g-propose]").checked,co=carte.querySelector("[data-g-conseille]").checked;
    Array.prototype.forEach.call(carte.querySelectorAll("input"),function(i){i.disabled=true;});
    admin({action:"modele",template_id:id,propose:pr,conseille:pr&&co}).then(function(d){lireModeles(d.modeles);afficherGalerie();say(nomModele(id)+(pr?(pr&&co?" : proposé et conseillé.":" : proposé aux commerçants."):" : retiré de la galerie des commerçants."),false);})
      .catch(function(err){afficherGalerie();say(err.message,true);});});
  /* V177 : abonnement de chaque boutique (essai, payé, résilié, accès libre) et prolongation d'essai. */
  function dateFr(iso){var d=new Date(iso);return isNaN(d.getTime())?"":d.toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});}
  /* V187 : offre (Essentielle 350 € une fois / Complète 450 € + 50 €/mois) et demandes de maintenance. */
  function texteAbo(a){if(!a)return "…";if(a.statut==="libre")return "⭐ Complète — accès libre (sans paiement)"+demandesAbo(a);
    var t;
    if(a.offre==="aucune")t="<b>🔒 offre "+(a.offre_choisie==="essentielle"?"Essentielle":"Complète")+" pas encore réglée — vitrine fermée</b>";
    else if(a.offre==="essentielle")t="✅ Essentielle (payée)"+(a.statut==="resiliee"?" — mensualité Complète arrêtée":"");
    else if(a.statut==="essai")t="⭐ Complète offerte jusqu'au "+esc(dateFr(a.essai_fin));
    else if(a.statut==="impayee")t="<b>⭐ Complète — mensualité en retard</b>";
    else t="⭐ Complète"+(a.periode_fin?" — prochaine mensualité le "+esc(dateFr(a.periode_fin)):"");
    return t+demandesAbo(a);}
  function demandesAbo(a){var m=a&&a.maintenance||[];if(!m.length)return "";
    return '<ul class="abo-maint">'+m.map(function(d){return '<li>🛠️ '+esc(d.demande)+' <small>('+esc(dateFr(d.le))+(d.payee?" · payée 50 €":" · incluse")+')</small> <button type="button" data-traiter="'+esc(d.id)+'">Marquer traitée</button></li>';}).join("")+'</ul>';}
  function boutonsAbo(slug){var a=abos[slug];if(!a||a.statut==="libre"||a.offre==="complete"&&a.statut!=="essai")return "";
    return ' <span class="abo-prolonger"><select data-jours="'+esc(slug)+'" aria-label="Durée de la prolongation"><option value="7">7 jours</option><option value="14" selected>14 jours</option><option value="30">30 jours</option><option value="60">60 jours</option><option value="90">90 jours</option></select> <button type="button" data-prolonger="'+esc(slug)+'">Offrir la Complète</button></span>';}
  function aboCall(body){return fetch(cfg.supabaseUrl+"/functions/v1/admin-abonnements",{method:body?"POST":"GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok){var e=new Error(d.error||"Erreur "+r.status);e.statut=r.status;throw e;}return d;});}
  function chargerAbos(){return aboCall().then(function(d){abos={};(d.abonnements||[]).forEach(function(a){abos[a.slug]=a;});afficher(cache);}).catch(function(){abos={};});}
  stores.addEventListener("click",function(e){var tr=e.target.closest("[data-traiter]");if(!tr)return;tr.disabled=true;
    aboCall({action:"traiter",id:tr.getAttribute("data-traiter")}).then(function(){say("Demande marquée comme traitée.",false);return chargerAbos();}).catch(function(err){tr.disabled=false;say(err.message||"Action impossible.",true);});});
  stores.addEventListener("click",function(e){var bt=e.target.closest("[data-prolonger]");if(!bt)return;var slug=bt.getAttribute("data-prolonger"),sel=stores.querySelector('[data-jours="'+slug+'"]'),jours=sel?Number(sel.value):14;
    bt.disabled=true;say("Ouverture gratuite…");aboCall({action:"prolonger",slug:slug,jours:jours}).then(function(d){say(slug+" : formule Complète offerte jusqu'au "+dateFr(d.essai_fin)+".",false);return chargerAbos();}).catch(function(err){bt.disabled=false;say(err.message,true);});});
  stores.addEventListener("change",function(e){
    var input=e.target.closest("[data-legal-link]");if(!input)return;
    var slug=input.getAttribute("data-slug"),key=input.getAttribute("data-legal-link");
    var b=cache.find(function(x){return x.slug===slug;});
    if(!b)return;
    if(["mentions","cgv","confidentialite"].indexOf(key)<0){input.checked=true;say("Réglage légal non reconnu : aucune modification enregistrée.",true);return;}
    var avant=(!b.liens_legaux||b.liens_legaux[key]!==false);input.disabled=true;
    admin({action:"liens_legaux",slug:slug,key:key,enabled:input.checked}).then(function(d){
      var saved=d&&d.liens_legaux;
      if(!saved||["mentions","cgv","confidentialite"].some(function(k){return typeof saved[k]!=="boolean";}))throw new Error("Le serveur n'a pas confirmé les trois réglages. Réessaie.");
      b.liens_legaux={mentions:saved.mentions,cgv:saved.cgv,confidentialite:saved.confidentialite};
      return admin().then(function(fresh){
        var all=fresh.boutiques||[],confirmed=all.find(function(x){return x.slug===slug;});
        if(!confirmed||!confirmed.liens_legaux||confirmed.liens_legaux[key]!==input.checked)throw new Error("La relecture serveur ne confirme pas ce réglage. Vérifie à nouveau avant de quitter.");
        cache=all;mettreAJourSelectBoutiques(cache);afficher(cache);
        say("Réglage « "+({mentions:"Mentions légales",cgv:"CGV",confidentialite:"Confidentialité"}[key])+" » enregistré et relu depuis le serveur pour "+slug+".",false);
      }).catch(function(err){say("Le réglage a été envoyé, mais sa relecture de confirmation a échoué : "+err.message,true);});
    }).catch(function(err){input.checked=avant;say("Enregistrement refusé : "+err.message,true);}).finally(function(){input.disabled=false;});
  });
  $("storeSearch").addEventListener("input",function(){selectedStoreSlug="";$("storeSelect").value="";afficher(cache);});
  $("storeSelect").addEventListener("change",function(){selectedStoreSlug=this.value;$("storeSearch").value="";afficher(cache);if(this.value){var card=stores.querySelector('[data-store-card="'+CSS.escape(this.value)+'"]');if(card)card.scrollIntoView({behavior:"smooth",block:"start"});}});
  $("storeStatus").addEventListener("change",function(){afficher(cache);});
  $("clearStoreFilters").addEventListener("click",function(){selectedStoreSlug="";$("storeSearch").value="";$("storeSelect").value="";$("storeStatus").value="";afficher(cache);});
  $("storeMetrics").addEventListener("click",function(e){var bt=e.target.closest("[data-store-filter]");if(!bt)return;$("storeStatus").value=bt.getAttribute("data-store-filter");selectedStoreSlug="";$("storeSelect").value="";$("storeSearch").value="";afficher(cache);});
  stores.addEventListener("click",function(e){if(e.target.id==="emptyReset")$("clearStoreFilters").click();});
    function charger(){say("Chargement des boutiques…");admin().then(function(d){cache=d.boutiques||[];mettreAJourSelectBoutiques(cache);lireModeles(d.modeles);remplirSelectModeles();afficher(cache);afficherGalerie();say(cache.length+" boutique(s) chargée(s).",false);chargerAbos();}).catch(function(e){if(e.statut===401||e.statut===403){token="";app.hidden=true;login.hidden=false;reset();say("Ce compte n'est pas le compte administrateur de ShopTavitrine. Les commerçants se connectent depuis leur espace commerçant.",true);return;}say(e.message,true);});}
  function reset(){["slug","nom","slugInput","ownerEmail","secteur","template","customDomain","telegramChatId","telegramToken","notes"].forEach(function(id){$(id).value="";});$("telegramActive").checked=false;$("telegramSharedAllowed").checked=true;$("rotateWebhookSecret").checked=false;$("statut").value="brouillon";nettoyerLibres();$("template").value="";$("modelesAutorises").value="tous";$("boutonAjout").value="";$("formTitle").textContent="Nouvelle boutique";$("slugInput").disabled=false;}

  var recoveryParams = new URLSearchParams((location.hash || "").replace(/^#/,""));
  var recoveryToken = recoveryParams.get("access_token");

  if (recoveryParams.get("type") === "recovery" && recoveryToken) {
    var recoveryForm = document.createElement("form");
    recoveryForm.innerHTML =
      '<h2>Nouveau mot de passe</h2>' +
      '<input id="newPassword" type="password" placeholder="Nouveau mot de passe" required minlength="8">' +
      '<input id="confirmPassword" type="password" placeholder="Confirmer le mot de passe" required minlength="8">' +
      '<button type="submit">Enregistrer le mot de passe</button>';

    login.insertBefore(recoveryForm, login.firstChild);
    $("loginForm").hidden = true;

    recoveryForm.addEventListener("submit", function(e) {
      e.preventDefault();
      var password = $("newPassword").value;
      if (password !== $("confirmPassword").value) {
        say("Les deux mots de passe ne correspondent pas.", true);
        return;
      }

      say("Modification du mot de passe…");
      fetch(cfg.supabaseUrl + "/auth/v1/user", {
        method: "PUT",
        headers: {
          apikey: cfg.publishableKey,
          Authorization: "Bearer " + recoveryToken,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({password: password})
      }).then(async function(r) {
        var d = await r.json().catch(function(){return {};});
        if (!r.ok) throw new Error(d.message || d.msg || "Erreur de modification.");
        recoveryForm.remove();
        $("loginForm").hidden = false;
        say("Mot de passe modifié. Tu peux maintenant te connecter.");
        history.replaceState(null, "", location.pathname);
      }).catch(function(err) {
        say(err.message, true);
      });
    });
  }

  $("loginForm").addEventListener("submit",function(e){e.preventDefault();if(!ready()){say("Configure docs/admin-config.js à partir de admin-config.example.js avant de te connecter.",true);return;}say("Connexion…");fetch(cfg.supabaseUrl+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:cfg.publishableKey,"Content-Type":"application/json"},body:JSON.stringify({email:$("email").value,password:$("password").value})}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.msg||d.message||d.error_description||"Connexion refusée.");return d;}).then(function(d){token=d.access_token;login.hidden=true;app.hidden=false;charger();}).catch(function(err){say(err.message,true);});});
  $("createStoreBtn").addEventListener("click",function(){reset();$("storeForm").hidden=false;$("nom").focus();$("storeForm").scrollIntoView({behavior:"smooth",block:"start"});});
  $("closeStoreForm").addEventListener("click",function(){$("storeForm").hidden=true;reset();});
  $("storeForm").addEventListener("submit",function(e){e.preventDefault();var payload={slug:$("slugInput").value,nom:$("nom").value,owner_email:$("ownerEmail").value,secteur:$("secteur").value,template_id:$("template").value,modeles_autorises:$("modelesAutorises").value,bouton_ajout:$("boutonAjout").value,custom_domain:$("customDomain").value,telegram_bot_token:$("telegramToken").value,telegram_active:$("telegramActive").checked,telegram_shared_allowed:$("telegramSharedAllowed").checked,rotate_webhook_secret:$("rotateWebhookSecret").checked,telegram_chat_id:$("telegramChatId").value,statut:$("statut").value,notes:$("notes").value};say("Enregistrement de la boutique et invitation du propriétaire…");admin(payload).then(function(d){say("Boutique enregistrée. "+(d.owner_invited?"Invitation client envoyée. ":"Compte propriétaire conservé. ")+(d.telegram_token_saved?"Token Telegram chiffré.":"Token Telegram conservé."));if(d.webhook_secret_created&&d.telegram_webhook_secret){$("webhookSecretValue").textContent=d.telegram_webhook_secret;$("webhookSecretNotice").hidden=false;}else{$("webhookSecretNotice").hidden=true;}if(d.custom_domain_dns){$("domainChallengeValue").textContent="TXT "+d.custom_domain_dns.name+" = "+d.custom_domain_dns.value;$("domainChallengeNotice").hidden=false;}else{$("domainChallengeNotice").hidden=true;}reset();$("storeForm").hidden=true;charger();}).catch(function(err){say(err.message,true);});});
  stores.addEventListener("click",function(e){var btn=e.target.closest("[data-edit]");if(!btn)return;var b=cache.find(function(x){return x.slug===btn.dataset.edit;});if(!b)return;$("slug").value=b.slug;$("slugInput").value=b.slug;$("slugInput").disabled=true;$("nom").value=b.nom;$("ownerEmail").value=b.owner_email||((b.owner||{}).email)||"";$("secteur").value=b.secteur;remplirSelectModeles();choisirModele(b.template_id);$("modelesAutorises").value=b.modeles_autorises||"tous";$("boutonAjout").value=b.bouton_ajout||"";var custom=(b.domains||[]).find(function(d){return d.kind==="custom_domain";});$("customDomain").value=custom?custom.hostname:"";$("telegramChatId").value=b.telegram_chat_id||"";$("telegramToken").value="";$("telegramActive").checked=!!b.telegram_active;$("telegramSharedAllowed").checked=b.telegram_shared_allowed!==false;$("rotateWebhookSecret").checked=false;$("statut").value=b.statut||"brouillon";$("notes").value=b.notes||"";$("formTitle").textContent="Modifier : "+b.nom;$("storeForm").hidden=false;$("storeForm").scrollIntoView({behavior:"smooth",block:"start"});});
  $("telegramToken").addEventListener("input",function(){if(this.value.trim())$("telegramActive").checked=true;});
  $("reset").addEventListener("click",reset);$("refresh").addEventListener("click",charger);$("logout").addEventListener("click",function(){token="";app.hidden=true;login.hidden=false;$("webhookSecretNotice").hidden=true;$("domainChallengeNotice").hidden=true;$("webhookSecretValue").textContent="";$("domainChallengeValue").textContent="";reset();say("Session fermée.");});
  if(!ready())say("Console prête mais non configurée : copie admin-config.example.js en admin-config.js et configure ton projet central.",true);
})();
