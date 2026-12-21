# V288 — Suivi de commande côté client : adresse complète

- Page de suivi du client : « Adresse : » n'affichait que la rue. Elle affiche maintenant la rue, le code postal et la
  ville (ex. « 12 rue de la Paix, 69001 Lyon »). Les données étaient bien enregistrées avec la commande ; seul
  l'affichage était incomplet.
- Le message récapitulatif prêt à envoyer au vendeur utilise la même mise en forme (« 69001 Lyon » au lieu de « 69001, Lyon »).
- Gestion et page livreur : déjà complètes, inchangées.

Aucun changement de base ni de fonction serveur.
Test : `tests/e2e/e2e-suivi-adresse-v288.js` (3 ; échoue sur l'ancien code).
Non vérifié : sur un vrai téléphone après mise en ligne.
