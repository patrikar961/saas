"use strict";
/* Test NAVIGATEUR V222 : le commerçant n'est plus perdu entre Telegram, WhatsApp et les notifications (démo locale). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".woff":"font/woff"};
const srv=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
let n=0;const ok=m=>{n++;console.log("OK —",m);};
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();const errs=[];
 const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:process.env.SHOT?2:1})).newPage();p.on("pageerror",e=>errs.push(e.message));await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 try{
 await p.goto(U+"gestion.html?mode=local&boutique=reg277");await p.waitForSelector("#c46-password, .c46-barre",{state:"attached"});
 if(await p.$("#c46-password")){await p.fill("#c46-password","shoptavitrine");await p.click("#c46-login button[type=submit]");}await p.waitForSelector(".c46-barre",{state:"attached"});await p.waitForTimeout(500);
 await p.evaluate(()=>{const b=[...document.querySelectorAll("[data-tab]")].find(x=>x.getAttribute("data-tab")==="settings");b&&b.click();});await p.waitForTimeout(500);
 const pos=await p.evaluate(()=>getComputedStyle(document.querySelector(".c46-reglages>.c46-sticky")).position);assert.equal(pos,"static");ok("sans modification, le bouton Enregistrer reste à sa place (ne cache rien)");
 const larg=await p.evaluate(()=>{const b=document.querySelector('.c46-reglages [data-c46="save-settings"]');return b.getBoundingClientRect().width/b.parentNode.getBoundingClientRect().width;});assert.ok(larg>0.95,String(larg));ok("bouton pleine largeur");
 const chev=await p.evaluate(()=>getComputedStyle(document.querySelector(".c46-groupe>summary"),"::after").content);assert.match(chev,/›/);ok("chaque famille a un chevron ›");
 await p.click('details[data-groupe="clients"]>summary');await p.waitForTimeout(500);
 const vis=await p.evaluate(()=>[...document.querySelectorAll("details.c46-groupe")].filter(d=>getComputedStyle(d).display!=="none").map(d=>d.dataset.groupe));assert.deepEqual(vis,["clients"]);ok("une famille ouverte prend tout l'écran");
 await p.click('details[data-groupe="ventes"]>summary',{force:true}).catch(()=>{});
 await p.evaluate(()=>{document.querySelector('details[data-groupe="clients"]>summary').click();});await p.waitForTimeout(300);
 await p.evaluate(()=>{document.querySelector('details[data-groupe="ventes"]>summary').click();});await p.waitForTimeout(300);
 const ouv=await p.evaluate(()=>[...document.querySelectorAll("details.c46-groupe[open]")].map(d=>d.dataset.groupe));assert.deepEqual(ouv,["ventes"]);ok("une seule famille ouverte à la fois");
 await p.evaluate(()=>{const i=document.querySelector('details[data-groupe="ventes"] input');i.dispatchEvent(new Event("change",{bubbles:true}));});await p.waitForTimeout(200);
 const st=await p.evaluate(()=>({pos:getComputedStyle(document.querySelector(".c46-reglages>.c46-sticky")).position,txt:document.querySelector('[data-c46="save-settings"]').textContent}));
 assert.equal(st.pos,"sticky");assert.equal(st.txt,"Enregistrer les modifications");ok("dès une modification : bouton collé en bas « Enregistrer les modifications »");
 await p.click('[data-c46="save-settings"]');await p.waitForTimeout(800);
 const ap=await p.evaluate(()=>document.querySelector(".c46-reglages").classList.contains("c46-modifie"));assert.equal(ap,false);ok("après enregistrement, le bouton reprend sa place");
 assert.equal(errs.length,0,errs.join("|"));ok("aucune erreur JavaScript");
 }finally{await b.close();srv.close();}
 console.log("\nTOTAL "+n+" contrôles OK");
})().catch(e=>{console.log("ECHEC",e.message);process.exit(1);});
