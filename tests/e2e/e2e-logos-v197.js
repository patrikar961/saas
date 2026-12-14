"use strict";
/* Test NAVIGATEUR V197 : logos officiels déposés dans docs/logos/ (sinon pictogrammes). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".woff":"font/woff"};
let faux=false;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split("?")[0]);
 if(u.startsWith("/logos/")&&!(faux&&u==="/logos/whatsapp.svg")){r.writeHead(404);return r.end();} /* simule l'absence des autres logos */
 if(faux&&u==="/logos/whatsapp.svg"){r.writeHead(200,{"Content-Type":"image/svg+xml"});return r.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>');}
 const f=path.join(D,u.replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();
 for(const avec of [false,true]){faux=avec;const p=await (await b.newContext()).newPage();await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await p.goto(U+"lancer.html");await p.waitForTimeout(900);
  const r=await p.evaluate(()=>({img:document.querySelectorAll("[data-logo='whatsapp'] img.logo-officiel").length,svg:document.querySelectorAll("[data-logo='snapchat'] svg").length}));
  if(avec){assert.equal(r.img,2);} else {assert.equal(r.img,0);} assert.equal(r.svg,2);
  console.log("OK —",avec?"logo déposé : affiché (2 emplacements), les autres gardent le pictogramme":"sans fichier : pictogrammes affichés");}
 await b.close();srv.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});

/* Logos réels déposés : les 3 s'affichent */
(async()=>{const s2=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
 await new Promise(o=>s2.listen(0,o));const b=await chromium.launch();const p=await (await b.newContext()).newPage();await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 await p.goto("http://localhost:"+s2.address().port+"/lancer.html");await p.waitForTimeout(900);
 for(const n of ["snapchat","whatsapp","telegram"]){if(!fs.existsSync(path.join(D,"logos",n+".svg"))&&!fs.existsSync(path.join(D,"logos",n+".png")))continue;
  const k=await p.evaluate(n=>[...document.querySelectorAll("[data-logo='"+n+"'] img.logo-officiel")].filter(i=>i.naturalWidth>0).length,n);assert.equal(k,2,n);}
 console.log("OK — logos réels du dépôt affichés");await b.close();s2.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});
