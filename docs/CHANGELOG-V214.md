# V214 — Téléphone de l'accueil plus réaliste

- Téléphone de l'accueil : cadre métal, îlot en haut de l'écran avec caméra, barre d'état (heure, réseau, batterie), bouton latéral et reflet sur la vitre. Le contenu de l'écran n'est plus coupé.
- Sur téléphone, la pastille « Nouvelle commande » flotte de nouveau (léger mouvement de haut en bas, coupé si l'appareil demande moins d'animations). Elle est posée sous l'écran et ne cache plus le téléphone.
- Le logo WhatsApp ne cache plus la batterie, et le logo Snapchat se place à côté du bouton « Commander ».
- Test : `tests/e2e/e2e-accueil-mobile-v212.js` vérifie aussi que la notification ne cache pas l'écran du téléphone (de 320 à 430 px, en thème sombre et clair).
- Version de cache : `?v=210` / `stv-210`.
