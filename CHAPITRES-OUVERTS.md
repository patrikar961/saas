# CORNER69 — registre des trois chapitres ouverts

Ce document suit les trois chantiers structurants. Une fondation ou un écran de démonstration ne vaut pas clôture. Les chapitres restent **OUVERTS** tant que tous les critères de sortie ne sont pas démontrés.

## 1. Vérification d'identité — OUVERT

**Déjà présent dans la base**
- Fondation SQL préparatoire pour les dossiers et le journal de vérification.
- Réglage de préparation côté interface, désactivé par défaut.
- Documentation du parcours et des limites.

**Reste à construire et valider**
- Création d'une demande liée à un client et à une boutique, côté serveur.
- Dépôt privé et sécurisé des justificatifs via un lien temporaire ; aucun document transmis ou conservé dans Telegram.
- Vérification des types, tailles, accès, durée de conservation et suppression effective.
- Console agent avec rôles, accès limité, décision et journal d'audit.
- Alternative humaine si l'automatisation est indisponible.
- Blocage serveur atomique de la commande tant que la vérification exigée n'est pas validée.
- Tests d'accès inter-boutiques, refus, nouvelle soumission, expiration et incident.
- Textes d'information et règles RGPD validés avant activation.

**Clôture uniquement lorsque** les tests de sécurité et le parcours complet client → agent → décision → commande passent sur un environnement de recette. Ne pas activer en démo.

## 2. Moteur de templates — OUVERT (progression V29)

**Déjà présent dans la base**
- Registre de templates et architectures sectorielles.
- V26 : aperçu enrichi avec options produit, merchandising, modes de service et contenus indicatifs propres au métier.
- V27 : historique local des 20 derniers changements de modèle et commande de retour au précédent dans la démo ; choix à enregistrer explicitement.
- V28 : prévisualisation locale distincte des cinq vues Accueil, Catalogue, Fiche produit, Panier et Commande ; les vues panier/commande sont fictives et non soumissibles.
- V29 : studio visuel local par template ; couleurs, typographies, boutons, blocs, colonnes, visibilité/position du parcours métier et formats ordinateur/tablette/mobile ; sauvegarde séparée des données commerciales avec vérification après écriture.
- Galerie, filtres et aperçu.
- Gestion locale de modèles personnalisés : création, édition, duplication, publication et archivage.
- Application visuelle sans remplacement volontaire du catalogue métier.

**Reste à construire et valider**
- Différences de parcours et de rubriques réellement propres à chaque métier, pas seulement des variantes de couleurs.
- Galerie administrateur avec droits, publication, archivage et association aux secteurs.
- Attribution des modèles autorisés par boutique.
- Validation visuelle réelle et fidélité complète des cinq pages sur mobile et ordinateur (V28 fournit une première simulation multi-pages, pas encore une prévisualisation finale de production).
- Attribution persistante par boutique, application en environnement de test, confirmation avant publication et retour arrière vérifié sur l’ensemble des pages.
- Versionnage et compatibilité des versions.
- Bibliothèque d'icônes, illustrations et médias avec remplacement individuel.
- Tests prouvant que produits, variantes, prix, stocks, photos, vidéos et commandes restent inchangés après changement de template.

**Clôture uniquement lorsque** un administrateur peut gérer et attribuer les modèles, un commerçant peut prévisualiser/appliquer/revenir en arrière, et les tests de non-régression des données passent.

## 3. Multiboutique — OUVERT

**Déjà présent dans la base**
- Profils sectoriels et paramètres visuels locaux.
- Préparation documentaire du serveur et schéma initial mono-boutique.
- Configuration distante laissée vide en mode démo.

**Reste à construire et valider**
- Migration compatible vers un vrai identifiant de boutique sur toutes les données concernées.
- Clés étrangères et contraintes empêchant les références croisées.
- RLS pour commerçants, clients, agents et livreurs.
- Isolation des commandes, clients, produits, paramètres, médias et historiques.
- Stockage privé et liens temporaires scellés par boutique.
- Tests négatifs systématiques : une boutique ne doit jamais lire ou modifier les données d'une autre.
- Gestion des rôles, invitations, révocation d'accès, journaux et rotation des secrets.
- Tests de migration depuis les données actuelles et stratégie de retour arrière.

