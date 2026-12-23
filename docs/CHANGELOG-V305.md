# V305 — Inscription bloquée selon l'adresse du site ; boutique créée par l'admin impossible à activer

Constat (journaux du 23/12, 23 h 20) : un commerçant s'inscrit depuis Safari sur iPhone ; toutes les demandes de sa
page sont refusées par le serveur (« Origine non autorisée »), car la page n'était pas ouverte sur l'adresse
exacte https://shoptavitrine.com (seule adresse acceptée). Le compte est créé et confirmé, mais la boutique ne l'est pas.
La boutique créée ensuite depuis l'administration reste « brouillon » : chaque activation est refusée (422).

- `docs/domaine.js`, chargé en premier par toutes les pages : www.shoptavitrine.com et http:// renvoient aussitôt vers
  https://shoptavitrine.com (page, paramètres et ancre gardés).
- `platform-signup` (v9, déployée) : une adresse refusée est maintenant tracée dans les journaux (diagnostic).
- `admin-boutiques` (v44, déployée) : une boutique NOUVELLE créée depuis l'administration naît « ready » (runtime central),
  comme une inscription autonome. Règle d'activation inchangée pour les boutiques existantes.
- Tests : `tests/e2e/e2e-domaine-unique-v305.js`, `tests/test-v305-boutique-neuve-admin.py`.
- NON VÉRIFIÉ : l'adresse exacte utilisée par Safari (non journalisée avant V305) ; création d'une boutique depuis
  l'administration en direct (réservée au compte administrateur).
