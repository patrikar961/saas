# CORNER69 — V32

Base : V31.

## Résolution multiboutique
- Ajout de l'Edge Function publique `boutique-resolve`, qui résout une boutique active par slug dans le registre central.
- Réponse limitée aux informations publiques indispensables : identité, secteur, modèle, URL Supabase client et clé publishable.
- Aucun token Telegram, note interne ou secret serveur exposé.
- Ajout du bootstrap `tenant-loader.js` : il résout la boutique AVANT de charger les scripts applicatifs, puis charge la suite dans l'ordre attendu.
- Ajout de `tenant-config.example.js` pour configurer le projet central.
- Les pages boutique, gestion, livreur et réglages acceptent `?boutique=<slug>`.
- Le mode démo sans paramètre reste disponible.
- Le secteur et le modèle attribués par l'administration deviennent les valeurs initiales de la configuration partagée.

## Limites
- Le routage Telegram par boutique reste à développer.
- L'isolation des données dépend encore des RPC et politiques RLS du schéma de chaque projet client. Le résolveur ne remplace pas un audit de sécurité du schéma métier.
- Domaine personnalisé, attribution automatique de domaine et recette navigateur multi-boutiques non inclus.
