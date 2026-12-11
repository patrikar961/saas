# V170 — Parcours par métier, étape 2 : noms des étapes selon le métier

Les étapes restent les mêmes côté serveur (`en_cours → confirmee → preparee → expediee → livree`) ; seuls les mots changent.

| Vocabulaire | Métiers (par défaut) | Gestion | Message « Prévenir » / Telegram à la confirmation | Suivi client (étape 2) |
|---|---|---|---|---|
| Standard | tous les autres | Confirmer → Confirmée → Préparée | ✅ Commande confirmée | Commande en préparation |
| Cuisine | café, restaurant | Accepter la commande → En préparation → Marquer prête / Prête | 👨‍🍳 … acceptée, nous la préparons | En préparation |
| Confection | fleuriste, artisanat, bijoux | Accepter la commande → En confection → Marquer prête / Prête | ✂️ … acceptée, nous la confectionnons | En confection |

- « Prête » remplace « Préparée » uniquement en livraison ; en retrait et en envoi, les mots du mode restent (« Prête à retirer », « Colis prêt »).
- Réglages → « Noms des étapes » : « Selon mon métier » (défaut), Standard, Cuisine ou Confection.
- Serveur : `tenant-business-api` v34 (message Telegram de confirmation selon le vocabulaire, lecture des réglages seulement à cette étape) ; `tenant-storefront-api` v28 (réglage public, valeurs fermées).

**Tests :** `tests/test-vocabulaire-metier-v170.mjs` (8, vrai code serveur), contrôle ajouté à `test-parcours-metier-v169.mjs`, `tests/e2e/e2e-vocabulaire-metier-v170.js` (13).

**Non vérifié :** pas encore de vraie commande sur ces versions en ligne.

**Étape suivante prévue :** réservations pour les métiers de service.
