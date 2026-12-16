# V220 — Icône de chaque boutique, fenêtre d'installation repensée, notifications client en un appui

## Icône de l'application = logo de la boutique
- La boutique installée sur l'écran d'accueil (vitrine et espace de gestion) prend le **logo de la boutique**, c'est-à-dire l'image du préchargeur réglée par le commerçant, et non plus le logo ShopTavitrine.
- Sur iPhone, c'est l'icône `apple-touch-icon`. Elle est gardée en mémoire et se met en place dès le chargement suivant, avant même la réponse du serveur. Sur Android, elle passe par le manifeste de l'application.
- Une boutique sans logo garde l'icône ShopTavitrine.
- Une icône déjà installée ne change pas : il faut la supprimer, puis l'ajouter de nouveau.

## Fenêtre d'installation de la boutique (première visite)
- En haut : logo et nom de la boutique, avec « Gratuit · rien à télécharger ».
- Les avantages concrets : « Le suivi de vos commandes en notification » (si les notifications sont actives), « La boutique en un geste », puis le texte et les canaux réglés par le commerçant.
- Sur iPhone, 2 étapes illustrées avec les vrais pictogrammes de Safari (Partager, puis Sur l'écran d'accueil).
- Sur Android, si le navigateur le permet, un bouton « Installer maintenant » installe directement l'application.
- Sur téléphone, la fenêtre s'ouvre par le bas et le bouton reste toujours visible.
- Les réglages du commerçant (titre, texte, couleurs, style, fréquence) sont conservés.

## « Dernière étape » après la commande
- Si le téléphone peut recevoir des notifications (Android, ou boutique installée sur iPhone), le bouton « 🔔 Activer les notifications » relie **cette commande** au téléphone en un appui. Telegram reste proposé en second choix au client qui l'a choisi.
- Si le téléphone a déjà été autorisé lors d'une commande précédente, la nouvelle commande est suivie toute seule, sans fenêtre.
- Sur iPhone, dans Safari, si la boutique n'est pas installée, c'est Telegram qui est proposé (comme en V219).

Tests : `tests/e2e/e2e-installation-v220.js` (9 contrôles). Version de cache : `?v=216` / `stv-216`.
