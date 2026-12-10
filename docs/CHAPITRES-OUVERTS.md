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
