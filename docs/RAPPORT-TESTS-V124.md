# RAPPORT DE TESTS V124
- Recette SQL en production, annulée par exception volontaire (base revérifiée à 0 commande, 0 produit, 0 réglage, 0 code, 0 usage) : commande sans code OK ; code créé ; mauvais jeton refusé ; propre code refusé (self_referral) ; code inconnu refusé ; filleul OK total 45,00 (50 − 10 % = 5, stock 9→8) ; rejeu sans seconde remise ; second usage refusé (referral_not_first) ; minimum refusé avec stock intact et aucune commande créée ; gain en attente puis acquis à la livraison (2,50) ; vue commerçant 1 ligne.
- Statique `test-v124-parrainage-central.py` 14/14. E2E `e2e-central-parrainage-v124.js` 8/8.
- Régression complète : Python 78, Node 11, E2E 12, 0 échec.
- NON VÉRIFIÉ : appels HTTP réels vers les fonctions déployées, envoi Telegram réel, iPhone.
