# V208 — Correctif : la carte d’accueil débordait sur iPhone

- Sur iPhone (Safari), forcer Snapchat / WhatsApp / Telegram sur une ligne élargissait toute la carte d’accueil : titre, texte et boutons sortaient de l’écran à droite.
- La colonne de la carte ne peut plus s’élargir (`minmax(0,1fr)`), et les pastilles, un peu plus compactes, tiennent sur une ligne à partir de 360 px et reviennent à la ligne en dessous au lieu de déborder.
- Nouveau test `e2e-accueil-debord-v208.js` (320 à 430 px) : il échoue sur la version précédente et passe avec le correctif.
- Cache v=205 / stv-205.
