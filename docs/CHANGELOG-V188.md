# V188 — Bot de suivi des commandes, messages réglables

## Le bot (bot de la plateforme ET bot du commerçant)
- Menu fixe en bas de l'écran : **📋 Commandes · 🆕 Nouvelles · 📊 Aujourd'hui · 🔎 Chercher**.
- **🏠 Tableau de bord** : nombre de commandes par étape (🆕 nouvelles, ✅ à préparer, 📦 prêtes, 🚚 en route), un bouton par catégorie, accès direct au tableau de bord de la boutique.
- **Listes par étape**, 8 commandes par page (◀️ ▶️), de la plus ancienne à la plus récente.
- **Fiche de commande** : client, mode (livraison, retrait, colis), adresse, créneau, articles, total. Boutons : **⏩ étape suivante**, **↩️ revenir d'une étape**, **🗺️ itinéraire**, **❌ annuler** (avec confirmation), **⬅️ retour à la liste**, **🏠 accueil**.
- **📊 Aujourd'hui** : commandes reçues, chiffre d'affaires, panier moyen, livrées, annulées (heure de Paris).
- **🔎 Chercher** : il suffit d'envoyer la référence (ou `/ref AB12CD`).
- **Clients** qui écrivent au bot : message d'accueil de la boutique et leur identifiant Telegram. Ils ne voient jamais aucune commande.

## Chaque boutique ne voit que ses commandes
- Chaque action relit en base les boutiques liées à CE compte Telegram, et chaque commande est cherchée parmi elles seulement. Une référence ou un bouton d'une autre boutique donne « introuvable ».
- **Bot propre du commerçant** : branché automatiquement dès l'enregistrement du token, avec une adresse et une clé propres à SA boutique. Son token est relu chiffré en base. Il n'accepte que les codes de liaison de SA boutique. Liaison en un geste : « Relier mon bot ».
- Réservé à la formule Complète (V187).

## Messages du bot réglables depuis la gestion
- Réglages → Alertes et suivi → « Notifications — messages du bot » : message d'accueil, un message par étape (confirmée, prête, en route, livrée, annulée), case « Prévenir le client » pour mettre une étape en silence, signature.
- Variables : `{client}` (prénom), `{ref}`, `{boutique}`, `{total}`. Aperçu Telegram en direct.
- Les mêmes réglages s'appliquent partout : bot, tableau de bord, page livreur, notifications sur téléphone. Le texte du commerçant est toujours neutralisé : aucun code ne peut être injecté dans Telegram.

## Vérifié / non vérifié
- `tests/test-bot-suivi-v188.mjs` : 12 scénarios sur le vrai code du bot (clés, isolation entre boutiques, bot propre, pages, recherche, avancer / revenir, messages, silence, groupes).
- NON VÉRIFIÉ : un essai réel dans Telegram (à faire sur gazier).
- Cache : `?v=189`.
