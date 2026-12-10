# Suivi GPS — V94

Chantier actif : lecture de tournée livreur.

- V94 revalide session, livreur actif et affectations au dernier moment avant émission de la réponse.
- Les commandes qui ne sont plus affectées au livreur sont retirées du résultat ; l'ordre de tournée est rafraîchi.
- Limite : ce n'est pas un snapshot transactionnel SQL complet. Pour une garantie stricte, la prochaine étape technique est de déplacer l'assemblage complet de la tournée dans un RPC de lecture unique, avec verrou et contrôle d'accès atomiques.
- Aucun déploiement Supabase ni test téléphone n'a été effectué.
