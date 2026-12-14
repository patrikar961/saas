# V187 — Nouvelle offre : Essentielle et Complète

## L'offre
- **Essentielle — 350 € payés une seule fois.** La mini-application livrée (vitrine, commandes, livraisons, retrait, rendez-vous, pages légales), à vous pour toujours. Sans bot Telegram, sans notifications de suivi, sans maintenance. Maintenance à la demande : **50 € l'intervention**, payée en ligne avec la demande.
- **Complète — 450 € d'installation + 50 €/mois.** Tout compris : bot Telegram de suivi, clients prévenus à chaque étape, notifications sur téléphone, maintenance incluse sans limite de demandes, mises à jour.
- **Passage Essentielle → Complète : 100 €** (la différence) puis 50 €/mois.
- **Arrêt de la mensualité** : la boutique reste ouverte et repasse en Essentielle. Reprise ensuite : 50 €/mois seulement.
- Plus d'essai gratuit : la boutique ouvre dès le paiement. La démonstration reste gratuite et sans inscription.

## Où ça se voit
- Page de présentation : écran des offres refait (liste de ce qui est inclus ou non), FAQ mise à jour, liens « Choisir l'Essentielle / la Complète » qui préchoisissent l'offre à l'inscription.
- Inscription : choix de l'offre, conditions d'utilisation à jour, paiement sécurisé juste après la création de la boutique.
- Espace commerçant, carte « Mon offre ShopTavitrine » : régler l'offre, passer à la Complète, demander une intervention (payée ou incluse), suivre ses demandes, ses paiements et ses factures.
- Essentielle : les réglages du bot Telegram et des notifications affichent « inclus dans la formule Complète » avec le bouton pour passer à la Complète ; Telegram n'est plus proposé au client pour être prévenu ; le bouton « Me prévenir sur ce téléphone » n'apparaît pas.
- Administration : offre de chaque boutique, demandes de maintenance à traiter (« Marquer traitée »), « Offrir la Complète » pendant 7 à 90 jours.

## Serveur
- Migration `20261214_corner69_v187_offres.sql` (appliquée) : offre et date de paiement de l'installation, historique des paiements uniques (`platform_paiements`, une ligne par paiement Stripe, sans doublon), offre effective calculée en base, ouverture de la vitrine selon l'offre payée.
- Testée en transaction annulée (11 scénarios : boutique historique, en attente, Essentielle payée, doublon, Complète, Complète arrêtée, passage, maintenance…).
- Les limites sont appliquées par le serveur (bot, messages Telegram, notifications), pas seulement à l'écran.
- `gazier` et toute boutique créée par l'administrateur : accès libre, formule Complète, rien ne change.

## Non vérifié
- Paiements réels : NON VÉRIFIÉS tant que les clés Stripe ne sont pas saisies (paiement annoncé « bientôt disponible » en attendant).
- Cache des fichiers : `?v=187`.
