# V270 — Icône Telegram personnelle dans « Nous joindre » et les contacts de la gestion

Cause : `contacts.js` dessinait lui-même l'avion Telegram (bouton « Nous joindre » de l'onglet Infos de la vitrine, lignes de contacts dans la gestion) sans chercher `docs/icones/telegram.png`.
Correction : pour Telegram uniquement, le dessin est posé dans un conteneur `data-ico-perso="telegram"` ; `icones-canaux.js` le remplace par le fichier déposé. Sans fichier, l'avion dessiné reste. Les autres contacts (WhatsApp, e-mail, SMS, etc.) ne changent pas.
Fichiers : docs/contacts.js, docs/icones-canaux.js, docs/tenant-loader.js, docs/index.html, docs/gestion.html, docs/sw.js.
Testé dans Chrome sur un serveur local avec le vrai telegram.png : icône remplacée à la bonne taille, WhatsApp inchangé.
