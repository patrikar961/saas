/* ShopTavitrine V202 — guide « Ajouter à l'écran d'accueil ».
   - Android / Chrome / Edge : la fenêtre d'installation du navigateur s'ouvre directement (STVPwa).
   - iPhone / iPad : aucun navigateur ne permet d'ouvrir « Sur l'écran d'accueil » à la place de l'utilisateur.
     On affiche donc les 3 gestes, adaptés au navigateur (Safari, Chrome, Firefox), avec une flèche
     qui montre où se trouve le bouton Partager. Dans Telegram, Snapchat, Instagram ou TikTok, on explique
     d'abord d'ouvrir la page dans Safari (l'ajout n'y est pas possible).
   - Ouvert par STVGuideInstall.ouvrir(), ou automatiquement quand l'adresse se termine par #ajouter-ecran
     (l'ancre est retirée aussitôt pour que l'icône installée ouvre la page normale). */
(function () {
  "use strict";
  var ua = navigator.userAgent || "";
  var ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var android = /android/i.test(ua);
  var dansAppli = !!(window.TelegramWebviewProxy || window.TelegramWebviewProxyProto) || /Telegram|Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly|Line\/|Twitter/i.test(ua);
  var chromeIOS = ios && /CriOS/i.test(ua), firefoxIOS = ios && /FxiOS/i.test(ua);
  var ICO = {
    partager: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/></svg>',
    ajouter: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>',
    points: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.5"/></svg>',
    boussole: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>'
  };
  function urlPourSafari() {
    try {
      var u = new URL(location.href);
      u.hash = "";
      Array.from(u.searchParams.keys()).forEach(function (k) { if (/^tgWebApp/i.test(k)) u.searchParams.delete(k); });
      return u.href;
    } catch (e) { return location.origin + location.pathname + location.search; }
  }
  function ouvrirDansSafari() {
    var webApp = window.Telegram && window.Telegram.WebApp;
    if (!webApp || typeof webApp.openLink !== "function") return false;
    try { webApp.openLink(urlPourSafari()); return true; } catch (e) { return false; }
  }
  function etapes() {
    if (dansAppli) return { fleche: "", titre: "Ouvrez d’abord la page dans Safari", ouvrirSafari: !!(window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.openLink === "function"), liste: [
      [ICO.points, "Touchez le menu <b>•••</b> en haut de l’écran"],
      [ICO.boussole, "Choisissez <b>Ouvrir dans le navigateur</b> (ou « Ouvrir dans Safari »)"],
      [ICO.ajouter, "Dans Safari, touchez de nouveau <b>Installer l’application</b>"]] };
    if (ios) return { fleche: chromeIOS ? "haut" : "bas", titre: "Ouvrez Safari, puis ajoutez ShopTavitrine", liste: [
      [ICO.boussole, "<b>1. Touchez la boussole en bas à droite</b> de cette fenêtre pour ouvrir la page dans Safari."],
      [ICO.partager, chromeIOS ? "Dans Safari, touchez <b>Partager</b> en haut à droite"
        : firefoxIOS ? "Dans Safari, touchez <b>Partager</b> en bas"
        : "<b>2. Dans Safari</b>, touchez <b>Partager</b> en bas de l’écran"],
      [ICO.ajouter, "<b>3. Choisissez</b> <b>Sur l’écran d’accueil</b>"],
      [ICO.ok, "<b>4. Touchez Ajouter</b> : l’icône ShopTavitrine apparaît sur votre téléphone"]] };
    if (android) return { fleche: "haut", titre: "Ajoutez ShopTavitrine à votre écran d’accueil", liste: [
      [ICO.points, "Touchez le menu <b>⋮</b> en haut à droite"],
      [ICO.ajouter, "Choisissez <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>"],
      [ICO.ok, "Confirmez avec <b>Installer</b>"]] };
    return { fleche: "", titre: "Installez ShopTavitrine sur cet ordinateur", liste: [
      [ICO.ajouter, "Cliquez sur l’icône d’installation à droite de la barre d’adresse"],
      [ICO.points, "Ou ouvrez le menu du navigateur, puis <b>Installer ShopTavitrine</b>"],
      [ICO.ok, "Confirmez avec <b>Installer</b>"]] };
  }
  var CSS = ".stv-gi{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,6,10,.72);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}" +
    ".stv-gi__carte{position:relative;width:min(420px,100%);padding:22px 20px 18px;border-radius:24px;background:#111522;border:1px solid #283044;color:#f4f6fb;box-shadow:0 30px 80px rgba(0,0,0,.5);animation:stvGi .2s ease-out}" +
    "@keyframes stvGi{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}" +
    ".stv-gi__tete{display:flex;align-items:center;gap:12px;margin-bottom:14px}.stv-gi__tete img{width:48px;height:48px;border-radius:13px;flex:none}" +
    ".stv-gi h2{margin:0;font-size:18px;line-height:1.25;letter-spacing:-.01em}" +
    ".stv-gi ol{list-style:none;margin:0;padding:0;display:grid;gap:8px}" +
    ".stv-gi li{display:flex;align-items:center;gap:12px;padding:11px 12px;border-radius:14px;background:#0c101b;border:1px solid #232a3a;font-size:14.5px;line-height:1.35}" +
    ".stv-gi li b{color:#fff}.stv-gi__n{flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:8px;background:#b8ff45;color:#10150a;font-weight:800;font-size:13px}" +
    ".stv-gi li svg{flex:none;width:22px;height:22px;fill:none;stroke:#b8ff45;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}" +
    ".stv-gi__browser{display:block;width:100%;margin-top:14px;min-height:50px;padding:10px 14px;border:0;border-radius:14px;background:#b8ff45;color:#10150a;font:inherit;font-weight:800;font-size:15.5px;cursor:pointer}" +
    ".stv-gi__ok{display:block;width:100%;margin-top:10px;min-height:48px;border:0;border-radius:14px;background:#b8ff45;color:#10150a;font:inherit;font-weight:800;font-size:15.5px;cursor:pointer}" +
    ".stv-gi__fleche{position:fixed;z-index:10000;width:46px;height:46px;display:grid;place-items:center;border-radius:50%;background:#b8ff45;color:#10150a;box-shadow:0 10px 30px rgba(184,255,69,.45);pointer-events:none}" +
    ".stv-gi__fleche svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}" +
    ".stv-gi__fleche--bas{left:calc(50% - 23px);bottom:max(14px,env(safe-area-inset-bottom));animation:stvGiBas 1s ease-in-out infinite}" +
    ".stv-gi__fleche--haut{right:16px;top:max(10px,env(safe-area-inset-top));animation:stvGiHaut 1s ease-in-out infinite}" +
    "@keyframes stvGiBas{50%{transform:translateY(8px)}}@keyframes stvGiHaut{50%{transform:translateY(-8px)}}" +
    "@media (prefers-reduced-motion:reduce){.stv-gi__carte,.stv-gi__fleche{animation:none}}";
  function fermer() { var g = document.getElementById("stvGuideInstall"); if (g) g.remove(); var f = document.getElementById("stvGuideFleche"); if (f) f.remove(); }
  function ouvrir() {
    fermer();
    if (!document.getElementById("stvGuideCss")) { var st = document.createElement("style"); st.id = "stvGuideCss"; st.textContent = CSS; document.head.appendChild(st); }
    var e = etapes(), d = document.createElement("div");
    d.className = "stv-gi"; d.id = "stvGuideInstall"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "stvGiTitre");
    d.innerHTML = '<div class="stv-gi__carte"><div class="stv-gi__tete"><img src="logo/icon-192.png" alt=""><h2 id="stvGiTitre">' + e.titre + '</h2></div><ol>' +
      e.liste.map(function (x, i) { return '<li><span class="stv-gi__n">' + (i + 1) + '</span>' + x[0] + '<span>' + x[1] + '</span></li>'; }).join("") +
      '</ol>' + (e.ouvrirSafari ? '<button type="button" class="stv-gi__browser">Ouvrir cette boutique dans Safari</button>' : '') + '<button type="button" class="stv-gi__ok">J’ai compris</button></div>';
    d.addEventListener("click", function (ev) {
      if (ev.target.closest(".stv-gi__browser")) { ouvrirDansSafari(); return; }
      if (ev.target === d || ev.target.closest(".stv-gi__ok")) fermer();
    });
    document.body.appendChild(d);
    if (e.fleche) {
      var f = document.createElement("div"); f.id = "stvGuideFleche"; f.className = "stv-gi__fleche stv-gi__fleche--" + e.fleche; f.setAttribute("aria-hidden", "true");
      f.innerHTML = e.fleche === "bas" ? '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12l7 7 7-7"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
      document.body.appendChild(f);
    }
    try { d.querySelector(".stv-gi__ok").focus({ preventScroll: true }); } catch (x) {}
  }
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") fermer(); });
  /* Installation : fenêtre du navigateur si elle existe, sinon le guide. */
  function installer() {
    var P = window.STVPwa;
    if (P && P.estInstallee && P.estInstallee()) return Promise.resolve("installee");
    if (P && P.peutInstaller && P.peutInstaller()) return P.installer();
    ouvrir(); return Promise.resolve("guide");
  }
  window.STVGuideInstall = { ouvrir: ouvrir, fermer: fermer, installer: installer, ios: ios };
  if (location.hash === "#ajouter-ecran") {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (x) {}
    var go = function () { setTimeout(ouvrir, 350); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  }
}());
