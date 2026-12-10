# CORNER69 V74 — contrat des médias produits et catalogue

## Gestion locale (démo)
- Fiche produit : jusqu'à 4 photos optimisées, plus une vidéo (lien ou fichier local court).
- Catalogue : jusqu'à 4 photos de bandeau, un visuel principal, des visuels complémentaires et une vidéo (lien ou fichier local de 1,5 Mo maximum).
- Les médias de démo sont stockés dans le navigateur. Ils ne sont pas synchronisés entre appareils et peuvent être perdus si les données du navigateur sont effacées.

## Gestion centrale (connectée)
- Photos et vidéos de chaque fiche sont chargées depuis la page de gestion, puis référencées dans `tenant_products.contenu.media_gallery`.
- Les visuels du catalogue sont référencés dans `tenant_settings.donnees.catalogue_medias`.
- Les objets sont rangés sous `<boutique_uuid>/products/<product_id>/...` ou `<boutique_uuid>/catalog/...` dans le bucket `corner69-tenant-media`.
- Le navigateur ne reçoit jamais la clé `service_role` et ne dispose d'aucune permission directe d'écriture/suppression dans Storage. L'Edge Function `tenant-media-api` vérifie la session Auth, le membership owner actif, le runtime de la boutique et le préfixe de stockage.
- Formats : JPEG, PNG, WebP, GIF, AVIF ; MP4, WebM, MOV. Limite de cette première version : 4 Mo par fichier pour rester sous la limite de transfert Edge Function retenue. Préférer un lien YouTube/Vimeo pour les vidéos plus lourdes.
- Galerie par fiche : 30 médias maximum. Galerie catalogue : 20 médias maximum.
- Les URL publiques sont reconstruites côté serveur à partir des chemins du bucket ; les chemins d'une autre boutique ou d'un autre produit sont refusés.

## Mise en service manuelle requise
1. Examiner puis appliquer `supabase/migrations/20261209_corner69_v74_tenant_media_storage.sql` sur un projet de test.
2. Déployer `supabase/functions/tenant-media-api` avec les mêmes secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` et `ADMIN_ORIGIN` que les fonctions centrales.
3. Vérifier upload, lecture publique, suppression, refus d'un utilisateur non propriétaire et refus d'un chemin appartenant à une autre boutique.
4. Ne pas ouvrir le storefront central : le garde-fou V58 reste nécessaire tant que le checkout tenant-aware n'est pas terminé.

## Limites non masquées
- Cette archive prépare le stockage et la gestion centrale des fichiers, mais la migration et l'Edge Function ne sont pas déployées.
- Le storefront central est encore volontairement fermé. Le rendu des médias centraux dans la vitrine devra être validé lors du raccordement du catalogue client et du checkout.
- Les fichiers du mode démo local restent du localStorage, et ne deviennent pas des médias centralisés automatiquement.
