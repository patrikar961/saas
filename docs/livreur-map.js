/* =========================================================
   SHOPTAVITRINE V75 — CARTE INTERACTIVE ET INFORMATION GPS LIVREUR
   Fournisseurs réels, aucune image statique :
   - Fond de carte : OpenStreetMap (tuiles) affiché avec Leaflet 1.9.4.
   - Adresse -> coordonnées : Nominatim (OpenStreetMap), 1 requête/s,
     résultat mis en cache (navigateur) pour ne pas recontacter le service.
   - Itinéraire routier : OSRM (serveur public de démonstration).
   Honnêteté : l'itinéraire est CALCULÉ à l'ouverture et à chaque
   actualisation (toutes les 30 s environ si la page est visible). Ce n'est
   ni un guidage ni un suivi en direct du trafic. La position reste locale
   par défaut. Elle n'est transmise aux clients que si le commerçant a activé
   l'option pour sa boutique ET si le livreur lance volontairement le partage
   et autorise la géolocalisation. Le partage s'arrête lorsque la page passe
   en arrière-plan ou que le livreur l'arrête.
   Repli : si Leaflet, les tuiles, le géocodage ou l'itinéraire sont
   indisponibles, la liste, les adresses et les liens Google Maps / Waze
   restent utilisables et un message le dit clairement.
   Pour la production à fort trafic, remplacer ces services publics par
   un fournisseur sous contrat (voir docs/INSTALLATION-LIVREUR-V50.md).
   ========================================================= */
