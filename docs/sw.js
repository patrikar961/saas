/* SHOPTAVITRINE V185 — service worker prudent.
   - Pages (navigation) : toujours le réseau d'abord ; la copie en cache ne sert que hors connexion.
   - Fichiers versionnés (…?v=226) : cache d'abord (le numéro change à chaque mise à jour, donc jamais périmé).
   - Tout le reste (données, serveur, autres sites) : jamais intercepté.
   Changer VERSION efface les anciens caches.
   V186 : réception des notifications (commande, étape de livraison) et ouverture de la bonne page au toucher. */
var VERSION = "stv-246";
var PAGE_HORS_LIGNE = "<!doctype html><html lang=\"fr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
  "<title>Hors connexion</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#090b12;color:#f4f6fb;font-family:system-ui,sans-serif;text-align:center;padding:24px\">" +
  "<div><p style=\"font-size:40px;margin:0\">📶</p><h1 style=\"font-size:22px\">Pas de connexion</h1><p style=\"color:#aeb7c9\">Vérifiez votre réseau, puis réessayez.</p>" +
  "<button onclick=\"location.reload()\" style=\"margin-top:12px;min-height:48px;padding:0 22px;border:0;border-radius:14px;background:#b8ff45;color:#10150a;font-weight:800;font-size:16px\">Réessayer</button></div></body></html>";

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("message", function (e) { if (e.data === "activer") self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (c) { return c !== VERSION; }).map(function (c) { return caches.delete(c); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    /* V210 : la page est toujours revalidée auprès du serveur (pas de copie du navigateur vieille de quelques minutes). */
    // Une réponse redirigée ne peut pas servir une navigation (Safari la refuse) : on repasse alors par la requête d'origine.
    var frais = function () {
      return fetch(req.url, { cache: "no-cache", credentials: "same-origin" })
        .then(function (r) { return r.redirected ? fetch(req) : r; })
        .catch(function () { return fetch(req); });
    };
    e.respondWith(frais().then(function (rep) {
      if (rep && rep.ok) { var copie = rep.clone(); caches.open(VERSION).then(function (c) { c.put(req, copie); }); }
      return rep;
    }).catch(function () {
      return caches.match(req).then(function (r) {
        return r || new Response(PAGE_HORS_LIGNE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      });
    }));
    return;
  }

  if (url.searchParams.has("v") || /\/logo\//.test(url.pathname)) {
    e.respondWith(caches.match(req).then(function (r) {
      return r || fetch(req).then(function (rep) {
        if (rep && rep.ok) { var copie = rep.clone(); caches.open(VERSION).then(function (c) { c.put(req, copie); }); }
        return rep;
      });
    }));
  }
});

/* V186 — notification reçue (même application fermée). Le message est chiffré pour ce seul téléphone. */
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { corps: e.data ? e.data.text() : "" }; }
  var titre = String(d.titre || "ShopTavitrine").slice(0, 80);
  e.waitUntil(self.registration.showNotification(titre, {
    body: String(d.corps || "").slice(0, 300),
    icon: "logo/icon-192.png", badge: "logo/icon-192.png",
    tag: String(d.tag || "stv"), renotify: true,
    data: { url: String(d.url || "") }
  }));
});
/* Toucher la notification : on reprend un onglet déjà ouvert sur le site, sinon on l'ouvre. Seules nos propres adresses sont acceptées. */
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var cible = self.registration.scope;
  try {
    var u = new URL(e.notification.data && e.notification.data.url || "", self.registration.scope);
    if (u.origin === self.location.origin) cible = u.href;
  } catch (err) {}
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (liste) {
    for (var i = 0; i < liste.length; i++) {
      if (liste[i].url.indexOf(self.location.origin) === 0 && "focus" in liste[i]) {
        return liste[i].focus().then(function (c) { return c && c.navigate ? c.navigate(cible).catch(function () { return c; }) : c; });
      }
    }
    return self.clients.openWindow(cible);
  }));
});
