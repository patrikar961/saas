# V202 — 4 nouveaux styles Signature et bouton « Ajouter à l'écran d'accueil »

## Styles Signature (une place par activité, désormais complète : c69-51 à c69-60)
- **Atelier** (c69-55, artisan) : lin naturel et terre cuite, titres à empattements, photos encadrées comme des tirages, prix en italique.
- **Labo** (c69-58, high-tech) : graphite et bleu électrique, quadrillage discret, produits en liste (photo à gauche), étiquettes en chasse fixe.
- **Nordique** (c69-59, maison) : blanc cassé et olive, serif élégant, grandes photos arrondies, un produit sur trois en pleine largeur.
- **Arène** (c69-60, sport) : bleu nuit et orange, titres condensés en italique, bande diagonale, prix sur étiquette inclinée.
- 16 visuels d'illustration dans `docs/exemples/{artisan,tech,maison,sport}/` (pictogrammes Lucide, licence ISC).
- Aucune migration : les numéros 51 à 60 étaient déjà acceptés et un modèle sans réglage admin est proposé par défaut.

## Installer l'application (page d'accueil)
- Le bouton devient « Ajouter à l'écran d'accueil » et mène directement à l'ajout :
  - Android / Chrome / Edge : la fenêtre d'installation du navigateur s'ouvre ;
  - iPhone : ouverture de l'espace commerçant (c'est lui que l'icône ouvrira) avec un guide en 3 gestes adapté au navigateur (Safari, Chrome, Firefox) et une flèche animée vers le bouton Partager ;
  - dans Snapchat / Instagram / TikTok : guide « ouvrir d'abord dans Safari ».
- iOS ne permet à aucun site d'ouvrir « Sur l'écran d'accueil » à la place de l'utilisateur : le guide est le plus court chemin possible.
- Bandeau compact sur téléphone (icône et titre sur une ligne, un seul grand bouton). Nom de l'icône sur iPhone : « ShopTavitrine ».
- Nouveau fichier `docs/installer-guide.js` (aucune donnée envoyée).
- Cache : v=199, stv-199.
