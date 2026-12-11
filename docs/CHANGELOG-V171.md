# V171 — Rendez-vous (métiers de service), partie 1 : base, serveur et gestion

Choix validés : confirmation automatique **ou** manuelle (au choix du commerçant), capacité réglable (1 par défaut),
prestations et produits dans la même vitrine, délais réglables (30 jours à l'avance, annulation client jusqu'à 24 h avant par défaut).

## Base de données (migration additive `20261211_corner69_v171_rendez_vous.sql`)
- Table `tenant_bookings` séparée des commandes : RLS activée sans politique, aucun droit pour anon/authenticated.
- `tenant_booking_slots_v171` : créneaux libres d'une prestation pour un jour (heure de Paris, horaires par jour avec pause,
  pas des créneaux, délai minimum/maximum, capacité). Calcul en minutes : aucune plage ne « repasse » minuit.
- `tenant_booking_create_v171` : verrou par boutique, idempotence, le créneau doit être à la fois proposé et libre.
- `tenant_booking_cancel_v171` (client, référence + jeton, dans le délai) et `tenant_booking_set_status_v171`
  (commerçant : demande → confirmé/annulé ; confirmé → terminé/absent/annulé).
- Testée **avant application** dans une transaction annulée : 17 scénarios (créneaux, chevauchement, capacité 2, hors grille,
  rejeu, délai maximal, mauvais jeton, annulation, trop tard, transitions, confirmation manuelle, produit non réservable, rendez-vous fermés).

## Serveur
- `tenant-business-api` **v35** (en ligne) : ressource `bookings` (liste sur 60 jours, changement d'état, message Telegram au client).
- `tenant-storefront-api` : actions `booking-slots`, `create-booking`, `track-booking`, `cancel-booking` et réglages publics `rendez_vous`
  (sous-ensemble borné, sans la capacité). **Écrites et testées, pas encore déployées** : elles le seront avec la partie vitrine (PR suivante).

## Gestion
- Fiche produit : « Prestation sur rendez-vous » + durée (15 min à 4 h) ; badge « 📅 45 min » dans le catalogue.
- Réglages → **Rendez-vous** : activation, confirmation, capacité, intervalle des créneaux, horaires par jour (deux plages, pause),
  délais, annulation en ligne. Plage incohérente refusée avec le jour concerné.
- Onglet **Rendez-vous** (visible dès qu'une prestation existe ou que les rendez-vous sont activés) : demandes à valider,
  vue par jour, actions Confirmer / Refuser / Terminé / Absent / Annuler, message WhatsApp ou SMS prêt à envoyer.
- Démo : mêmes réglages, même agenda, mêmes transitions (serveur simulé).

## Tests
`tests/test-rendez-vous-v171.mjs` (17, vrai code serveur), `tests/e2e/e2e-rendez-vous-gestion-v171.js` (14).

# Partie 2 : vitrine

- Catalogue mixte : une prestation affiche « 📅 » (réserver), un produit garde « + » (panier).
- Vue « Prendre rendez-vous » : prestation (durée, prix, règlement sur place) → jour (jours fermés grisés) → créneaux libres
  → coordonnées et canal de contact → confirmation (« Rendez-vous confirmé » ou « Demande envoyée » selon le réglage)
  + « Ajouter à mon agenda » (fichier .ics).
- « Mes rendez-vous » (référence + jeton gardés sur le téléphone) : état à jour, annulation en ligne dans le délai,
  sinon invitation à contacter la boutique ; lien depuis la page Suivi.
- Serveur : `tenant-storefront-api` **v29** (actions de réservation, réglages publics `rendez_vous`) ;
  `tenant-business-api` **v36** (message Telegram « Rendez-vous <référence> » au lieu de « Commande »).
- Démo : `docs/rendez-vous.js` calcule créneaux, capacité, délais et annulation sur l'appareil avec les mêmes règles que la base.
- Tests : `tests/e2e/e2e-rendez-vous-vitrine-v171.js` (15) ; contrôle du libellé ajouté au harnais serveur.

## Limites connues
- Démo : les heures sont celles du téléphone du visiteur (en ligne : heure de Paris, calculée par le serveur).
- Pas encore de rappel automatique la veille (à étudier avec l'envoi WhatsApp automatique).
- **NON VÉRIFIÉ en ligne** : aucune vraie réservation n'a encore été passée sur une boutique publiée.
