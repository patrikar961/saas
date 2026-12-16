# V230 — Vérification d'identité directement dans la boutique

- **Client** : à sa première commande, juste après « Confirmer », deux tuiles dans la page : « 📷 Photo de votre pièce d'identité » (appareil photo arrière) et « 🤳 Selfie vidéo de 3 à 5 secondes » (caméra avant, avec le texte à dire). Chaque envoi coche sa tuile ; quand les deux sont envoyés : « ✅ Bien reçu ! La boutique vérifie et confirme votre commande. » Plus besoin d'ouvrir WhatsApp ou Telegram.
- WhatsApp / Telegram / bot ne servent plus qu'en **secours**, affichés seulement si l'envoi échoue (réglage facultatif côté commerçant).
- **Commerçant** : sur la commande, « 👀 Voir la pièce et le selfie » affiche la photo et la vidéo (liens de 10 minutes). Il est prévenu sur Telegram quand les deux sont reçus. « Identité vérifiée » ou « Refuser » efface aussitôt les documents.
- **Confidentialité** : espace de stockage privé (aucune adresse publique), visible par le seul propriétaire de la boutique — jamais par l'assistance ShopTavitrine. Effacement à la décision, quand la commande se termine, et au plus tard 7 jours après le dépôt (minuteur horaire). Page « Confidentialité » des boutiques mise à jour.
- **Correctif** : en ligne, l'indication « vérification à faire » était perdue juste après la commande (le client ne voyait les consignes que sur la page de suivi). Elle s'affiche maintenant dès la confirmation.
- Base : espace `corner69-verif` (privé, 50 Mo), table `tenant_verif_files`, marquage automatique à la décision, minuteur `corner69-verif-purge` (pg_cron). Nouvelle fonction `verif-api`.

Tests : `tests/test-verif-api-v230.mjs` (13, vrai code serveur), `tests/e2e/e2e-verif-boutique-v230.js` (7) ; v172 et v175 mis à jour.
NON VÉRIFIÉ : prise de photo et de vidéo sur un vrai iPhone / Android ; envoi réel vers le stockage.
