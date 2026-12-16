"use strict";
/* Test NAVIGATEUR V203 : icônes personnelles des réglages (docs/icones/<nom>.svg remplace l'émoji). */
const http=require("http"),fs=require("fs"),path=require("path");const {chromium}=require("playwright");const assert=require("assert");
const {connexionDemo}=require("./demo-console");
const D=path.resolve(__dirname,"..","..","docs");const T={".html":"text/html",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".woff":"font/woff"};
const FAUX='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>';
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split("?")[0]);
 if(u==="/icones/ma-boutique.svg"||u==="/icones/identite.svg"){r.writeHead(200,{"Content-Type":"image/svg+xml"});return r.end(FAUX);}
 if(u.startsWith("/icones/")){r.writeHead(404);return r.end();}
 const f=path.join(D,u.replace(/^\/+/,"")||"index.html");if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(o=>srv.listen(0,o));const U="http://localhost:"+srv.address().port+"/";const b=await chromium.launch();const errs=[];let n=0;const ok=m=>{n++;console.log("OK —",m);};
 const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();p.on("pageerror",e=>errs.push(e.message));await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 await connexionDemo(p,U,"?mode=local&boutique=icones-e2e","reglages");await p.waitForTimeout(800);
 const r=await p.evaluate(()=>({mb:!!document.querySelector('[data-icone="ma-boutique"] img.c46-ico-perso'),id:!!document.querySelector('[data-icone="identite"] img.c46-ico-perso'),
   cl:document.querySelector('[data-icone="prevenir-mes-clients"]').textContent.trim(),clImg:!!document.querySelector('[data-icone="prevenir-mes-clients"] img')}));
 assert.ok(r.mb&&r.id);ok("ma-boutique.svg et identite.svg remplacent 🏪 et 🏷️");
 assert.ok(!r.clImg&&r.cl==="💬");ok("sans fichier, l'émoji reste (💬 Prévenir mes clients)");
 assert.equal(errs.length,0,errs.join("|"));ok("aucune erreur JavaScript");
 console.log("\nTOTAL "+n+" contrôles OK");await b.close();srv.close();})().catch(e=>{console.error("ECHEC",e.message);process.exit(1);});
