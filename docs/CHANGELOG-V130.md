# CHANGELOG V130
- Crédit automatique du gain de parrainage (avoir) : table `tenant_referral_credit_ledger` (grand livre : gain / usage / remboursement), migration appliquée en production.
- Livraison de la commande du filleul → le parrain reçoit un avoir. Sa commande suivante (même téléphone) le déduit seul, dans la même transaction, plafonné au sous-total après remise (jamais sur les frais). Annulation de cette commande → avoir restitué. Verrou par client contre la double dépense.
- Sans code ni avoir, la création de commande suit exactement le chemin V118 d'avant. V118 n'est pas modifiée.
- `tenant-storefront-api` (v14) : renvoie `remise_avoir` et le solde `avoir` dans « mon code ». Front : ligne « Avoir parrainage » dans le message de commande, « Avoir disponible » dans l'écran Parrainage. Cache `?v=130`.
