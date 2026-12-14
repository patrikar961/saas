# ShopTavitrine V191 — finitions des boutiques d'exemple

- Bandeau des boutiques d'exemple réduit à une seule ligne fine : icône œil dessinée (plus d'emoji), « Boutique d'exemple » et bouton « Créer la mienne → ».
- Mode « Éditorial » des boutiques de mode : sur la carte mise en avant (image à gauche, texte à droite), le texte ne colle plus à l'image. Cette correction profite aussi aux vraies boutiques de mode.
- Vérifié sur un écran de téléphone (390 px) avec les données réelles des boutiques café, restaurant, mode, fleuriste, beauté et épicerie.
- Alerte de sécurité « platform_mes_boutiques_v181 exécutable par un compte connecté » : vérifiée, sans risque. La fonction ne renvoie que les boutiques du commerçant connecté, et la page de connexion en a besoin. Aucun changement.
- Tests : suite complète `PY_FAIL=0 NODE_FAIL=0 E2E=34/34`.
