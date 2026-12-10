# NOTE DE PASSATION V120 (remplace V119)
État production `wsvhjliujvgsarjcnuzt` : migrations jusqu'à V120 appliquées ; Edge Functions : tenant-business-api v16, tenant-media-api, tenant-courier-api, tenant-storefront-api v2. Boutique `gazier` toujours en brouillon, sans produit ni commande.

Fait en V120 : voir CHANGELOG-V120.md.

Reste à faire, du plus gros au plus petit :
1. Notifications centrales : déployer `notify` et `telegram-router` après saisie de TELEGRAM_TOKEN et TELEGRAM_CHAT (secrets des fonctions).
2. Parrainage et avis en central ; livreur central.
3. Studio de modèles dans le tableau de bord central.
4. Suivi d'une commande depuis un autre appareil (seul le jeton local fonctionne).

Actions côté utilisateur : vérifier ADMIN_ORIGIN et COURIER_SECRET_PEPPER ; activer `gazier`, ajouter produits, frais de livraison, et pour l'envoi : cocher « Envoi de colis » et saisir adresse crypto / IBAN ; passer une vraie commande ; activer « Leaked password protection ».
