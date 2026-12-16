"use strict";
/* Test NAVIGATEUR V222 : le commerçant n'est plus perdu entre Telegram, WhatsApp et les notifications (démo locale). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".woff":"font/woff"};
const srv=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
let n=0;const ok=m=>{n++;console.log("OK —",m);};
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();const errs=[];
 const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:process.env.SHOT?2:1})).newPage();p.on("pageerror",e=>errs.push(e.message));await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 try{
 await p.goto(U+"gestion.html?mode=local&boutique=clair-e2e");await p.waitForSelector("#c46-password, .c46-barre",{state:"attached"});
 if(await p.$("#c46-password")){await p.fill("#c46-password","shoptavitrine");await p.click("#c46-login button[type=submit]");}await p.waitForSelector(".c46-barre",{state:"attached"});await p.waitForTimeout(700);
 const pas=await p.textContent(".c46-debut");assert.match(pas,/Être prévenu de vos commandes/);ok("Premiers pas : « Être prévenu de vos commandes », avec un bouton Activer");
 await p.evaluate(()=>{const bt=[...document.querySelectorAll('.c46-debut [data-c46="ouvrir-reglage"]')][0];bt.click();});await p.waitForTimeout(600);
 const o=await p.evaluate(()=>({g:!!document.querySelector('details[data-acc="groupe:prevenu"]').open,s:!!(document.querySelector('details[data-acc="Sur ce téléphone"]')||{}).open}));
 assert.ok(o.g&&o.s,JSON.stringify(o));ok("« Activer » ouvre directement Réglages → Être prévenu → Sur ce téléphone");
 const carte=await p.textContent(".c46-alertes-etat");assert.match(carte,/Où arrivent vos nouvelles commandes/);assert.match(carte,/Sur ce téléphone/);assert.match(carte,/Sur Telegram/);
 ok("en haut des réglages : « Où arrivent vos nouvelles commandes ? » (téléphone, Telegram)");
 const groupes=await p.$$eval("details.c46-groupe .c46-gtxt",l=>l.map(x=>x.firstChild.textContent.trim()));
 assert.deepEqual(groupes.slice(0,3),["Ma boutique","Être prévenu de mes commandes","Prévenir mes clients"]);ok("familles claires : Ma boutique · Être prévenu de mes commandes · Prévenir mes clients · …");
 const dans=await p.evaluate(()=>{const g=k=>[...document.querySelectorAll('details[data-groupe="'+k+'"] details.c46-acc:not(.c46-sub)>summary')].map(s=>s.textContent.trim());return {prevenu:g("prevenu"),clients:g("clients"),boutique:g("boutique")};});
 assert.ok(dans.prevenu.some(t=>/Sur ce téléphone/.test(t))&&dans.prevenu.some(t=>/Sur Telegram/.test(t)),JSON.stringify(dans.prevenu));
 assert.ok(dans.clients.some(t=>/Comment vos clients sont prévenus/.test(t))&&dans.clients.some(t=>/Messages envoyés à vos clients/.test(t))&&dans.clients.some(t=>/Votre bot Telegram/.test(t)),JSON.stringify(dans.clients));
 assert.ok(!dans.boutique.some(t=>/bot/i.test(t)),"plus de bot Telegram rangé dans Ma boutique");
 ok("« Être prévenu » = téléphone + Telegram ; « Prévenir mes clients » = explication, canaux, messages, bot de la boutique");
 const expl=await p.evaluate(()=>document.querySelector(".c46-prevenus").textContent);assert.match(expl,/Telegram — automatique/);assert.match(expl,/WhatsApp ou SMS — en un appui/);assert.match(expl,/« Prévenir »/);
 ok("« Comment vos clients sont prévenus » explique Telegram (automatique) et WhatsApp/SMS (bouton « Prévenir »)");
 if(process.env.SHOT){await p.evaluate(()=>{document.querySelectorAll("details.c46-groupe").forEach(d=>d.open=false);document.querySelector(".c46-alertes-etat").scrollIntoView({block:"start"});scrollBy(0,-70);});await p.waitForTimeout(300);await p.screenshot({path:process.env.SHOT});}
 assert.equal(errs.length,0,errs.join("|"));ok("aucune erreur JavaScript");
 }finally{await b.close();srv.close();}
 console.log("\nTOTAL "+n+" contrôles OK");
})().catch(e=>{console.log("ECHEC",e.message);process.exit(1);});
