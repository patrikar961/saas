# V289 — Son de la boutique, réglable depuis la gestion

- Gestion → Réglages → Ma boutique → **Son de la boutique** : déposer un son (MP3, M4A, AAC, OGG, WAV, 10 Mo max),
  l'écouter avec les réglages, le remplacer ou le retirer. Réglages :
  - **Quand jouer le son** : à l'arrivée sur la boutique, à l'ajout d'un article au panier, à l'ouverture d'une
    fiche produit, à la validation d'une commande (au moins un) ;
  - **Volume** (5 à 100 %), **durée de lecture** (son entier ou 3 s à 2 min) ;
  - **Musique d'ambiance** en boucle (son d'arrivée), **une seule fois par visite**, **fondu** à la fin.
- Vitrine (`son-boutique.js`) : le son d'arrivée démarre au premier toucher du client (les téléphones bloquent le son
  avant). Un bouton 🔊 permet toujours au client de couper le son ; son choix est retenu sur l'appareil. Le son
  s'arrête quand le client quitte l'onglet et l'ambiance reprend à son retour. Un son ponctuel ne coupe pas l'ambiance.
- Serveur : le dossier des médias accepte les fichiers audio (migration `20261222_corner69_v289_son_boutique.sql`,
  appliquée ; testée d'abord dans une transaction annulée). `tenant-media-api` v24 : dossier « sons », 10 Mo,
  un son ne va que dans le dossier des sons ; images et vidéos inchangées. Réglage stocké dans `infos.son`.

Tests : `tests/test-media-son-v289.mjs` (10, fonction réelle), `tests/e2e/e2e-son-boutique-v289.js` (22).
Non vérifié : sur un vrai iPhone (premier toucher, bouton couper, verrouillage de l'écran) et l'envoi réel d'un son
depuis la gestion en ligne.
