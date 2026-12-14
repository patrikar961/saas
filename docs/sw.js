/* SHOPTAVITRINE V185 — service worker prudent.
   - Pages (navigation) : toujours le réseau d'abord ; la copie en cache ne sert que hors connexion.
   - Fichiers versionnés (…?v=185) : cache d'abord (le numéro change à chaque mise à jour, donc jamais périmé).
   - Tout le reste (données, serveur, autres sites) : jamais intercepté.
   Changer VERSION efface les anciens caches. */
var VERSION = "stv-185";
var PAGE_HORS_LIGNE = "<!doctype html><html lang=\"fr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
  "<title>Hors connexion</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#090b12;color:#f4f6fb;font-family:system-ui,sans-serif;text-align:center;padding:24px\">" +
  "<div><p style=\"font-size:40px;margin:0\">📶</p><h1 style=\"font-size:22px\">Pas de connexion</h1><p style=\"color:#aeb7c9\">Vérifiez votre réseau, puis réessayez.</p>" +
  "<button onclick=\"location.reload()\" style=\"margin-top:12px;min-height:48px;padding:0 22px;border:0;border-radius:14px;background:#b8ff45;color:#10150a;font-weight:800;font-size:16px\">Réessayer</button></div></body></html>";

self.addEventListener("install", function () { self.skipWaiting(); });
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
    e.respondWith(fetch(req).then(function (rep) {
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
