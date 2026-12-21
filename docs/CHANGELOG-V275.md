# V275 — Suivi du livreur : le client garde la dernière position

Une page web ne peut pas utiliser le GPS quand elle n'est pas à l'écran (limite de l'iPhone et d'Android). Jusqu'ici, dès que le livreur quittait sa page (autre application, Waze, écran verrouillé), sa position était effacée et le client ne voyait plus rien.

- Quand le livreur quitte sa page, le GPS s'arrête sur son téléphone mais sa **dernière position reste visible pour le client, 10 minutes au plus** ; le partage reprend tout seul à son retour.
- Côté client : « 📍 Dernière position connue à HH:MM (il y a N min). Le livreur a quitté son application ou n'a plus de réseau : elle se mettra à jour dès son retour. », repère atténué.
- Côté livreur : le témoin d'envoi rappelle de garder la page ouverte.
- « Masquer ma position » efface toujours immédiatement ; jeton de suivi, OFF commerçant et commande terminée toujours respectés.
- Base : lecture publique (`tenant_courier_tracking_gps_read_v88`) et purge automatique (`corner69_purge_stale_courier_positions`) passent de 2 à 10 minutes ; la lecture renvoie aussi l'âge de la position. Migration testée en transaction annulée.

Fichiers : app.js, livreur-map.js, livreur.js, tenant-loader.js, index.html, gestion.html, livreur.html, sw.js (stv-275).
Tests : `tests/test-v275-gps-derniere-position.js` (5).
NON VÉRIFIÉ : sur deux vrais téléphones (livreur + client).
