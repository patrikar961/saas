"use strict";
/* Test NAVIGATEUR V200 : espace commerçant simplifié sur téléphone (démo locale, aucun vrai serveur). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".woff":"font/woff"};
const srv=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
let n=0;const ok=m=>{n++;console.log("OK —",m);};
async function entrer(p,U){await p.goto(U+"gestion.html?mode=local&boutique=mobile-e2e");await p.waitForSelector("#c46-password, .c46-barre",{state:"attached"});
 if(await p.$("#c46-password")){await p.fill("#c46-password","shoptavitrine");await p.click("#c46-login button[type=submit]");}await p.waitForSelector(".c46-barre",{state:"attached"});await p.waitForTimeout(700);}
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();const errs=[];
 const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();p.on("pageerror",e=>errs.push(e.message));await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 await p.addInitScript(()=>{navigator.share=()=>Promise.resolve();});
 await entrer(p,U);
 assert.equal(await p.isVisible(".c46-barre"),true);assert.equal(await p.isVisible(".c46-tabs"),false);
 assert.deepEqual(await p.$$eval(".c46-barre button",bs=>bs.map(x=>x.textContent.replace(/\d+/g,"").trim())),["⌂Accueil","📦Commandes","🛍️Produits","☰Plus"]);
 ok("téléphone : 4 onglets fixés en bas, l'ancienne barre défilante est masquée");
 const bas=await p.$eval(".c46-barre",e=>e.getBoundingClientRect().bottom);assert.ok(Math.abs(bas-844)<2);ok("la barre reste collée en bas de l'écran");
 assert.equal(await p.isVisible(".c46-debut"),true);assert.match(await p.textContent(".c46-debut h3"),/Premiers pas · \d \/ 5/ /* V222 : + « Être prévenu de vos commandes » */);
 await p.click('[data-c46="partager-lien"]');await p.waitForTimeout(500);
 const apres=await p.$(".c46-debut");if(apres){assert.match(await p.textContent(".c46-debut"),/Partager votre lien/);assert.equal(await p.$('.c46-debut [data-c46="partager-lien"]'),null) /* V302 : la carte « Lien de votre boutique » garde son bouton */;}
 ok("premiers pas : « Partager » coche l'étape");
 await p.click('.c46-barre [data-c46="plus"]');await p.waitForTimeout(200);assert.equal(await p.isVisible("#c46-plus"),true);
 const plus=await p.$$eval(".c46-plus__feuille [data-tab]",bs=>bs.map(x=>x.getAttribute("data-tab")));
 for(const t of ["categories","couriers","business","settings"])assert.ok(plus.includes(t),t);
 assert.ok(await p.$('.c46-plus__feuille [data-c46="logout"]'));ok("« Plus » ouvre catégories, livreurs, avis, réglages, voir ma boutique et déconnexion");
 const hautFeuille=await p.evaluate(()=>document.querySelector('.c46-plus__feuille').getBoundingClientRect().top);await p.click('.c46-plus__fond',{position:{x:200,y:Math.max(60,Math.round(hautFeuille)-12)}}); /* V276 : la feuille est plus haute, on touche la zone sombre juste au-dessus */await p.waitForTimeout(150);assert.equal(await p.isVisible("#c46-plus"),false);ok("toucher le fond referme « Plus »");
 await p.click('.c46-barre [data-c46="plus"]');await p.click('.c46-plus__feuille [data-tab="settings"]');await p.waitForTimeout(900);
 assert.match(await p.textContent("#c46-content"),/Réglages de la boutique/);assert.match(await p.getAttribute('.c46-barre [data-c46="plus"]',"class"),/active/);
 /* V277 : sans modification, le bouton est à la fin des réglages (on le fait défiler) ; après une modification, il est collé en bas. Dans les deux cas, jamais sous la barre. */
 await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(200);
 const sauver0=await p.$eval('[data-c46="save-settings"]',e=>e.closest(".c46-sticky").getBoundingClientRect().bottom),barre0=await p.$eval(".c46-barre",e=>e.getBoundingClientRect().top);
 assert.ok(sauver0<=barre0+1,"Enregistrer (sans modification) au-dessus de la barre");
 await p.evaluate(()=>{const i=document.querySelector(".c46-reglages input");i.dispatchEvent(new Event("change",{bubbles:true}));window.scrollTo(0,0);});await p.waitForTimeout(200);
 const sauver=await p.$eval('[data-c46="save-settings"]',e=>e.closest(".c46-sticky").getBoundingClientRect().bottom),barre=await p.$eval(".c46-barre",e=>e.getBoundingClientRect().top);
 assert.ok(sauver<=barre+1,"Enregistrer au-dessus de la barre");ok("réglages ouverts depuis « Plus » ; « Enregistrer » reste au-dessus de la barre");
 await p.click('.c46-barre [data-tab="home"]');await p.waitForTimeout(800);
 assert.equal(await p.$eval(".c46-kpis",e=>getComputedStyle(e).gridTemplateColumns.split(" ").length),2);ok("chiffres du jour en 2 × 2");
 await p.click('[data-c46="masquer-pas"]');await p.waitForTimeout(300);assert.equal(await p.$(".c46-debut"),null);
 await entrer(p,U);assert.equal(await p.$(".c46-debut"),null);ok("« Masquer » retire les premiers pas, même après rechargement");
 assert.equal(await p.isVisible(".liens--interne"),false);assert.match(await p.getAttribute(".c46-voir","href"),/index\.html\?boutique=mobile-e2e&mode=local(&|$)/);ok("liens techniques masqués ; « Voir ma boutique » pointe vers la vitrine (en démo : garde le mode local, V27x)");
 const d=await (await b.newContext({viewport:{width:1280,height:800}})).newPage();d.on("pageerror",e=>errs.push(e.message));await d.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 await entrer(d,U);assert.equal(await d.isVisible(".c46-barre"),false);assert.equal(await d.isVisible(".c46-tabs"),true);ok("ordinateur : navigation inchangée, pas de barre du bas");
 assert.equal(errs.length,0,errs.join("|"));ok("aucune erreur JavaScript");
 console.log("\nTOTAL "+n+" contrôles OK");await b.close();srv.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});
