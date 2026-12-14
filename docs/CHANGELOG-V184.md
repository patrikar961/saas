# V184 — Domaine shoptavitrine.com, boutons de suivi Telegram, synchronisation, finitions

## Domaine shoptavitrine.com
- Diagnostic : depuis le passage au domaine, le serveur refusait les appels venant de la nouvelle adresse (gestion, livreur, connexion). Réglage `ADMIN_ORIGIN` mis à jour par le propriétaire.
- Page de présentation : liens relatifs (fonctionnent sur le domaine, l'ancienne adresse et en local) ; `tenant-config.js` versionné sur toutes les pages pour ne plus garder l'ancienne configuration en cache.

## Boutons de suivi sur Telegram (fonctions redéployées)
- Client : bouton « 📦 Suivre ma commande » sous les messages (commande reçue, chaque étape, paiement confirmé, identité vérifiée, livreur en route). Il ouvre la page de suivi de la boutique avec la référence déjà remplie.
- Commerçant (nouvelle commande) : « 📋 Voir et traiter » (bot de la plateforme) et « 🖥️ Ouvrir mon tableau de bord ».
- Si Telegram refuse les boutons, le message part quand même, sans boutons. Pas de bouton tant que l'adresse du site est une adresse github.io.
- Vitrine : `?ref=…#suivi` met la commande en premier si elle est connue sur l'appareil, sinon pré-remplit la référence (et le téléphone mémorisé) dans « Retrouver une commande ».
- Versions déployées : telegram-link v21, tenant-courier-api v21, tenant-storefront-api v36, tenant-business-api v42.
- Test : `tests/test-boutons-suivi-v184.mjs` (vrai code de la fonction, base et Telegram simulés).

## Synchronisation du dépôt avec Supabase
- Ajout au dépôt du code déployé hors dépôt : `shopvitrine-bot` (bot de présentation avec captcha), `telegram-link` (bot commerçant : liste, fiche, étapes, retour, annulation), `emails-fr-setup` et `telegram-webhook-setup` (neutralisées), correctif d'origine de `admin-boutiques`.
- Migrations du bot de présentation reconstituées depuis la base (`shopvitrine_bot_users`, captcha image), vérifiées rejouables en transaction annulée.

## Page de présentation, accessibilité
- Typographie française : espace insécable avant « ? » et « ! » (plus de point d'interrogation seul en début de ligne).
- « DÉMO LOCALE ACTIVE » → « DÉMONSTRATION GRATUITE » ; mention des codes de démonstration sans jargon.
- Zones tactiles : bouton « Espace commerçant » 44 px, croix du bandeau cookies 44 px, liens du pied de vitrine 44 px, case des conditions d'inscription agrandie.
- Cache des fichiers : `?v=184`.
