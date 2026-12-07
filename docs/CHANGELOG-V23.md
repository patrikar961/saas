# CORNER69 V23 — éditeur catalogue renforcé

## Améliorations
- Vérification de l'écriture locale du catalogue avant d'afficher une réussite.
- Les variantes/formats et leurs prix sont visibles et modifiables, une ligne par variante (`nom | prix`).
- Les variantes existantes sont conservées lors de l'ouverture et de l'édition d'un produit.
- Les photos existantes sont préchargées dans l'aperçu ; la vidéo existante est préremplie.
- Les fichiers vidéo choisis sont enregistrés dans le champ vidéo utilisé par la vitrine, et non dans la liste des photos.
- Suppression du double traitement des changements de photo/vidéo, qui pouvait créer des doublons ou un média mal typé.
- Le stock et la suppression ne sont confirmés qu'après écriture locale vérifiée.
- Une confirmation est demandée avant de retirer un produit.
- Un catalogue local vide reste vide au lieu de réafficher automatiquement le catalogue initial.
- Les anciens médias vidéo enregistrés sous forme d'objet sont récupérés lors de la lecture du produit.

## Limites
- Les modifications restent locales à cet appareil et à ce navigateur.
- Le serveur et la synchronisation multi-appareils restent désactivés.
- Les tests visuels Safari iPhone et les tests manuels complets restent à effectuer.
