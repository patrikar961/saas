# V301 — Logo en arrière-plan et couleurs du logo sur tous les modèles

Problème : sur Streetwear (c69-51) — et aussi Néon et Signature — « Mettre mon logo en arrière-plan » et
« Couleurs du site d'après mon logo » ne faisaient rien. Ces modèles imposent leur fond et leurs couleurs avec des règles
plus fortes.

- Le fond opaque du modèle s'efface quand le logo en arrière-plan est demandé (le fond passe sur la page entière) : le logo se voit.
- Les couleurs tirées du logo sont prioritaires, y compris sur les couleurs propres au modèle et sur une palette
  de modèle choisie. Sur Streetwear et Néon, elles restent sombres.
- Sans ces options, rien ne change.
- Test : `tests/e2e/e2e-logo-modeles-v301.js`.
