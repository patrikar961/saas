# V222 — Côté commerçant : plus de confusion entre Telegram, WhatsApp et les notifications

**En haut des réglages : « Où arrivent vos nouvelles commandes ? »**
- 📱 Sur ce téléphone et ✈️ Sur Telegram, avec pour chacun son état (✅ Activé, Pas encore, Bloqué, Installer l'icône d'abord) et un bouton « Activer ».
- Ce bouton ouvre directement la bonne rubrique.

**Réglages rangés comme le commerçant pense**
- 🔔 **Être prévenu de mes commandes** : « Sur ce téléphone » et « Sur Telegram ». Il s'agit de moi, le commerçant.
- 💬 **Prévenir mes clients** : « Comment vos clients sont prévenus », les canaux proposés, les messages envoyés aux clients, le bot Telegram de la boutique (accueil et menu), les noms des étapes, les coordonnées.
- 🛒 **Ventes et livraison** : le suivi GPS du livreur y est maintenant.
- 🪪 **Clients et informations légales** : questions, vérification d'identité, mentions légales.
- Le bot Telegram n'est plus rangé par erreur dans « Ma boutique ».

**« Comment vos clients sont prévenus » (nouvelle rubrique)**
- ✈️ Telegram : automatique.
- 🔔 Notification : automatique.
- 🟢 WhatsApp ou SMS : en un appui, avec le bouton « Prévenir » de la commande (message déjà écrit).
- 📞 Appel : le numéro est dans la commande.

**Premiers pas** : nouvelle étape « Être prévenu de vos commandes », avec un bouton qui ouvre la bonne rubrique. Elle est cochée dès que ce téléphone ou Telegram est activé.

**Titres plus simples** : « Sur ce téléphone », « Sur Telegram », « Messages envoyés à vos clients », « Votre bot Telegram : accueil et menu ».

Tests : `tests/e2e/e2e-commercant-clair-v222.js` (7 contrôles) ; tests V188, V200 et V203 adaptés aux nouveaux titres. Version de cache : `?v=218` / `stv-218`.
