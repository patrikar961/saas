# CORNER69 — première brique du moteur de templates

## Ce qui est ajouté dans cette étape

- Un registre central `storefront-templates.js`, indépendant des produits et des commandes.
- 50 entrées de templates (10 architectures commerciales × 5 directions visuelles).
- 10 architectures de boutique : mode/streetwear, café, fleuriste, restaurant, artisanat, services/coiffure, épicerie, high-tech, maison/décoration et sport.
- Association des 20 profils sectoriels aux architectures correspondantes.
- Deux nouveaux profils sectoriels explicites : restaurant et fleuriste.
- Rendu de cartes adapté à la logique métier : liste de menu, carte de prestation, mosaïque florale, catalogue technique, mode éditorial, épicerie dense, artisanat et décoration.
- Les identifiants, médias, variantes, prix et actions panier continuent d'utiliser les mêmes données produits.

## Limite de cette première brique

Les 50 entrées sont le catalogue de départ du moteur et ses directions visuelles. Elles ne représentent pas encore 50 pages entièrement dessinées et sélectionnables dans une galerie administrateur. Cette galerie, les aperçus réels, la sélection client/administrateur et les sections métier configurables sont les prochaines étapes.

Les architectures actuelles structurent déjà les cartes de produits par métier, mais les fonctions de réservation, créneaux de restaurant, options de bouquet, devis artisan et disponibilités de prestation nécessitent encore des modèles de données et des parcours métier dédiés. Elles ne sont pas simulées ici.

## Données préservées

Aucune table, commande, fiche produit, variante, photo, vidéo, panier ou action de paiement n'est supprimée ou migrée par cette étape. Le template est un paramètre de présentation (`infos.template_id`) et reste distinct du contenu commercial.
