# V219 — Telegram s'ouvre tout de suite après la commande

**Problème constaté.** Lors du test réel, le client avait choisi Telegram sans donner d'identifiant, mais il n'a rien reçu. Après la commande, il arrive sur l'écran de confirmation. Le bouton « Activer le suivi Telegram » n'existait que sur la page de suivi, et il ne l'a jamais vu.

**Correction.**
- Juste après « Confirmer la commande », la fenêtre « Dernière étape : être prévenu sur Telegram » s'ouvre d'elle-même. Un appui sur « Ouvrir Telegram » ouvre le bot de la boutique (`s_<REF>_<boutique>`), qui relie la commande au compte du client. Le client n'a plus qu'à toucher « Démarrer » si Telegram le demande.
- L'iPhone n'autorise pas une page à ouvrir une autre application sans appui : cet appui unique est donc le minimum possible.
- La fenêtre n'est proposée qu'une fois par commande. « Plus tard » la ferme, et l'encadré de la page de suivi reste disponible.
- Elle n'apparaît pas pour un client WhatsApp, SMS ou appel, ni pour une boutique sans bot.

Test : `tests/e2e/e2e-tg-auto-v219.js` (7 contrôles). Il échoue sur l'ancienne version.

Version de cache : `?v=215` / `stv-215`.