(function () {
  "use strict";

  var LEAFLET_JS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
  var LEAFLET_CSS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
  var TUILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  var NOMINATIM = "https://nominatim.openstreetmap.org/search";
  var OSRM = "https://router.project-osrm.org/route/v1/driving/";
  var CLE_CACHE = "corner69.geocache.v1";
  var MAX_CACHE = 300;

  var etat = {
    L: null, carte: null, racine: null, marqueurs: {}, ligne: null, moi: null, precision: null,
    watch: null, generationGps: 0, commandes: [], coords: {}, onSelect: null, selection: "", statut: null,
    file: Promise.resolve(), jeton: 0, enregistrerGeo: null, transmettrePosition: null,
    suiviGpsAutorise: false, dernierEnvoiGps: 0, arreterPartage: null, ordreSig: "",
    /* V113 : accord donné par le livreur pendant cette session (reprise auto sur la livraison suivante). */
    consentement: false, reprendreAuRetour: false,
    /* V152 : dernière position connue, renvoyée régulièrement même si le livreur ne bouge pas. */
    dernierePos: null
  };
  /* V152 : un téléphone immobile ne déclenche plus watchPosition ; sans renvoi, le client
     perdait la position au bout de 2 minutes. On renvoie la dernière position connue
     (de moins de 10 minutes) toutes les 15 s tant que le partage est actif et la page visible. */
  function envoyerDernierePosition(force) {
    var p = etat.dernierePos;
    if (!p || etat.watch === null || !etat.suiviGpsAutorise || !etat.transmettrePosition || document.hidden) return false;
    if (Date.now() - p.t > 600000) return false;
    if (!force && Date.now() - etat.dernierEnvoiGps < 15000) return false;
    etat.dernierEnvoiGps = Date.now();
    try { etat.transmettrePosition(p.lat, p.lng, p.precision); } catch (e) {}
    return true;
  }
  if (typeof setInterval === "function") setInterval(function () { envoyerDernierePosition(false); }, 5000);
  /* V155 : le bouton devient « Masquer ma position » quand le partage est actif. */
  function majBouton() {
    if (!etat.racine) return;
    var b = etat.racine.querySelector("[data-carte-moi]");
    if (!b) return;
    var actif = etat.watch !== null;
    var txt = actif ? "🙈 Masquer ma position" : (etat.suiviGpsAutorise ? "📍 Partager ma position avec les clients" : "📍 Voir ma position sur la carte");
    if (b.textContent !== txt) b.textContent = txt;
    b.classList.toggle("lv-actif", actif);
    b.setAttribute("aria-pressed", actif ? "true" : "false");
    var e = etat.racine.querySelector("[data-gps-envoi]");
    if (e && !actif) { e.hidden = true; }
  }
  if (typeof setInterval === "function") setInterval(majBouton, 1000);
  /* V155 : témoin d'envoi visible par le livreur (envoyée / refusée / en attente). */
  function etatEnvoi(ok, texte) {
    if (!etat.racine) return;
    var e = etat.racine.querySelector("[data-gps-envoi]");
    if (!e) return;
    if (etat.watch === null) { e.hidden = true; return; }
    e.hidden = false;
    e.textContent = texte;
    e.setAttribute("data-etat", ok === true ? "ok" : ok === false ? "ko" : "attente");
  }

  function esc(v) {
    return String(v === null || v === undefined ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function adresseDe(c) {
    return [c.adresse, c.code_postal, c.ville].filter(function (x) { return x && String(x).trim(); }).join(", ");
  }
  function hash(s) {
    var h = 5381; s = String(s).toLowerCase().trim();
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }
  /* V272 : l'itinéraire prend la couleur d'accent de la boutique (repli : l'orange d'origine). */
  function couleurAccent() {
    var v = "";
    try { v = getComputedStyle(document.documentElement).getPropertyValue("--c-accent").trim(); } catch (e) {}
    return /^#[0-9a-f]{6}$/i.test(v) ? v : "#e8a24b";
  }
  /* Fond sombre ? (selon la palette) : la carte s'assombrit alors pour rester dans le ton de la page. */
  function fondSombre() {
    var v = "";
    try { v = getComputedStyle(document.documentElement).getPropertyValue("--c-fond").trim(); } catch (e) {}
    if (!/^#[0-9a-f]{6}$/i.test(v)) return true;
    var n = parseInt(v.slice(1), 16);
    return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 148;
  }
  function ambiance() {
    if (!etat.racine) return;
    if (fondSombre()) etat.racine.setAttribute("data-sombre", "1"); else etat.racine.removeAttribute("data-sombre");
  }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lireCache() { try { return JSON.parse(localStorage.getItem(CLE_CACHE)) || {}; } catch (e) { return {}; } }
  function ecrireCache(c) {
    try {
      var cles = Object.keys(c);
      if (cles.length > MAX_CACHE) cles.slice(0, cles.length - MAX_CACHE).forEach(function (k) { delete c[k]; });
      localStorage.setItem(CLE_CACHE, JSON.stringify(c));
    } catch (e) {}
  }

  /* ---------- Chargement de Leaflet (une seule fois) ---------- */
  var promesseLeaflet = null;
  function chargerLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (promesseLeaflet) return promesseLeaflet;
    promesseLeaflet = new Promise(function (ok, ko) {
      var css = document.createElement("link");
      css.rel = "stylesheet"; css.href = LEAFLET_CSS; css.crossOrigin = "";
      document.head.appendChild(css);
      var s = document.createElement("script");
      s.src = LEAFLET_JS; s.crossOrigin = "";
      s.onload = function () { window.L && window.L.map ? ok(window.L) : ko(new Error("Leaflet indisponible")); };
      s.onerror = function () { promesseLeaflet = null; ko(new Error("Le service cartographique n'a pas pu être chargé.")); };
      document.head.appendChild(s);
    });
    return promesseLeaflet;
  }

  /* ---------- Géocodage (file d'attente : 1 requête / seconde) ---------- */
  function geocoder(adresse) {
    var h = hash(adresse);
    var cache = lireCache();
    if (cache[h] && isFinite(cache[h].lat)) return Promise.resolve({ lat: cache[h].lat, lng: cache[h].lng, hash: h });
    var tache = etat.file.then(function () {
      var stop = window.AbortController ? new AbortController() : null;
      var t = stop ? setTimeout(function () { stop.abort(); }, 12000) : null;
      return fetch(NOMINATIM + "?format=jsonv2&limit=1&countrycodes=fr&accept-language=fr&q=" + encodeURIComponent(adresse),
        { headers: { Accept: "application/json" }, signal: stop ? stop.signal : undefined })
        .then(function (r) { if (t) clearTimeout(t); if (!r.ok) throw new Error("geo " + r.status); return r.json(); })
        .then(function (rows) {
          var p = rows && rows[0];
          if (!p) return null;
          var lat = parseFloat(p.lat), lng = parseFloat(p.lon);
          if (!isFinite(lat) || !isFinite(lng)) return null;
          var c = lireCache(); c[h] = { lat: lat, lng: lng }; ecrireCache(c);
          return { lat: lat, lng: lng, hash: h };
        })
        .then(function (v) { return pause(1100).then(function () { return v; }); },
          function (e) { if (t) clearTimeout(t); return pause(1100).then(function () { throw e; }); });
    });
    etat.file = tache.catch(function () {});
    return tache;
  }

  /* ---------- Interface ---------- */
  function creerRacine() {
    var r = document.createElement("section");
    r.className = "lv-carte";
    r.setAttribute("aria-label", "Carte de la tournée");
    r.innerHTML =
      '<div class="lv-carte__barre">' +
        '<b>Carte de la tournée</b>' +
        '<span class="lv-carte__actions">' +
          '<button class="btn btn--fantome btn--mini" type="button" data-carte-moi>📍 ' + (etat.suiviGpsAutorise ? 'Partager ma position avec les clients' : 'Voir ma position sur la carte') + '</button>' +
        '</span>' +
      '</div>' +
      '<p class="lv-carte__envoi" data-gps-envoi role="status" aria-live="polite" hidden></p>' +
      '<p class="lv-carte__gps-info" data-gps-info role="note" aria-live="polite"></p>' +
      '<div class="lv-carte__statut" role="status" aria-live="polite"></div>' +
      '<div class="lv-carte__zone" id="lvCarteZone" tabindex="-1"></div>' +
      '<p class="lv-carte__credit">Fond de carte © contributeurs OpenStreetMap · adresses : Nominatim · itinéraire : OSRM (estimation, hors trafic).</p>';
    r.addEventListener("click", function (e) {
      if (e.target.closest("[data-carte-moi]")) { basculerPosition(); }
    });
    return r;
  }
  function dire(txt, genre) {
    if (!etat.racine) return;
    var z = etat.racine.querySelector(".lv-carte__statut");
    z.textContent = txt || "";
    z.className = "lv-carte__statut" + (genre ? " lv-carte__statut--" + genre : "");
  }

  function actualiserInfoGps() {
    if (!etat.racine) return;
    var info = etat.racine.querySelector("[data-gps-info]");
    if (!info) return;
    info.textContent = etat.suiviGpsAutorise
      ? "Le commerçant a activé le suivi GPS pour les clients. Votre position ne sera partagée que si vous appuyez sur « Partager ma position avec les clients » et autorisez la localisation. Seules les livraisons en cours qui vous sont affectées sont concernées. Une fois activé, le partage reprend tout seul à chaque livraison suivante de la tournée ; il s’arrête si vous l’arrêtez, si vous quittez, ou quand la tournée est terminée. Si la page passe en arrière-plan, il se met en pause et reprend à votre retour."
      : "Le partage GPS client n’est pas activé pour cette boutique. Votre position reste locale sur ce téléphone et n’est pas transmise aux clients.";
  }

  function icone(rang, choisi) {
    return etat.L.divIcon({
      className: "lv-pin" + (choisi ? " lv-pin--actif" : ""),
      html: "<span>" + esc(rang) + "</span>", iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28]
    });
  }

  function lienPopup(c) {
    var a = adresseDe(c);
    var N = window.Corner69Nav;
    var liens = N ? '<a target="_blank" rel="noopener" href="' + esc(N.googleUn(a)) + '">Google Maps</a> · ' +
      '<a target="_blank" rel="noopener" href="' + esc(N.wazeUn(a)) + '">Waze</a>' : "";
    return "<b>" + esc(c.ref) + "</b><br>" + esc(c.client_nom || "") + "<br>" + esc(a) + (liens ? "<br>" + liens : "");
  }

  function dessiner() {
    if (!etat.carte) return;
    var L = etat.L, bornes = [], rang = 0;
    Object.keys(etat.marqueurs).forEach(function (k) { etat.carte.removeLayer(etat.marqueurs[k]); });
    etat.marqueurs = {};
    etat.commandes.forEach(function (c, i) {
      var p = etat.coords[c.ref];
      if (!p) return;
      var m = L.marker([p.lat, p.lng], { icon: icone(i + 1, c.ref === etat.selection), title: c.ref + " — arrêt " + (i + 1) })
        .addTo(etat.carte).bindPopup(lienPopup(c));
      m.on("click", function () { choisir(c.ref, true); });
      etat.marqueurs[c.ref] = m;
      bornes.push([p.lat, p.lng]);
      rang++;
    });
    if (etat.moi) bornes.push(etat.moi.getLatLng());
    if (bornes.length && !etat.cadre) { etat.carte.fitBounds(bornes, { padding: [30, 30], maxZoom: 15 }); etat.cadre = true; }
  }

  function demanderSegment(points) {
    var chemin = points.map(function (p) { return p.lng.toFixed(6) + "," + p.lat.toFixed(6); }).join(";");
    var stop = window.AbortController ? new AbortController() : null;
    var t = stop ? setTimeout(function () { stop.abort(); }, 12000) : null;
    return fetch(OSRM + chemin + "?overview=full&geometries=geojson", { signal: stop ? stop.signal : undefined })
      .then(function (r) {
        if (t) clearTimeout(t);
        if (!r.ok) throw new Error("osrm " + r.status);
        return r.json();
      }).then(function (d) {
        var route = d && d.routes && d.routes[0];
        if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates)) throw new Error("pas d'itinéraire");
        return route;
      }, function (e) { if (t) clearTimeout(t); throw e; });
  }

  function calculerItineraireComplet(pts, jeton) {
    /* OSRM public limite le nombre de coordonnées par requête. Les segments
       se chevauchent sur leur dernier/premier point : aucun arrêt n'est perdu. */
    var taille = 25, index = 0, coords = [], distance = 0, duree = 0;
    function suivant() {
      if (jeton !== etat.jeton) return Promise.reject(new Error("itinéraire remplacé"));
      var debut = index === 0 ? 0 : index - 1;
      var segment = pts.slice(debut, Math.min(debut + taille, pts.length));
      if (segment.length < 2) return Promise.resolve({ geometry: { coordinates: coords }, distance: distance, duration: duree });
      return demanderSegment(segment).then(function (route) {
        if (jeton !== etat.jeton) throw new Error("itinéraire remplacé");
        var morceaux = route.geometry.coordinates || [];
        if (coords.length && morceaux.length) morceaux = morceaux.slice(1);
        coords = coords.concat(morceaux);
        distance += Number(route.distance) || 0;
        duree += Number(route.duration) || 0;
        index = debut + segment.length;
        if (index < pts.length) return suivant();
        return { geometry: { coordinates: coords }, distance: distance, duration: duree };
      });
    }
    return suivant();
  }

  function tracer() {
    var L = etat.L, jeton = ++etat.jeton;
    if (etat.ligne) { etat.carte.removeLayer(etat.ligne); etat.ligne = null; }
    var pts = [];
    if (etat.moi) pts.push(etat.moi.getLatLng());
    etat.commandes.forEach(function (c) { var p = etat.coords[c.ref]; if (p) pts.push({ lat: p.lat, lng: p.lng }); });
    if (pts.length < 2) { return; }
    dire("Calcul de l’itinéraire…", "");
    calculerItineraireComplet(pts, jeton).then(function (route) {
      if (jeton !== etat.jeton) return;
      var ligne = route.geometry.coordinates.map(function (c) { return [c[1], c[0]]; });
      var couleur = couleurAccent();
      etat.ligne = L.featureGroup([
        L.polyline(ligne, { color: "#000", weight: 9, opacity: 0.28, lineCap: "round", lineJoin: "round", interactive: false }),
        L.polyline(ligne, { color: couleur, weight: 5, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false })
      ]).addTo(etat.carte);
      var km = (route.distance / 1000).toFixed(1).replace(".", ","), min = Math.round(route.duration / 60);
      dire("Itinéraire calculé dans l'ordre des arrêts : " + km + " km, environ " + min + " min (estimation hors trafic)." +
        (pts.length > 25 ? " Tracé assemblé en plusieurs segments pour couvrir tous les arrêts." : ""), "ok");
    }).catch(function () {
      if (jeton !== etat.jeton) return;
      etat.ligne = L.polyline(pts.map(function (p) { return [p.lat, p.lng]; }),
        { color: couleurAccent(), weight: 3, opacity: 0.85, dashArray: "6 8" }).addTo(etat.carte);
      dire("Calcul d'itinéraire indisponible : le tracé relie seulement les arrêts dans l'ordre (à vol d'oiseau). Utilisez Google Maps ou Waze pour la route.", "ko");
    });
  }

  function choisir(ref, depuisCarte) {
    etat.selection = ref;
    Object.keys(etat.marqueurs).forEach(function (k) {
      var i = etat.commandes.map(function (c) { return c.ref; }).indexOf(k);
      etat.marqueurs[k].setIcon(icone(i + 1, k === ref));
    });
    var m = etat.marqueurs[ref];
    if (m && etat.carte) { etat.carte.setView(m.getLatLng(), Math.max(etat.carte.getZoom(), 15)); m.openPopup(); }
    if (etat.onSelect) etat.onSelect(ref, !!depuisCarte);
  }

  /* V113 : démarrage du suivi, commun au bouton et à la reprise automatique. */
  function demarrerWatch(auto) {
    dire(auto ? "Reprise du partage GPS pour la livraison suivante…" : "Autorisez la localisation dans votre navigateur…", "");
    var generation = ++etat.generationGps;
    etat.watch = navigator.geolocation.watchPosition(function (pos) {
      /* clearWatch ne garantit pas l'annulation d'un callback déjà déclenché. */
      if (generation !== etat.generationGps || etat.watch === null) return;
      var ll = [pos.coords.latitude, pos.coords.longitude], premiere = !etat.moi;
      etat.dernierePos = { lat: pos.coords.latitude, lng: pos.coords.longitude, precision: pos.coords.accuracy || null, t: Date.now() };
      if (premiere) majBouton();
      if (etat.carte && etat.L) { /* V113 : la reprise auto peut précéder la création de la carte */
      if (!etat.moi) {
        etat.moi = etat.L.circleMarker(ll, { radius: 8, color: "#fff", weight: 3, fillColor: "#2f7df6", fillOpacity: 1 }).addTo(etat.carte);
        etat.precision = etat.L.circle(ll, { radius: Math.min(pos.coords.accuracy || 30, 500), color: "#2f7df6", weight: 1, fillOpacity: 0.08 }).addTo(etat.carte);
      } else { etat.moi.setLatLng(ll); etat.precision.setLatLng(ll).setRadius(Math.min(pos.coords.accuracy || 30, 500)); }
      }
      if (etat.suiviGpsAutorise && etat.transmettrePosition && Date.now() - etat.dernierEnvoiGps >= 15000) {
        etat.dernierEnvoiGps = Date.now();
        etat.transmettrePosition(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy || null);
      }
      if (premiere) {
        dire(etat.suiviGpsAutorise
          ? "Partage GPS activé : votre position est transmise aux clients concernés pendant les livraisons en cours."
          : "Votre position est affichée uniquement sur ce téléphone ; elle n'est pas transmise.", "ok");
        tracer();
      }
    }, function (err) {
      if (generation !== etat.generationGps) return;
      /* Une erreur de géolocalisation met fin au watch : purge aussi le
         partage serveur, sinon une ancienne position reste visible jusqu'à
         son expiration même si le téléphone ne peut plus fournir de GPS. */
      etat.generationGps++;
      if (etat.watch !== null && navigator.geolocation) navigator.geolocation.clearWatch(etat.watch);
      etat.watch = null;
      etat.dernierEnvoiGps = 0;
      etat.consentement = false; etat.reprendreAuRetour = false; /* erreur : le livreur doit relancer lui-même */
      if (etat.suiviGpsAutorise && etat.arreterPartage) {
        try { etat.arreterPartage(); } catch (e) {}
      }
      dire(err && err.code === 1
        ? "Localisation refusée : la carte et la tournée fonctionnent sans votre position. Le partage GPS a été arrêté. Vous pouvez l'autoriser dans les réglages du navigateur."
        : "Position indisponible pour le moment. Le partage GPS a été arrêté ; la tournée reste utilisable.", "ko");
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }

  /* V113 : reprise automatique, uniquement si le livreur a lui-même activé le partage pendant
     cette session, que le commerçant l'autorise toujours et que la page est visible. */
  function reprendreSiConsenti() {
    if (!etat.consentement || !etat.suiviGpsAutorise || etat.watch !== null || document.hidden || !navigator.geolocation) return false;
    etat.reprendreAuRetour = false;
    demarrerWatch(true);
    return true;
  }

  /* ---------- Position du livreur (avec son accord) ---------- */
  function basculerPosition() {
    if (!navigator.geolocation) { dire("La géolocalisation n'est pas disponible sur cet appareil. La carte reste utilisable sans votre position.", "ko"); return; }
    if (etat.watch !== null) {
      /* Invalide aussi un callback watchPosition déjà placé dans la file navigateur. */
      etat.generationGps++;
      navigator.geolocation.clearWatch(etat.watch); etat.watch = null;
      if (etat.suiviGpsAutorise && etat.arreterPartage) { try { etat.arreterPartage(); } catch (e) {} }
      if (etat.moi && etat.carte) { etat.carte.removeLayer(etat.moi); etat.moi = null; }
      if (etat.precision && etat.carte) { etat.carte.removeLayer(etat.precision); etat.precision = null; }
      etat.dernierEnvoiGps = 0;
      etat.consentement = false; /* arrêt volontaire : plus de reprise automatique */
      majBouton();
      dire("Position masquée : elle n'est plus partagée.", ""); tracer(); return;
    }
    etat.consentement = true; /* accord explicite : le partage reprendra tout seul sur la livraison suivante */
    demarrerWatch(false);
    majBouton();
  }

  /* ---------- Résolution des coordonnées ---------- */
  function resoudre() {
    var aFaire = etat.commandes.filter(function (c) { return !etat.coords[c.ref] && adresseDe(c); });
    /* Un cache serveur n’est valable que pour l’adresse exacte qui a été géocodée.
       Si le client modifie son adresse, on ignore l’ancien point et on géocode à nouveau. */
    var depuisServeur = etat.commandes.filter(function (c) {
      return !etat.coords[c.ref] && c.lat !== null && c.lng !== null &&
        isFinite(Number(c.lat)) && isFinite(Number(c.lng)) &&
        String(c.adresse_hash || "") === hash(adresseDe(c));
    });
    depuisServeur.forEach(function (c) { etat.coords[c.ref] = { lat: Number(c.lat), lng: Number(c.lng), adr: hash(adresseDe(c)) }; });
    aFaire = aFaire.filter(function (c) { return !etat.coords[c.ref]; });
    if (depuisServeur.length) { dessiner(); }
    if (!aFaire.length) { tracer(); return Promise.resolve(); }
    dire("Localisation des adresses… (" + aFaire.length + ")", "");
    var echecs = 0;
    return aFaire.reduce(function (p, c) {
      return p.then(function () {
        return geocoder(adresseDe(c)).then(function (g) {
          if (!g) { echecs++; return; }
          etat.coords[c.ref] = { lat: g.lat, lng: g.lng, adr: g.hash };
          if (etat.enregistrerGeo) { try { etat.enregistrerGeo(c.ref, g.lat, g.lng, g.hash); } catch (e) {} }
          dessiner();
        }, function () { echecs++; });
      });
    }, Promise.resolve()).then(function () {
      dessiner(); tracer();
      if (echecs) dire(echecs + " adresse(s) introuvable(s) ou service d'adresses indisponible : ces arrêts restent dans la liste, sans repère sur la carte.", "ko");
    });
  }

  /* ---------- API publique ---------- */
  var API = {
    /* Insère la carte dans « conteneur » (la carte survit aux rafraîchissements de la liste). */
    monter: function (conteneur, commandes, options) {
      options = options || {};
      etat.onSelect = options.onSelect || null;
      etat.enregistrerGeo = options.enregistrerGeo || null;
      etat.transmettrePosition = options.transmettrePosition || null;
      var partageEtaitAutorise = etat.suiviGpsAutorise;
      etat.arreterPartage = options.arreterPartage || null;
      etat.suiviGpsAutorise = options.suiviGpsAutorise === true;
      if (!etat.suiviGpsAutorise) {
        etat.consentement = false; etat.reprendreAuRetour = false;
        if (etat.watch !== null && navigator.geolocation) { etat.generationGps++; navigator.geolocation.clearWatch(etat.watch); etat.watch = null; }
        if (partageEtaitAutorise && etat.arreterPartage) {
          try { etat.arreterPartage(); } catch (e) {}
        }
        if (etat.moi && etat.carte) etat.carte.removeLayer(etat.moi);
        if (etat.precision && etat.carte) etat.carte.removeLayer(etat.precision);
        etat.moi = null; etat.precision = null;
      }
      if (!etat.racine) etat.racine = creerRacine();
      ambiance();
      majBouton();
      actualiserInfoGps();
      conteneur.appendChild(etat.racine);
      API.mettreAJour(commandes);
      reprendreSiConsenti(); /* V113 : livraison suivante / retour de pause */
      if (etat.carte) { setTimeout(function () { etat.carte.invalidateSize(); }, 50); return Promise.resolve(); }
      dire("Chargement de la carte…", "");
      return chargerLeaflet().then(function (L) {
        etat.L = L;
        var zone = etat.racine.querySelector("#lvCarteZone");
        etat.carte = L.map(zone, { zoomControl: true, attributionControl: true, tap: true }).setView([47.75, -3.37], 11);
        /* V272 : bouton « Tout voir » (recadre la carte sur tous les arrêts et la position du livreur). */
        var Recadrer = L.Control.extend({
          options: { position: "topright" },
          onAdd: function () {
            var b = L.DomUtil.create("button", "lv-recentrer");
            b.type = "button"; b.setAttribute("aria-label", "Voir tous les arrêts"); b.title = "Voir tous les arrêts"; b.textContent = "⤢";
            L.DomEvent.disableClickPropagation(b);
            L.DomEvent.on(b, "click", function () { etat.cadre = false; dessiner(); });
            return b;
          }
        });
        new Recadrer().addTo(etat.carte);
        L.tileLayer(TUILES, { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(etat.carte)
          .on("tileerror", function () {
            if (!etat.erreurTuiles) { etat.erreurTuiles = true; dire("Certaines tuiles de la carte n'ont pas pu être chargées (réseau ou service indisponible).", "ko"); }
          });
        dire("", "");
        return resoudre();
      }).catch(function (e) {
        dire((e && e.message ? e.message : "Carte indisponible") + " Les adresses et les liens Google Maps / Waze restent disponibles ci-dessous.", "ko");
        var z = etat.racine.querySelector("#lvCarteZone"); if (z) z.hidden = true;
      });
    },
    /* Nouvelles données : ne recalcule que ce qui change (adresses ou ordre). */
    mettreAJour: function (commandes) {
      etat.commandes = (commandes || []).filter(function (c) { return adresseDe(c); });
      var sig = etat.commandes.map(function (c) { return c.ref + "|" + hash(adresseDe(c)); }).join(";");
      Object.keys(etat.coords).forEach(function (ref) {
        var c = etat.commandes.filter(function (x) { return x.ref === ref; })[0];
        if (!c || etat.coords[ref].adr !== hash(adresseDe(c))) delete etat.coords[ref];
      });
      if (!etat.carte) return;
      if (sig === etat.ordreSig) { dessiner(); return; }
      etat.ordreSig = sig;
      /* Une tournée modifiée doit recadrer la carte sur ses nouveaux arrêts. */
      etat.cadre = false;
      resoudre();
    },
    choisir: function (ref) { if (etat.carte) choisir(ref, false); },
    desactiverSuiviGps: function (options) {
      var partageActif = etat.watch !== null || etat.suiviGpsAutorise;
      /* Tournée simplement vide : on garde l'accord pour la prochaine ; arrêt voulu ou sortie : on le retire. */
      if (!(options && options.garderConsentement)) { etat.consentement = false; etat.reprendreAuRetour = false; }
      etat.suiviGpsAutorise = false;
      if (etat.watch !== null && navigator.geolocation) { etat.generationGps++; navigator.geolocation.clearWatch(etat.watch); etat.watch = null; }
      /* Ne sollicite le serveur que si un partage ou un watch était réellement actif. */
      if (partageActif && etat.arreterPartage) { try { etat.arreterPartage(); } catch (e) {} }
      if (etat.moi && etat.carte) { etat.carte.removeLayer(etat.moi); etat.moi = null; }
      if (etat.precision && etat.carte) { etat.carte.removeLayer(etat.precision); etat.precision = null; }
      majBouton();
      actualiserInfoGps();
      /* V112 : message seulement si un partage ou un watch était réellement actif. */
      if (partageActif) dire("Le partage GPS est arrêté. Votre position n'est plus partagée avec les clients.", "");
    },
    /* V112 : permet à la liste d'afficher un arrêt GPS même quand la carte est hors DOM. */
    suiviActif: function () { return etat.watch !== null; },
    /* V152 : envoi immédiat (ex. juste après « Partir »). */
    envoyerMaintenant: function () { return envoyerDernierePosition(true); },
    etatEnvoi: etatEnvoi,
    /* V113 */
    basculerPosition: basculerPosition,
    reprendreSiConsenti: reprendreSiConsenti,
    consentementActif: function () { return etat.consentement === true; },
    detruire: function () {
      etat.consentement = false; etat.reprendreAuRetour = false;
      if (etat.watch !== null && navigator.geolocation) { etat.generationGps++; navigator.geolocation.clearWatch(etat.watch); etat.watch = null; }
      if (etat.suiviGpsAutorise && etat.arreterPartage) { try { etat.arreterPartage(); } catch (e) {} }
      etat.dernierEnvoiGps = 0;
    },
    _etat: etat
  };
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && etat.watch !== null) {
      /* Pause (pas un arrêt voulu) : l'accord est conservé et le partage reprend au retour.
         V275 : le téléphone coupe le GPS des pages en arrière-plan ; on arrête l'écoute locale SANS effacer la
         dernière position côté serveur : le client la garde (« il y a N min », 10 minutes au plus).
         « Masquer ma position » l'efface toujours immédiatement. */
      var accord = etat.consentement;
      etat.generationGps++;
      if (navigator.geolocation) navigator.geolocation.clearWatch(etat.watch);
      etat.watch = null;
      etat.dernierEnvoiGps = 0;
      majBouton();
      etat.consentement = accord; etat.reprendreAuRetour = accord;
    } else if (!document.hidden && etat.reprendreAuRetour) {
      reprendreSiConsenti();
    }
  });
  window.Corner69LivreurMap = API;
})();
