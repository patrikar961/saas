# V169 — Parcours par métier, étape 1 : questions au client

**But :** le formulaire de commande pose les questions utiles au métier de la boutique.

| Question | Proposée par défaut pour | Où apparaît la réponse |
|---|---|---|
| 🎁 C'est pour offrir (destinataire, téléphone, message de la carte) | fleuriste, bijoux, luxe, enfants | fiche commande, notification ; le livreur voit le destinataire, **jamais le message de la carte** |
| 📅 Date souhaitée | fleuriste, artisanat, services | fiche commande, notification, page livreur |
| ⚠️ Allergies et précisions | café, restaurant, épicerie | fiche commande, notification |
| ✍️ Personnalisation (gravure, prénom…) | bijoux, artisanat | fiche commande, notification |

- Réglages → « Questions au client » : le commerçant coche ou décoche chaque question ; son choix remplace les questions conseillées pour son métier.
- Serveur (`tenant-storefront-api` v27) : réponses nettoyées et bornées (80/30/300/120 caractères), date AAAA-MM-JJ entre aujourd'hui et un an, téléphone du destinataire vérifié ; stockées dans `client.metier`. Sans réponse, rien ne change (rétrocompatible). Réglages publics : `questions_client` en booléens seulement.
- SQL `tenant_courier_tour_read_v169` (additive) : enveloppe la lecture atomique v96 sans la modifier et ajoute destinataire, téléphone du destinataire et date souhaitée. Réservée au service serveur. Testée en transaction annulée.
- `tenant-courier-api` v17 : la tournée lit v169.
- Démo : mêmes questions, réponses enregistrées sur l'appareil et visibles dans la gestion et la page livreur.

**Tests :** `tests/test-parcours-metier-v169.mjs` (8 contrôles, vrai code serveur), `tests/e2e/e2e-parcours-metier-v169.js` (13 contrôles). Trois tests de tournée (V75, V94, V96) acceptent désormais v169 **uniquement** si sa migration délègue à v96 avec la session et reste réservée au serveur.

**Non vérifié :** aucune vraie commande n'a encore utilisé les versions en ligne (le réseau de mon environnement ne joint pas le serveur) ; le code déployé est celui testé par le harnais.

**Étapes suivantes prévues :** vocabulaire et étapes selon le métier ; réservations pour les métiers de service.
