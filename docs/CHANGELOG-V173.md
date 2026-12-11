# CHANGELOG V173 — version ordinateur de la vitrine

Tout ce qui suit ne s'applique qu'à partir de 1024 px de large. Le téléphone et la tablette gardent exactement leur affichage (captures téléphone avant/après identiques, au bruit d'anticrénelage près, mesuré aussi entre deux captures de l'ancienne version).

## Ce qui change sur ordinateur
- **En-tête** : la barre d'onglets (Boutique, Panier, Suivi, Avis, Compte) passe dans l'en-tête, entre le nom de la boutique et les boutons recherche/panier. Plus de barre fixée en bas de l'écran.
- **Largeur** : la page passe de 640 px à 1200 px ; les pages de lecture (suivi, avis, infos, compte, rendez-vous, paiement) restent à 960 px pour rester lisibles.
- **Catalogue** : 4 colonnes pour les présentations en grille ; 2 colonnes pour les présentations en liste (élégante, premium, visuelle, signature, carte « menu » du café/restaurant, épicerie, prestations, artisanat). Les cartes mises en avant (pleine largeur sur téléphone) prennent 2 colonnes sur 4. Le tri n'occupe plus toute la largeur.
- **Fiche produit** : visuel ou carrousel à gauche (il reste visible en faisant défiler), nom, prix, formats, quantité et bouton à droite.
- **Panier** : articles à gauche, total et « Passer commande » dans un encadré à droite.
- **Commande** : coordonnées, adresse, créneau, note et questions du métier à gauche ; total, mode de service, canal de contact, parrainage, paiement, avis de vérification et « Confirmer » à droite.
- **Messages** : en bas à droite sur 380 px au lieu de couvrir toute la largeur.

## Technique
- Nouveau `docs/ordinateur.css`, chargé en dernier, entièrement sous `@media (min-width:1024px)`.
- `app.js` : `placerNavigation()` déplace `nav.onglets` dans `header.tete` quand l'écran fait au moins 1024 px et la remet à sa place sinon (écoute du changement de taille). Les clics restent délégués par `data-aller`.
- `rendrePanier` et `rendreCommander` : le contenu est entouré de `.cmd-grille > .cmd-col--infos + .cmd-col--recap`, sans changer l'ordre des éléments. Sans style sur téléphone.
- Les présentations par métier ciblent déjà `:root[...] #grille` ; la règle ordinateur utilise `:root:root:root #grille` pour passer devant elles uniquement dans la media query.
- Cache `?v=173`.

## Tests
- `tests/e2e/e2e-version-ordinateur-v173.js` (13 vérifications) : onglets dans l'en-tête et navigation, largeur, 2 et 4 colonnes, fiche en deux colonnes, panier et commande en deux colonnes, commande complète passée sur ordinateur, messages, retour de la barre en bas sous 1024 px, téléphone inchangé (barre en bas, une seule colonne, même ordre).

## NON VÉRIFIÉ
- Pas essayé sur la boutique en ligne (`gazier`) ni sur un vrai navigateur d'ordinateur : uniquement Chromium automatisé à 1440 × 900.
- Pas vérifié à l'œil pour chacune des présentations de chaque métier : le nombre de colonnes est contrôlé pour 11 combinaisons, l'apparence seulement pour 5.
