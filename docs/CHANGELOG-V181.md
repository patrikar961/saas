# V181 — Médias lourds, Vider le catalogue, Espace commerçant

- Lien du site (sans boutique) : ouvre la page de présentation au lieu de « Boutique indisponible ».
- Bouton « Espace commerçant » : nouvelle page de connexion. Après connexion, la boutique du commerçant est retrouvée depuis son compte et sa console s'ouvre directement (plusieurs boutiques : il choisit). Fonction `platform_mes_boutiques_v181` (appliquée, testée en transaction annulée).
- Espace livreur sans lien de boutique : message clair au lieu de « Boutique indisponible ».
- Photos : réduites automatiquement dans le navigateur (2000 px, JPEG) avant l'envoi. Une photo de téléphone de 4, 8 ou 14 Mo passe.
- Vidéos : jusqu'à 50 Mo, envoyées directement au stockage de la boutique avec une autorisation à usage unique (fonction `tenant-media-api` v18, dossier de médias passé à 50 Mo). Envoi réel d'une vidéo : NON VÉRIFIÉ (il faut un compte commerçant connecté).
- Catalogue : « Vider le catalogue » en bas de « Mes produits », avec confirmation écrite (VIDER), option pour supprimer aussi les catégories, et suppression des photos des produits.
- « Prévenir le client » : proposition plus discrète (une ligne, icône, aperçu du message, croix pour fermer).
- Démo : l'ancien nom « CORNER69 » resté sur certains téléphones est remplacé par « ShopTavitrine » ; un catalogue vidé reste vide.
- Cache des fichiers : `?v=181`.
