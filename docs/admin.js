(function(){"use strict";
  var cfg=window.CORNER69_ADMIN_CONFIG||{},token="",$=function(id){return document.getElementById(id);};
  var notice=$("notice"),login=$("login"),app=$("app"),stores=$("stores");
  function say(msg,bad){msg=String(msg||"");if(/RLS|runtime/i.test(msg))msg="Activation impossible : cette boutique n'est pas encore prête. Elle peut rester en brouillon.";else if(/supabase|PLATFORM_|ADMIN_USER_IDS|secret serveur/i.test(msg))msg="Service d'administration indisponible pour le moment.";notice.textContent=msg;notice.style.borderColor=bad?"#a94b4b":"#53633a";}
  function ready(){return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.supabaseUrl||"")&&!!cfg.publishableKey;}
  function api(path,body){return fetch(cfg.supabaseUrl+path,{method:body?"POST":"GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.msg||d.message||d.error_description||d.error||"Erreur serveur "+r.status);return d;});}
  function admin(body){return fetch(cfg.supabaseUrl+"/functions/v1/"+(cfg.functionName||"admin-boutiques"),{method:body?"POST":"GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok){var err=new Error(d.error||"Erreur administration "+r.status);err.statut=r.status;throw err;}return d;});}
  function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function afficher(items){stores.innerHTML=items.length?items.map(function(b){var domains=(b.domains||[]).map(function(d){return esc(d.hostname)+" · "+esc(d.statut)+(d.is_primary?" · principal":"");}).join("<br>");return '<article class="store"><div class="storetop"><div><b>'+esc(b.nom)+'</b><small>'+esc(b.slug)+' · '+esc(b.secteur)+'</small></div><span class="status">'+esc(b.statut)+'</span></div><p>Compte : '+esc(b.owner_email||"")+'<br>Domaines :<br>'+domains+'<br>État : '+esc(({ready:"prête",migration_pending:"en préparation",blocked:"bloquée"})[b.central_runtime_status]||"en préparation")+'<br>Bot : '+(b.telegram_active?'@'+esc(b.telegram_bot_username||'configuré'):'non configuré')+'<br>Telegram : '+esc(b.telegram_mode||'off')+(b.telegram_shared_allowed===false?' · bot partagé refusé':'')+'<br>Modèle : '+esc(b.template_id||'non attribué')+'<br>Abonnement : '+texteAbo(abos[b.slug])+'</p><div class="store-actions"><button type="button" data-edit="'+esc(b.slug)+'">Modifier la fiche</button>'+boutonsAbo(b.slug)+(b.domains&&b.domains.some(function(d){return d.statut==="verified";})?' <a class="store-link" href="https://'+encodeURIComponent((b.domains.find(function(d){return d.is_primary&&d.statut==="verified";})||b.domains.find(function(d){return d.statut==="verified";})).hostname)+'" target="_blank" rel="noopener">Ouvrir le domaine</a>':'')+'</div></article>';}).join(""):'<p>Aucune boutique enregistrée.</p>';}
  var cache=[],abos={};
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
    return ' <span class="abo-prolonger"><select data-jours="'+esc(slug)+'" aria-label="Durée de la prolongation"><option value="7">7 jours</option><option value="14" selected>14 jours</option><option value="30">30 jours</option></select> <button type="button" data-prolonger="'+esc(slug)+'">Offrir la Complète</button></span>';}
  function aboCall(body){return fetch(cfg.supabaseUrl+"/functions/v1/admin-abonnements",{method:body?"POST":"GET",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async function(r){var d=await r.json().catch(function(){return{};});if(!r.ok){var e=new Error(d.error||"Erreur "+r.status);e.statut=r.status;throw e;}return d;});}
  function chargerAbos(){return aboCall().then(function(d){abos={};(d.abonnements||[]).forEach(function(a){abos[a.slug]=a;});afficher(cache);}).catch(function(){abos={};});}
  stores.addEventListener("click",function(e){var tr=e.target.closest("[data-traiter]");if(!tr)return;tr.disabled=true;
    aboCall({action:"traiter",id:tr.getAttribute("data-traiter")}).then(function(){say("Demande marquée comme traitée.",false);return chargerAbos();}).catch(function(err){tr.disabled=false;say(err.message||"Action impossible.",true);});});
  stores.addEventListener("click",function(e){var bt=e.target.closest("[data-prolonger]");if(!bt)return;var slug=bt.getAttribute("data-prolonger"),sel=stores.querySelector('[data-jours="'+slug+'"]'),jours=sel?Number(sel.value):14;
    bt.disabled=true;say("Ouverture gratuite…");aboCall({action:"prolonger",slug:slug,jours:jours}).then(function(d){say(slug+" : formule Complète offerte jusqu'au "+dateFr(d.essai_fin)+".",false);return chargerAbos();}).catch(function(err){bt.disabled=false;say(err.message,true);});});
  function charger(){say("Chargement des boutiques…");admin().then(function(d){cache=d.boutiques||[];afficher(cache);say(cache.length+" boutique(s) chargée(s).",false);chargerAbos();}).catch(function(e){if(e.statut===401||e.statut===403){token="";app.hidden=true;login.hidden=false;reset();say("Ce compte n'est pas le compte administrateur de ShopTavitrine. Les commerçants se connectent depuis leur espace commerçant.",true);return;}say(e.message,true);});}
  function reset(){["slug","nom","slugInput","ownerEmail","secteur","template","customDomain","telegramChatId","telegramToken","notes"].forEach(function(id){$(id).value="";});$("telegramActive").checked=false;$("telegramSharedAllowed").checked=true;$("rotateWebhookSecret").checked=false;$("statut").value="brouillon";$("formTitle").textContent="Nouvelle boutique";$("slugInput").disabled=false;}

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
  $("storeForm").addEventListener("submit",function(e){e.preventDefault();var payload={slug:$("slugInput").value,nom:$("nom").value,owner_email:$("ownerEmail").value,secteur:$("secteur").value,template_id:$("template").value,custom_domain:$("customDomain").value,telegram_bot_token:$("telegramToken").value,telegram_active:$("telegramActive").checked,telegram_shared_allowed:$("telegramSharedAllowed").checked,rotate_webhook_secret:$("rotateWebhookSecret").checked,telegram_chat_id:$("telegramChatId").value,statut:$("statut").value,notes:$("notes").value};say("Enregistrement de la boutique et invitation du propriétaire…");admin(payload).then(function(d){say("Boutique enregistrée. "+(d.owner_invited?"Invitation client envoyée. ":"Compte propriétaire conservé. ")+(d.telegram_token_saved?"Token Telegram chiffré.":"Token Telegram conservé."));if(d.webhook_secret_created&&d.telegram_webhook_secret){$("webhookSecretValue").textContent=d.telegram_webhook_secret;$("webhookSecretNotice").hidden=false;}else{$("webhookSecretNotice").hidden=true;}if(d.custom_domain_dns){$("domainChallengeValue").textContent="TXT "+d.custom_domain_dns.name+" = "+d.custom_domain_dns.value;$("domainChallengeNotice").hidden=false;}else{$("domainChallengeNotice").hidden=true;}reset();charger();}).catch(function(err){say(err.message,true);});});
  stores.addEventListener("click",function(e){var btn=e.target.closest("[data-edit]");if(!btn)return;var b=cache.find(function(x){return x.slug===btn.dataset.edit;});if(!b)return;$("slug").value=b.slug;$("slugInput").value=b.slug;$("slugInput").disabled=true;$("nom").value=b.nom;$("ownerEmail").value=b.owner_email||((b.owner||{}).email)||"";$("secteur").value=b.secteur;$("template").value=b.template_id;var custom=(b.domains||[]).find(function(d){return d.kind==="custom_domain";});$("customDomain").value=custom?custom.hostname:"";$("telegramChatId").value=b.telegram_chat_id||"";$("telegramToken").value="";$("telegramActive").checked=!!b.telegram_active;$("telegramSharedAllowed").checked=b.telegram_shared_allowed!==false;$("rotateWebhookSecret").checked=false;$("statut").value=b.statut||"brouillon";$("notes").value=b.notes||"";$("formTitle").textContent="Modifier : "+b.nom;window.scrollTo({top:0,behavior:"smooth"});});
  $("telegramToken").addEventListener("input",function(){if(this.value.trim())$("telegramActive").checked=true;});
  $("reset").addEventListener("click",reset);$("refresh").addEventListener("click",charger);$("logout").addEventListener("click",function(){token="";app.hidden=true;login.hidden=false;$("webhookSecretNotice").hidden=true;$("domainChallengeNotice").hidden=true;$("webhookSecretValue").textContent="";$("domainChallengeValue").textContent="";reset();say("Session fermée.");});
  if(!ready())say("Console prête mais non configurée : copie admin-config.example.js en admin-config.js et configure ton projet central.",true);
})();
