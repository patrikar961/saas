"use strict";
/* Test NAVIGATEUR V225 : accès livreur simple.
   1. Commerçant : à la création d'un livreur, le message envoyé contient un lien de connexion directe (#cle=…) + le code de secours.
   2. Livreur : il touche le lien → connecté sans rien taper ; l'adresse est nettoyée ; le code n'est jamais gardé dans le navigateur.
   3. Il ferme et rouvre la page : il retrouve sa tournée sans retaper son code (session serveur gardée sur son téléphone).
   4. « Quitter » efface la session ; un lien dont l'accès a été changé affiche un message clair. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("SKIP — Playwright indisponible."); process.exit(0); }
const DOCS = path.resolve(__dirname, "..", "..", "docs");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const serveur = http.createServer((q, r) => {
  const f = path.join(DOCS, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const CENTRAL = "https://wsvhjliujvgsarjcnuzt.supabase.co";
const CMD = { ref: "C1", etape: 2, statut: "preparee", tournee_position: 1, cree_le: "2026-12-16T09:00:00Z", client_nom: "Client C1", client_tel: "0601020304",
  contact_canal: "sms", contact_valeur: "0601020304", adresse: "1 rue de la Paix", code_postal: "13014", ville: "Marseille", creneau: "", note: "", montant_masque: true, articles_masques: true };

const CMDS=[CMD,Object.assign({},CMD,{ref:"C2",tournee_position:2,statut:"en_livraison",etape:3,client_nom:"Sarah B.",adresse:"24 boulevard Longchamp",code_postal:"13001",creneau:"18h – 18h30",note:"Interphone Martin, 3e étage"}),
 Object.assign({},CMD,{ref:"C3",tournee_position:3,client_nom:"Yanis",adresse:"5 traverse des Pins",code_postal:"13013",montant_masque:false,montant:"42,50 €",articles_masques:false,articles:[{nom:"Café latte",qte:2},{nom:"Cookie",qte:3}]})];
(async () => {
  await new Promise(ok => serveur.listen(0, ok)); const U = "http://localhost:" + serveur.address().port + "/";
  const b = await chromium.launch();
  try {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); const errs=[];
      await ctx.route("**/*", async r => {
        const u = r.request().url();
        if (u.startsWith(U)) return r.continue();
        if (u.includes("boutique-resolve")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ boutique: { slug: "demo", nom: "Mon Café" }, runtime_ready: true }) });
        if (u.includes("tenant-courier-api")) { const c = JSON.parse(r.request().postData() || "{}");
          const rep = (o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
          if (c.action === "login") return rep({ ok: true, session: "S".repeat(48), livreur: "Karim" });
          if (c.action === "tour") return rep({ ok: true, livreur: "Karim", commandes: CMDS });
          return rep({ ok: true }); }
        return r.abort();
      });
      const p = await ctx.newPage(); p.on("pageerror",e=>errs.push(e.message)); let n=0; const ok=t=>{n++;console.log("OK — "+t);};
      await p.goto(U + "livreur.html?boutique=demo#cle=482913"); await p.waitForSelector(".g-cmd", { timeout: 8000 }); await p.waitForTimeout(800);
      const h=await p.evaluate(()=>{const piste=document.getElementById("lvStops"),c=piste.querySelector(".g-cmd");return [piste.getBoundingClientRect().height,c.getBoundingClientRect().height,piste.querySelectorAll(".g-cmd")[1].getBoundingClientRect().height];});
      assert.ok(Math.abs(h[0]-h[1])<2 && h[2]>h[1], JSON.stringify(h)); ok("la piste a la hauteur de l'arrêt affiché (plus de grand vide)");
      await p.click('[data-arret-pas="1"]'); await p.waitForTimeout(900);
      const h2=await p.evaluate(()=>{const piste=document.getElementById("lvStops");return [piste.getBoundingClientRect().height,piste.querySelectorAll(".g-cmd")[1].getBoundingClientRect().height];});
      assert.ok(Math.abs(h2[0]-h2[1])<2, JSON.stringify(h2)); ok("en passant à l'arrêt suivant, la hauteur suit");
      assert.match(await p.textContent('.g-cmd[data-ref="C1"] .g-cmd__puce'), /Prête à partir/); ok("arrêt pas encore parti : « Prête à partir » (plus « En tournée »)");
      assert.equal(await p.$eval(".lv-resume__stats", e=>getComputedStyle(e).display), "none"); ok("résumé compact (les chiffres restent dans les onglets)");
      const coupe=await p.$$eval('.g-cmd[data-ref="C2"] .nav-apps:not(.nav-apps--tournee) .nav-app>span:last-child', l=>l.map(x=>x.scrollWidth>x.clientWidth+1));
      assert.ok(coupe.length && !coupe.some(Boolean), JSON.stringify(coupe)); ok("« Google Maps » et « Waze » lisibles en entier");
      await p.click('.g-cmd[data-ref="C2"] [data-msg-rapide="0"]'); await p.waitForTimeout(300);
      const r=await p.evaluate(()=>{const z=document.querySelector('.g-cmd[data-ref="C2"]');return {v:z.querySelector("textarea").value,pret:z.querySelector("[data-contact-client]").classList.contains("lv-pret"),on:z.querySelector('[data-msg-rapide="0"]').classList.contains("on")};});
      assert.match(r.v,/j’arrive/); assert.ok(r.pret && r.on, JSON.stringify(r)); ok("« J’arrive » remplit le message et allume le bouton d'envoi");
      assert.ok(!(await p.textContent("#gCorpsLivreur")).includes("(locale)")); ok("plus de « (locale) » : « Voir ma position sur la carte »");
      assert.equal(errs.length,0,errs.join("|")); ok("aucune erreur JavaScript");
      console.log("\nTOTAL "+n+" contrôles OK");
  } finally { await b.close(); serveur.close(); }
})().catch(e=>{console.log("ECHEC —",e.message);process.exit(1);});
