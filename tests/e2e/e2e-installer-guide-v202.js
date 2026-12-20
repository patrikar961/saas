"use strict";
/* Test NAVIGATEUR V202 : bouton « Ajouter à l'écran d'accueil » de la page d'accueil. */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium,devices}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".woff":"font/woff",".webmanifest":"application/manifest+json"};
const srv=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
let n=0;const ok=m=>{n++;console.log("OK —",m);};
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();const errs=[];
 async function page(dev,ua){const ctx=await b.newContext({...dev,...(ua?{userAgent:ua}:{})});await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());const p=await ctx.newPage();p.on("pageerror",e=>errs.push(e.message));return p;}
 const ip=devices["iPhone 13"];
 let p=await page(ip);await p.goto(U+"lancer.html#installer");await p.waitForTimeout(900);
 assert.equal(await p.$("#stvGuideInstall"),null);ok("l'ancre de la diapositive « #installer » n'ouvre pas le guide toute seule");
 assert.match(await p.textContent("#btn-installer"),/Ajouter à l'écran d'accueil/);
 await p.click("#btn-installer");await p.waitForURL(/gestion\.html/);await p.waitForSelector("#stvGuideInstall");
 assert.ok(!/#ajouter-ecran/.test(p.url()),"ancre retirée");assert.match(await p.textContent("#stvGuideInstall"),/Partager[\s\S]*Sur l’écran d’accueil[\s\S]*Ajouter/);
 assert.ok(await p.$(".stv-gi__fleche--bas"));ok("iPhone (Safari) : ouvre l'espace commerçant, guide en 3 gestes, flèche vers Partager, adresse propre pour l'icône");
 await p.click(".stv-gi__ok");assert.equal(await p.$("#stvGuideInstall"),null);ok("« J'ai compris » ferme le guide");
 p=await page(ip,ip.userAgent.replace("Version/","CriOS/120.0 Version/"));await p.goto(U+"lancer.html#installer");await p.waitForTimeout(900);await p.evaluate(()=>document.getElementById("btn-installer").click());await p.waitForSelector("#stvGuideInstall");
 assert.match(await p.textContent("#stvGuideInstall"),/en haut à droite/);assert.ok(await p.$(".stv-gi__fleche--haut"));ok("iPhone (Chrome) : Partager en haut, flèche vers le haut");
 p=await page(ip,ip.userAgent+" Snapchat/12.0");await p.goto(U+"lancer.html#installer");await p.waitForTimeout(900);await p.evaluate(()=>document.getElementById("btn-installer").click());await p.waitForSelector("#stvGuideInstall");
 assert.ok(/lancer\.html/.test(p.url()));assert.match(await p.textContent("#stvGuideInstall"),/Safari/);ok("dans Snapchat : guide « ouvrir dans Safari », sans changer de page");
 p=await page(devices["Pixel 7"]);await p.goto(U+"lancer.html#installer");await p.waitForTimeout(900);
 await p.evaluate(()=>{const e=new Event("beforeinstallprompt");e.prompt=()=>{window.__invite=true;};e.userChoice=Promise.resolve({outcome:"accepted"});window.dispatchEvent(e);});
 await p.evaluate(()=>document.getElementById("btn-installer").click());await p.waitForTimeout(400);
 assert.equal(await p.evaluate(()=>window.__invite),true);assert.equal(await p.$("#stvGuideInstall"),null);assert.match(await p.textContent("#btn-installer"),/installée/);
 ok("Android : la fenêtre d'installation du navigateur s'ouvre directement");
 p=await page(ip,ip.userAgent+" Telegram/11.0");await p.goto(U+"lancer.html#installer");await p.waitForTimeout(900);await p.evaluate(()=>document.getElementById("btn-installer").click());await p.waitForSelector("#stvGuideInstall");
 assert.match(await p.textContent("#stvGuideInstall"),/Ouvrez d’abord la page dans Safari/);assert.match(await p.textContent("#stvGuideInstall"),/Ouvrir dans le navigateur/);ok("dans Telegram iOS : guide spécifique pour ouvrir dans Safari avant installation");
  assert.equal(errs.length,0,errs.join("|"));ok("aucune erreur JavaScript");
 console.log("\nTOTAL "+n+" contrôles OK");await b.close();srv.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});
