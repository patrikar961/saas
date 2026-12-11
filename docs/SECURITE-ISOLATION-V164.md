# Sécurité entre boutiques — audit V164 (11/12/2026)

Objectif : prouver qu'une boutique ne peut jamais lire ni modifier les données d'une autre.

## 1. Base de données
- **23 tables sur 23** protégées (RLS activée, aucune règle d'ouverture) : ni visiteur anonyme ni compte connecté n'y accède directement. Les remarques « RLS sans politique » du conseiller Supabase sont donc voulues.
- **Aucune fonction** de la base n'est appelable par un navigateur (droits réservés au serveur).
- Espace médias : lecture publique des photos uniquement, aucune écriture possible depuis le navigateur.

## 2. Fonctions serveur
- Analyse du code : chaque lecture/écriture des tables de boutique est filtrée par l'identifiant de boutique **résolu côté serveur** ; aucun identifiant de boutique n'est accepté du navigateur.
- Gestion, médias, livreurs (accès commerçant) : jeton de connexion vérifié + appartenance « propriétaire » à la boutique demandée.
- Suppression de médias limitée au dossier de la boutique.

## 3. Test réel d'accès croisé (transaction annulée, aucune trace)
Boutique B temporaire + livreur B + session B contre la boutique A (`gazier`) : **22 tentatives, 22 refus**, état de A inchangé
(statut et paiement de commande, coupons PCS, livreurs, tournée, GPS, notes, géolocalisation, suivi client, avis, parrainage, déclaration de paiement).
Ouverture de session du livreur B sur la boutique A : refusée (témoin : acceptée sur sa propre boutique).
Script rejouable : `tests/sql/isolation-boutiques-v164.sql`.

## 4. Faiblesse trouvée et corrigée
- **Connexion livreur sans limite d'essais** (code à 6 chiffres) : un attaquant pouvait tester les codes en rafale et accéder aux noms, adresses et téléphones des clients d'une boutique.
  Corrigé (`tenant-courier-api` v16) : 8 essais / 10 min par appareil et 40 / 10 min par boutique, message « Trop de tentatives ». Test : `tests/test-livreur-limite-v164.mjs` (vrai code de la fonction).

## Reste à faire
- Activer la protection contre les mots de passe divulgués (Supabase → Authentication) — action du propriétaire.
- Rejouer `tests/sql/isolation-boutiques-v164.sql` après chaque migration touchant les fonctions de boutique.
