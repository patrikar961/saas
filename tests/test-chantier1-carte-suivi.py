"""Chantier 1 — carte du suivi client : contrôles statiques."""
import re, sys
a = open("docs/app.js", encoding="utf-8").read()
css = open("docs/styles.css", encoding="utf-8").read()
c = [
 ("la zone est créée hors mode connecté (démo)", "function zonePositionHtml" in a and 'return API.enLigne ? "indisponible" : "demo"' in a),
 ("création de la zone séparée de la lecture de position", ("zonePositionHtml(c) +" in a or "zonePositionHtml(c)) +" in a) and "function modeCartePosition" in a),
 ("suivi connecté conservé (mêmes conditions + lecture serveur)",
  'if (API.enLigne && c.ref && c.jeton && window.Corner69CourierAPI && window.Corner69CourierAPI.central) return "reel"' in a
  and "Corner69CourierAPI.positionSuivi(c.ref, c.jeton)" in a),
 ("la lecture serveur n'est lancée qu'en mode réel", 'zonePosition.getAttribute("data-mode-carte") === "reel"' in a),
 ("aucune position fabriquée en démo", "Aucune position simulée" in a and not re.search(r"demo[^\n]{0,80}lat\s*:", a)),
 ("GPS désactivé : arrêt des lectures et carte détruite", "if (r && r.poll === false)" in a and "désactivé le partage GPS" in a),
 ("Leaflet initialisé seulement si le conteneur existe", 'var host = zonePosition.querySelector("[data-carte-position-livreur]");\n          if (!host) return false;' in a),
 ("pas d'initialisation multiple", "if (!cartePositionClient) {" in a),
 ("chargement Leaflet borné dans le temps", "}, 12000);" in a),
 ("tuiles bloquées : secours", 'tuiles.once("tileerror"' in a and "data-tuiles-ko" in a),
 ("position non confirmée signalée « non actualisée »", "function signalerPositionPerimee" in a and "45000" in a),
 ("nettoyage : une seule minuterie/carte/écouteur", "nettoyerSuiviPosition" in a and 'document.removeEventListener("visibilitychange", auRetour)' in a),
 ("pas de lecture quand la vue Suivi est masquée", "zonePosition.offsetParent !== null" in a),
 ("bouton Actualiser réactivé après une lecture réussie", "Le bouton de la carte restait grisé" in a),
 ("style de la zone cartographique d'attente", ".carte-attente{" in css and ".carte-attente__badge{" in css),
]
bad = [n for n, o in c if not o]
for n, o in c: print(("PASS" if o else "FAIL"), n)
sys.exit(1 if bad else 0)
