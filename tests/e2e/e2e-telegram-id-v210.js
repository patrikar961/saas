"use strict";
/* Test NAVIGATEUR V210 : « Trouver mon ID » ouvre le bot Telegram de la boutique (t.me/<bot>?start=id_<boutique>). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".woff":"font/woff"};
const srv=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
const CENTRAL="https://wsvhjliujvgsarjcnuzt.supabase.co";
async function essai(b,U,bot){
  const ctx=await b.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));
  await p.addInitScript(()=>{window.__ouvert=[];window.open=(u)=>{window.__ouvert.push(u);return null;};});
  await ctx.route(/^https?:\/\/(?!localhost)/,r=>{const u=r.request().url(),rep=o=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify(o)});if(!u.startsWith(CENTRAL))return r.abort();
    if(u.includes("boutique-resolve"))return rep({boutique:Object.assign({slug:"mon-haz",nom:"Mon Haz",secteur:"cafe",template_id:"c69-06",fonctions:{bot:true,notifications:true}},bot?{telegram_bot:bot}:{}),runtime_ready:true});
    if(u.includes("tenant-storefront-api"))return rep({ok:true,produits:[{id:"p1",nom:"Espresso",rayon:"r",prix:2,stock:"disponible",contenu:{options:[]}}],categories:[{id:"r",nom:"Cafés"}],
      reglages:{nom:"Mon Haz",infos:{secteur:"cafe",canaux_client:["whatsapp","telegram"]},modes_publics:{meetup:true,livraison:false},livraison:{frais:0,gratuiteAPartirDe:0}}});
    return rep({});});
  await p.goto(U+"index.html?boutique=mon-haz");await p.waitForTimeout(1800);
  await p.evaluate(()=>{const x=document.querySelector("[data-accueil-ok]");if(x)x.click();});
  await p.evaluate(()=>document.querySelector("[data-ajout]").click());await p.waitForTimeout(200);
  await p.evaluate(()=>{location.hash="#/commander";});await p.waitForTimeout(1000);
  await p.evaluate(()=>{const c=document.querySelector('#blocContact [data-contact="telegram"]');if(c)c.click();});await p.waitForTimeout(400);
  await p.evaluate(()=>{const d=document.querySelector("[data-tg-sans-id] details");if(d)d.open=true;}); /* V213 : avec le bot, l'identifiant est facultatif (replié) */
  const aide=await p.evaluate(()=>{const e=document.querySelector("[data-telegram-find]");return e?e.parentElement.innerText:"";});
  await p.evaluate(()=>document.querySelector("[data-telegram-find]").click());await p.waitForTimeout(300);
  const ouvert=await p.evaluate(()=>window.__ouvert);await ctx.close();return {aide,ouvert,errs};
}
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();let n=0;const ok=m=>{n++;console.log("OK —",m);};
 let r=await essai(b,U,"Shopetavitrinebot");
 assert.deepEqual(r.ouvert,["https://t.me/Shopetavitrinebot?start=id_mon-haz"]);ok("« Trouver mon ID » ouvre le bot de la boutique avec « id_<boutique> »");
 assert.match(r.aide,/le bot de la boutique s’ouvre dans Telegram/);ok("l'aide explique : le bot envoie l'identifiant, on le colle, on recevra les étapes");
 assert.equal(r.errs.length,0,r.errs.join("|"));
 r=await essai(b,U,"");
 assert.deepEqual(r.ouvert,["https://t.me/userinfobot"]);ok("sans bot connu, l'ancien lien d'aide reste proposé");
 assert.equal(r.errs.length,0,r.errs.join("|"));ok("aucune erreur JavaScript");
 console.log("\nTOTAL "+n+" contrôles OK");await b.close();srv.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});
