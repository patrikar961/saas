# V287 — « Exemples » : un sélecteur avec tous les modèles

- Page d'accueil → « Exemples » : la grille de 11 boutons est remplacée par un sélecteur (avec flèches ‹ › pour faire
  défiler). Il propose, par activité (10 groupes) : la boutique d'exemple avec son modèle Signature, puis les modèles
  jusqu'ici non montrés — Éditorial, Minimal, Immersif, Mosaïque, Premium et Néon — affichés sur cette même boutique.
  70 choix au total (c69-01 à c69-70). Le dernier choix est retenu le temps de la visite.
- Vitrine : `index.html?boutique=exemple-…&modele=c69-NN` affiche une boutique d'exemple avec un autre modèle.
  Réservé aux boutiques d'exemple : sur une vraie boutique le paramètre est ignoré (le choix du commerçant fait foi).
  Rien n'est enregistré, et l'aperçu n'est pas retenu pour la visite suivante.

Aucun changement de base ni de fonction serveur.
Test mis à jour : `tests/e2e/e2e-boutiques-exemple-v190.js` (19 contrôles).
Non vérifié : le rendu de chaque modèle avec les vraies données des boutiques d'exemple, en ligne.
