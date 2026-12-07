# CORNER69 — V16

## Galerie de templates : aperçu avant sélection

- La galerie des 50 modèles conserve ses filtres par architecture métier et famille visuelle.
- Toucher une carte ouvre désormais un aperçu détaillé au lieu d'appliquer immédiatement le modèle.
- L'aperçu montre une composition de boutique avec bandeau, navigation, sections et cartes produits exemples.
- Les familles visuelles (Éditorial, Minimal, Immersif, Mosaïque, Premium) et les dix architectures métier ont des rendus distincts.
- Le commerçant confirme explicitement avec « Choisir ce modèle » ; fermer l'aperçu ne modifie pas le choix actif.
- Le choix reste stocké dans `infos.template_id` et doit être enregistré avec les réglages, sans toucher aux données produit ou commande.
- Interface de prévisualisation responsive, adaptée au mobile.

## Limite à connaître

L'aperçu est une simulation visuelle alimentée par des contenus d'exemple. Ce n'est pas encore une prévisualisation alimentée par le catalogue réel, ni 50 sites complets indépendants. Les fonctions métier spécifiques (réservation, options, devis, créneaux) restent à développer selon les architectures.

## Vérifications

- Syntaxe JavaScript de `reglages.js` contrôlée avec `node --check`.
- Tests statiques locaux étendus pour vérifier l'ouverture de l'aperçu et la séparation entre prévisualisation et application.
- Les tests visuels réels sur Safari iPhone et la persistance Supabase doivent encore être exécutés sur le projet connecté.