**Clôture uniquement lorsque** les tests automatisés d'isolation et les tests de rôles passent sur une base de recette représentative, sans clé privilégiée dans le navigateur.

## Règle de statut

- **OUVERT** : au moins un critère de sortie manque.
- **EN RECETTE** : toutes les fonctions sont développées, mais la matrice de tests n'est pas entièrement validée.
- **FERMÉ** : tous les critères de sortie sont démontrés et documentés.

**Statut à la V29 : les trois chapitres restent OUVERTS.** Le moteur de templates progresse : V28 apporte une simulation multi-pages et V29 un studio de personnalisation visuelle local. La recette interactive, la validation visuelle réelle sur appareils, l'attribution par boutique, la publication contrôlée et la validation complète de la préservation des données restent à réaliser. Le serveur reste déconnecté ; ce registre ne prétend pas rendre les fonctions opérationnelles.


## Complément V33 — routage Telegram

**Développé localement :** Edge Function centrale `telegram-router`, secret webhook distinct par boutique (hashé dans le registre), token bot déchiffré côté serveur, destination commerçant configurable depuis l'admin et notifications de changement d'étape vers `telegram_id`.

**Reste ouvert :** migration centrale, redéploiement, configuration du Database Webhook dans chaque projet client, recette réelle sur deux boutiques et validation du schéma de données client. Le routage Telegram est donc développé mais pas encore activé ni certifié en production.


## Complément V34 — audit de continuité et durcissement

- Corrigé localement : le secret webhook n'est plus tourné à chaque édition ; rotation explicite seulement.
- Corrigé localement : le ciphertext Telegram existant est relu et préservé si aucun nouveau token n'est fourni.
- Ajouté : activation/désactivation du bot depuis l'admin.
- Ajouté : validation du schéma/table et traitement strict INSERT/UPDATE.
- Ajouté : idempotence par boutique pour réduire les notifications répétées lors des retries.
- Reste ouvert : compilation Deno, migration centrale, déploiement, recette réelle sur deux boutiques, validation des retries concurrents, politiques RLS métier et isolation complète.

Les trois chapitres (vérification, templates, multiboutique) restent **OUVERTS**. Voir `AUDIT-PLAN-SUITE-V34.md` pour les priorités, les consignes de continuité et la checklist de recette.


## Complément V35 — préflight Supabase à l'activation

- Ajouté : action admin authentifiée qui teste en lecture seule les tables `produits`, `categories`, `reglages` et `avis` du projet client avec sa clé publique.
- Ajouté : le bouton de test de la console utilise le contrôle serveur et indique les tables manquantes/inaccessibles.
- Ajouté : l'activation est refusée si le préflight échoue, et le contrôle est rejoué au moment de l'activation.
- Limite : ce contrôle ne valide pas les RPC, les colonnes complètes, les policies RLS, les triggers ni les parcours métier. Il n'est pas une certification de production.
- Décision d'architecture à respecter : V35 conserve un projet Supabase distinct par boutique, conformément au branchement des identifiants de chaque client. Le partage d'un même projet entre plusieurs boutiques n'est pas supporté ni certifié ; ne pas le présenter comme isolé tant qu'une vraie RLS tenant-aware n'est pas implémentée et testée.

Les trois chapitres structurants restent **OUVERTS**.


## Décision V36 — architecture centrale multi-tenant

Décision validée : un seul projet Supabase central pour toutes les boutiques ; un compte propriétaire par boutique ; sous-domaine CORNER69 automatique et domaine personnalisé en option.

- V36 ajoute le registre des propriétaires, les domaines, le catalogue de templates versionnés et l'affectation de template.
- La console ne demande plus de projet Supabase client.
- Les identifiants Supabase client historiques sont dépréciés ; le résolveur ne les renvoie plus.
- L'activation et le runtime restent bloqués tant que les tables/RPC métier ne sont pas tenant-aware et que la RLS n'a pas été testée.
- La vérification DNS des domaines personnalisés reste à développer.

**V37 prioritaire :** migrer toutes les tables et RPC métier vers `boutique_id`, contraintes composites, RLS par rôle et tests négatifs sur deux boutiques. Ne jamais simplement pointer les anciennes RPC mono-boutique vers le projet central.
