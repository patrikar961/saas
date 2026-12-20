# V271 — Icônes personnelles Telegram, WhatsApp et SMS dans « Nous joindre » et les contacts de la gestion

Cause : `contacts.js` dessinait lui-même les pictogrammes (avion Telegram, bulle WhatsApp, message SMS) sans chercher les fichiers de `docs/icones/`.
Correction : pour ces trois canaux, le dessin est posé dans un conteneur `data-ico-perso` ; `icones-canaux.js` le remplace par le fichier déposé (telegram.png, whatsapp.svg, sms.png/.svg/.webp/.jpg). Sans fichier, le dessin reste. E-mail, téléphone et réseaux sociaux ne changent pas.
Fichiers : docs/contacts.js, docs/icones-canaux.js, docs/tenant-loader.js, docs/index.html, docs/gestion.html, docs/sw.js.
Testé dans Chrome sur serveur local : les trois canaux remplacés à la bonne taille. Aucun fichier sms n'est encore dans le dépôt : tant qu'il manque, le SMS garde son dessin.
