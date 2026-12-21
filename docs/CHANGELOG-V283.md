# V283 — Correctifs signalés sur une vraie boutique (vitrine Streetwear)

- « Confirmer la commande » ne répondait pas : le panier gardé sur le téléphone contenait un article (ou une taille)
  qui n'existe plus dans le catalogue ; le clic s'arrêtait sans rien dire. Le panier est maintenant nettoyé à
  l'ouverture de la boutique et juste avant l'envoi (message « … a été retiré de votre panier »), et toute erreur
  imprévue affiche « La commande n'a pas pu partir… » avec le bouton de nouveau utilisable.
- Menu du haut (Accueil, Catalogue, Suivi, Compte, sections) : fonctionne depuis toutes les pages, y compris les
  mentions légales ouvertes directement ; un lien vers une section absente ramène à la boutique.
- Démarrage : plus de « ShopTavitrine » dans l'en-tête ni l'onglet d'une boutique ; le nom de la boutique est
  retenu pour s'afficher immédiatement aux visites suivantes (nouveau `amorce-marque.js`).
- Catégories (gestion) : bloc « Icône » refait — aperçu en grand, « 📷 Déposer mon image » mis en avant, emojis en
  second choix, emoji choisi entouré.
- Formulaire de commande : plus de « € » isolé sous le code parrainage (la remise réelle est annoncée, ex.
  « 10,00 € de remise dès 100,00 € d'achat ») ; le créneau propose « Dès que possible » quand la boutique n'en a
  défini aucun (le menu était vide) ; exemples de code postal et ville neutres.

Aucun changement de base de données ni de fonction serveur.
Tests : `tests/e2e/e2e-correctifs-vitrine-v283.js` (10, sur le catalogue réel anonymisé de la boutique),
`tests/e2e/e2e-icone-categorie-v283.js` (4).
Non vérifié : sur le téléphone du commerçant (Safari iPhone) après mise en ligne.
