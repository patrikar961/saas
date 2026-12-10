# CORNER69 — reprise du chantier GPS / sessions (V87)

## Correctif V87
Le lien livreur à usage unique était vérifié en JavaScript puis consommé dans une requête distincte avant la création de session. V87 regroupe les contrôles dans le RPC SQL : secret actuel, mode d'accès, compte actif, expiration réelle du lien, consommation et création de session. L'opération est transactionnelle et sérialisée avec désactivation/révocation par le verrou boutique.

## Ordre
Appliquer V87 après V86. Redéployer `tenant-courier-api`.

## Tests à exécuter en préproduction
- Deux tentatives simultanées sur le même lien : une seule doit réussir.
- Lien qui expire pendant l'attente du verrou : aucune session et aucun lien consommé.
- Désactivation pendant le login : aucune session après révocation.
- Rotation du secret ou du mode d'accès pendant le login : ancienne tentative refusée.
- Connexion par code et mot de passe : reste fonctionnelle.

Aucun SQL distant ni déploiement n'a été exécuté.
