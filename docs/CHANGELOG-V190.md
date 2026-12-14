# ShopTavitrine V190 — boutiques d'exemple

## Six vraies boutiques d'exemple
Café Lumière (café), La Table d'Anna (restaurant), Maison Lin (mode), Atelier Pétales (fleuriste), Institut Douceur (beauté), L'Épicerie du Coin (épicerie).
Adresses : `index.html?boutique=exemple-cafe`, `exemple-restaurant`, `exemple-mode`, `exemple-fleuriste`, `exemple-beaute`, `exemple-epicerie`.
- 7 à 9 produits chacune, avec catégories, prix, tailles ou formats ; modèle de vitrine, couleurs et présentation choisis selon l'activité.
- **Visuels** : 48 pictogrammes dessinés (`docs/exemples/…svg`, icônes libres Lucide et Phosphor sur fond aux couleurs de la boutique), plus aucun emoji.
- Noms de boutiques et produits inventés.

## Aucune vente possible
- Bandeau en haut de la vitrine : « 👀 Boutique d'exemple : tout est cliquable, rien n'est vendu · Créer la mienne → ».
- La vitrine refuse commande, réservation, avis et déclaration de paiement sans rien envoyer.
- La base refuse aussi toute commande, réservation ou fiche (garde `platform_exemple_garde_v190`, colonne `platform_boutiques.exemple`).

## Page de présentation
- Nouveau bouton rond **Exemples** à côté de « Thème » : six activités, aperçu de la boutique dans un cadre de téléphone, puis « Ouvrir en grand ».

## Inscription
- Lien « Voir une boutique d'exemple » qui suit l'activité choisie.

## Serveur
- Migration `20261214_corner69_v190_boutiques_exemple.sql` (additive, rejouable) : testée en transaction annulée (6 boutiques, 48 produits avec visuels, commande/réservation/avis refusés, gazier non touchée).
- `boutique-resolve` renvoie `exemple: true` pour ces boutiques (bandeau et blocage côté vitrine).

## Tests
- `tests/e2e/e2e-boutiques-exemple-v190.js` (13 contrôles).

## NON VÉRIFIÉ
- Installation de la migration en ligne et déploiement de `boutique-resolve` : en attente de l'autorisation dans la base (voir la PR).
