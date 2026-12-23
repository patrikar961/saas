# V304 — Pastilles de l'accueil : lisibles et réglables

- Streetwear et Néon : les petits textes sous les valeurs (« Moins de 24h », « 48/72h »…) passent de 10 px gris à
  12,5 px semi-gras, bien plus contrastés.
- Gestion → Réglages → Pastilles de la page d'accueil → « Style des pastilles » :
  - Taille : Petite, Normale, Grande, Très grande (les pastilles passent à la ligne au lieu de déborder) ;
  - Police des valeurs : celle du modèle, Moderne, Ronde, Impact, Épaisse, Élégante, Classique ;
  - Effet : Aucun, Compteur (les chiffres défilent jusqu'à leur valeur), Apparition, Brillance, Lueur.
- Effets coupés pour les clients qui ont demandé moins d'animations sur leur téléphone.
- Stocké dans `infos.pastilles_style`. Test : `tests/e2e/e2e-pastilles-style-v304.js`.
