"use strict";
/* Test NAVIGATEUR V208 : sur téléphone, rien ne déborde de la carte d'accueil (titre, canaux, boutons). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".woff":"font/woff"};
const srv=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(o=>srv.listen(0,o));const b=await chromium.launch();let n=0;
 for(const w of [320,360,375,390,430]){
  const p=await (await b.newContext({viewport:{width:w,height:844}})).newPage();await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  await p.goto("http://localhost:"+srv.address().port+"/lancer.html");await p.waitForTimeout(1000);
  const r=await p.evaluate(()=>{const h=document.querySelector(".hero").getBoundingClientRect();
    const hors=[...document.querySelectorAll(".hero *")].filter(e=>e.offsetParent&&!e.closest(".scene")).filter(e=>e.getBoundingClientRect().right>h.right+0.5).map(e=>e.className||e.tagName);
    return {hors,heroDansEcran:h.right<=innerWidth,large:document.documentElement.scrollWidth<=innerWidth}});
  assert.deepEqual(r.hors,[],w+" px : "+r.hors.join(","));assert.ok(r.heroDansEcran&&r.large,w+" px : la carte dépasse l'écran");n++;
  console.log("OK — "+w+" px : rien ne dépasse de la carte d'accueil");}
 console.log("\nTOTAL "+n+" contrôles OK");await b.close();srv.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});
