# V200 — Espace commerçant plus simple sur téléphone

- Téléphone : 4 onglets fixés en bas (Accueil, Commandes avec le nombre à traiter, Produits, Plus). « Plus » ouvre une feuille : Catégories, Rendez-vous (si activés), Livreurs et tournées, Avis et parrainage, Réglages, Voir ma boutique, Déconnexion.
- Accueil : carte « Premiers pas » (créer la boutique, ajouter un produit, choisir le style, partager le lien) avec barre de progression ; elle disparaît quand tout est fait ou si le commerçant la masque.
- Chiffres du jour en grille 2 × 2 ; l'offre ShopTavitrine passe sous le tableau de bord, sauf si elle demande une action (boutique à payer ou paiement en échec).
- En-tête : lien « Voir ma boutique ↗ » ; liens techniques du bas de page retirés.
- Boutons « Enregistrer » collés juste au-dessus de la barre du bas.
- Ordinateur : navigation inchangée. Aucun changement côté serveur ; l’état des « Premiers pas » (masqué, lien partagé) est enregistré dans les réglages de la boutique (`infos.premiers_pas`), rien n’est stocké durablement dans le navigateur.
- Nouveau test : `tests/e2e/e2e-gestion-mobile-v200.js` (11 contrôles). Cache : v=197, stv-197.
