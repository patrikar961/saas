# CHANGELOG V175 — pages légales de la vitrine

## Ce qui change
- **Réglages → Informations légales** : statut (entrepreneur individuel ou société), nom ou dénomination, forme juridique, capital, SIRET, immatriculation, adresse, e-mail, téléphone, franchise en base de TVA ou n° de TVA, responsable de la publication, médiateur de la consommation. La section indique ce qui manque, ou « Informations légales complètes ». Contrôles : e-mail valide, SIRET à 14 chiffres, site du médiateur en https.
- **Vitrine** : nouvelles pages « Mentions légales », « CGV » et « Confidentialité » (liens en bas de chaque page, onglets entre les trois, adresse directe `#/legal`).
  - Mentions légales : identité du vendeur, TVA, responsable de la publication, hébergement par ShopTavitrine.
  - CGV : objet, prix TTC (mention 293 B si franchise), commande, paiement, livraison et retrait (zone, frais, franchise et minimum de la boutique), rendez-vous et délai d'annulation (si activés), droit de rétractation de 14 jours et ses exceptions (L221-28), politique de retour de la boutique, garanties légales, médiation, droit français.
  - Confidentialité : responsable, données collectées, vérification d'identité (seulement si activée : documents envoyés directement à la boutique, seule une empreinte du numéro est gardée), finalités et bases légales, destinataires (boutique, livreur, ShopTavitrine comme prestataire technique), conservation, stockage dans le navigateur, services tiers (Base Adresse Nationale, OpenStreetMap, cdnjs, Telegram), droits et CNIL.
- **À la commande** : « En confirmant, vous acceptez les conditions générales de vente et la politique de confidentialité de la boutique », avec liens.
- Boutique sans informations légales : les pages restent lisibles et un bandeau indique qu'elles ne sont pas encore renseignées.

## Serveur
- `tenant-storefront-api` **v31 déployée** : `mentions_legales` ajouté à la liste blanche des réglages publics (champs connus seulement, longueurs bornées, lien du médiateur http(s) seulement, booléen strict). Aucune migration.

## Technique
- Nouveau `docs/legal.js` (`window.STVLegal`) chargé par la vitrine et l'espace commerçant. Identité de ShopTavitrine (`PLATEFORME`) à compléter par le propriétaire : un champ vide n'est pas affiché.
- Cache `?v=175`.

## Tests
- `tests/test-pages-legales-v175.mjs` (7) : vrai code serveur + module des textes.
- `tests/e2e/e2e-pages-legales-v175.js` (11) : saisie dans les Réglages, refus d'un SIRET incomplet, affichage des trois pages, lien à la commande, boutique sans informations.

## NON VÉRIFIÉ
- **Textes juridiques non relus par un juriste** : ce sont des modèles. Les faire relire avant d'ouvrir à de vrais commerçants.
- Identité de ShopTavitrine : ShopTavitrine, 8 rue Cade, 13014 Marseille (ville déduite du code postal), contact@shoptavitrine.fr. Si l'exploitant est une société ou un entrepreneur sous un autre nom, ajouter sa dénomination exacte (`PLATEFORME.editeur` dans `docs/legal.js`).
- Pas essayé sur `gazier` en ligne.

## Constat (non corrigé)
- La fonction de purge des positions GPS de plus de 2 minutes (`corner69_purge_stale_courier_positions`, V108) existe mais rien ne la déclenche : pas de tâche planifiée en base, aucun appel depuis les fonctions serveur. La page Confidentialité ne promet donc pas de durée pour la position du livreur.
