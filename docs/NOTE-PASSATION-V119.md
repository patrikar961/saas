# NOTE DE PASSATION V119 (remplace V118)
État : production Supabase `wsvhjliujvgsarjcnuzt` comme décrit dans NOTE-PASSATION-V118.md (migrations appliquées, 4 Edge Functions déployées : business, media, courier, storefront). Boutique `gazier` toujours en brouillon, sans produit.

V119 ne change que le front (`store-config.js`, `styles.css`, `reglages.js`, cache ?v=119) : voir CHANGELOG-V119.md.

Reste à faire, du plus gros au plus petit :
1. Mode « envoi de colis » et paiements déclaratifs en central (endpoint `declarerPaiement` + SQL).
2. Notifications centrales : déployer `notify` et `telegram-router` après saisie de TELEGRAM_TOKEN et TELEGRAM_CHAT.
3. Thème, modèle et design publiés vers la boutique publique centrale (étendre `publicSettings`).
4. Parrainage et avis en central ; livreur central.
5. Suivi depuis un autre appareil (seul le jeton local fonctionne).

Actions côté utilisateur : vérifier ADMIN_ORIGIN et COURIER_SECRET_PEPPER, activer `gazier` et ajouter des produits, passer une vraie commande, activer « Leaked password protection ».
