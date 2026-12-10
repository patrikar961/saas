# CORNER69 — Audit qualité v4 corrigée

Date de contrôle : 7 décembre 2026  
Source : archive `corner69-v4-corrige.zip` fournie dans cette conversation.

## Corrections appliquées pendant cet audit

- **Images catalogue** : cadres d'image verrouillés en 4:3, débordement masqué, image centrée en `object-fit: contain`, sans déformation ni agrandissement de la carte par les dimensions intrinsèques de la photo. La compression limite désormais le plus grand côté des images, y compris les photos portrait prises au téléphone.
- **Fiche produit** : remplacement des miniatures en double par un carrousel unique avec image entière, navigation précédente/suivante, compteur, miniatures sélectionnables et prise en charge de la vidéo comme média du carrousel.
- **Bandeau** : une seule image indépendante du produit associé ; le bandeau peut s'afficher même sans produit associé. L'image reste entière, l'aperçu est affiché dans la gestion et les erreurs de stockage ne sont plus masquées.
- **Suivi client** : étape 1 « Commande reçue » avec paiement en attente ; étape 2 « Commande en préparation » avec commande validée. Les libellés sont harmonisés côté gestion et suivi.
- **Envoi de colis** : les étapes 3 et 4 deviennent « Colis prêt à expédier » puis « Colis expédié », côté client, gestion et notification Telegram.
- **Protection du départ colis** : envoi bloqué au passage à l'étape 3 tant que le paiement n'est pas confirmé, en mode démo et dans les RPC SQL `gestion_avancer` / `gestion_etape`.
- **Suivi protégé côté Supabase** : `suivre_commande` exige un contact correspondant à la commande. Une référence seule ne suffit plus à obtenir les informations de commande.
- **Transmission du contact** : l'appel client `Corner69API.suivre` transmet le téléphone enregistré dans le profil.
- **Gestion des erreurs de suivi** : une réponse RPC `ok:false` n'est plus traitée comme une commande valide.
- Aucun jeton secret n'est ajouté au JavaScript.

## Contrôles effectués

- Tous les fichiers JavaScript de l'application contrôlés avec `node --check` après modifications : aucune erreur de syntaxe.
- Comptage des accolades CSS : ouvertures et fermetures équilibrées dans `styles.css`, `theme.css` et `gestion.css`.
- Lecture des parcours boutique, gestion, livreur, réglages, paiements, notifications et du schéma SQL.
- Tests logiques Node ciblés : carrousel de deux photos + vidéo, flèches et miniatures ; étapes 1 et 2 du suivi ; bandeau avec image seule sans produit ; garde-fou SQL avant expédition. Tous ces tests ciblés passent.
- Contrôle ciblé des fonctions de création et de suivi de commande, des transitions de statut et de la barrière de paiement avant expédition.
- Le suivi client et la gestion partagent la même clé de stockage en mode démo ; l'avancement de commande met à jour le registre de démonstration.

## Points restant à vérifier / limites

- Le test de navigation Chromium a été tenté mais le navigateur ne termine pas son démarrage dans l'environnement de contrôle. Aucun test visuel mobile/desktop de bout en bout n'est donc certifié dans cet audit.
- Aucun projet Supabase réel n'a été fourni : la nouvelle vérification du contact doit être déployée en exécutant le `supabase/schema.sql` mis à jour dans le SQL Editor Supabase.
- Les notifications Telegram, les fonctions Edge, les paiements et la synchronisation multi-appareils ne peuvent pas être certifiés sans projet Supabase, secrets côté serveur et tests réels.
- Les méthodes RPC `notifier_commande` et `notifier_client` référencées dans `config.js` ne sont pas définies dans `schema.sql` : les tentatives correspondantes échouent actuellement. La notification commerçant à la création de commande est déjà appelée directement depuis `creer_commande`; l'envoi direct au client via WhatsApp nécessite un fournisseur externe, et les notifications Telegram client dépendent de l'identifiant Telegram disponible.
- Le stockage de démonstration est en `localStorage` : les données de démo, y compris le bandeau importé, ne sont pas partagées entre navigateurs, appareils ou profils différents. Pour un vrai client qui ouvre le site sur son propre téléphone, il faudra enregistrer le bandeau et les médias dans un stockage partagé (Supabase Storage + réglage public) ; la version locale ne peut pas synchroniser l'image entre appareils.
- Les données du livreur (codes, assignations, véhicules et notes) restent en partie locales en démonstration ; le multi-appareils n'est pas garanti.
- Les identifiants `corner69` et `1234` sont des accès de démonstration connus et visibles dans le dépôt. Ils doivent être remplacés avant toute utilisation réelle.
- Les photos produits sont fournies par les médias configurés dans le catalogue / l'espace gestion. L'archive ne contient pas de photothèque réelle ; une capture Telegram ajoutée comme média doit être remplacée manuellement par une vraie photo du produit.
- Les chiffres, avis, coordonnées et textes de catalogue de démonstration ne doivent pas être présentés comme des données commerciales réelles sans validation du commerçant.

## Recette obligatoire après déploiement

1. Déployer le SQL corrigé sur le projet Supabase réel.
2. Passer une commande test avec téléphone valide ; vérifier qu'elle apparaît en gestion.
3. Faire avancer la commande d'une étape et confirmer que le suivi client affiche la même étape.
4. Essayer de consulter une commande avec une référence seule : la base doit refuser.
5. Essayer avec un mauvais téléphone : la base doit refuser.
6. Essayer avec le téléphone exact de la commande : le suivi doit s'afficher.
7. Tester séparément Meet-up, Livraison et Envoi, ainsi que chaque moyen de paiement activé.
8. Tester l'assignation et les changements d'étape depuis un second appareil ; ne pas considérer la tournée multi-appareils comme opérationnelle tant que les données livreur sont persistées dans Supabase.
9. Vérifier les notifications Telegram après configuration de l'Edge Function et de ses secrets.
10. Remplacer les médias de démonstration et vérifier les images sur iPhone et ordinateur.
11. Vérifier le carrousel avec une photo portrait, une photo paysage, une photo carrée et une vidéo ; contrôler les flèches, miniatures et compteur.
12. Importer une image de bandeau, l'activer sans produit associé, enregistrer et recharger la boutique sur le même navigateur.
13. Pour la production multi-appareils, brancher le stockage partagé du bandeau et des médias avant de présenter la fonction comme synchronisée.

## Verdict

Cette archive est une base de démonstration avancée et structurée. Elle n'est pas certifiée « 100 % fonctionnelle » ni prête pour une exploitation commerciale réelle tant que les essais Supabase, notifications, multi-appareils et parcours mobiles ci-dessus n'ont pas été réussis.


## Correctifs ergonomiques et sécurité V7 — 7 décembre 2026

- Les raccourcis du tableau de bord restent des boutons accessibles au clavier et au tactile.
- Les cartes produits/livreurs de l'espace gestion passent en disposition mobile sur deux lignes pour éviter les colonnes écrasées.
- Les valeurs des graphiques s'adaptent aux petits écrans et ne doivent plus provoquer de débordement horizontal.
- Le fournisseur « Circuit » a été retiré de la navigation ; Google Maps et Waze restent proposés.
- L'espace livreur en démo n'affiche plus toutes les commandes en l'absence d'affectation.
- Le SQL ajoute `livreur_code` et `tournee_position`, filtre la tournée par code affecté et refuse la modification d'une commande non attribuée.

Limite : les affectations et l'ordre du vendeur sont encore stockés en localStorage dans cette archive ; le pont de synchronisation vendeur → Supabase → livreur reste à finaliser. Ne pas utiliser en production multi-appareils avant cette étape et la validation des politiques RLS.


## Correctifs de finition locale — V9 recette avant Supabase — 7 décembre 2026

### Corrections apportées

- **Notes livreur → client (démo locale)** : ajout d'un champ de message sur chaque carte de livraison attribuée. Les messages sont horodatés, conservés dans le navigateur (historique limité aux 30 derniers messages par commande) et affichés dans le suivi client. Le libellé précise qu'il s'agit d'une visibilité locale, sans notification externe.
- **Cycle de vie des livreurs** : la désactivation ou la suppression d'un livreur libère désormais les commandes qui lui étaient affectées afin qu'elles puissent être réattribuées.
- **Suivi client** : ajout d'un bloc « Messages du livreur » qui ne s'affiche que lorsqu'un message existe.
- **Documentation** : ajout d'un guide de lancement local et d'une recette manuelle avant branchement Supabase.

### Contrôles effectués

- `node --check` sur les fichiers JavaScript de l'application : réussi.
- Vérification des équilibres d'accolades CSS : réussie.
- Script `tests-local.py` : réussi (scripts locaux référencés, Supabase désactivé par défaut, quatre indicateurs cliquables, filtre d'affectation, libération des commandes, notes livreur-client et modes de service).
- Vérification de l'absence de référence à `Circuit` dans les fichiers applicatifs : aucune référence fonctionnelle restante ; le nom apparaît uniquement dans cet historique d'audit.
- Un test navigateur automatisé n'a pas pu être exécuté dans cet environnement : Chromium bloque la navigation locale avec `ERR_BLOCKED_BY_ADMINISTRATOR`. Les tests ci-dessus ne doivent donc pas être présentés comme une recette visuelle complète.

### Matrice de recette actuelle

| Domaine | État | Motif |
|---|---|---|
| Chargement des pages et scripts | VALIDÉ statiquement | Fichiers locaux présents, syntaxe JS vérifiée |
| Indicateurs du tableau de bord cliquables | VALIDÉ statiquement | Boutons et délégation d'événement présents |
| Commandes et suivi local | PARTIELLEMENT VALIDÉ | Parcours logique et stockage local présents ; pas de test navigateur de bout en bout |
| Affectation et filtrage livreur | PARTIELLEMENT VALIDÉ | Filtrage par code et libération vérifiés statiquement ; pas de test multi-session navigateur |
| Notes livreur → client | PARTIELLEMENT VALIDÉ | Stockage/affichage local implémentés ; pas de notification externe |
| Images et vidéos | PARTIELLEMENT VALIDÉ | Code présent ; rendu réel multi-formats à vérifier sur appareil |
| WhatsApp | PARTIELLEMENT VALIDÉ | Préremplissage/ouverture possible ; confirmation finale par l'utilisateur dans WhatsApp |
| Paiement réel | NON VALIDÉ | Aucun prestataire de paiement connecté |
| Supabase, authentification et RLS | NON VALIDÉ | Branchement volontairement reporté |
| Synchronisation multi-appareils | NON VALIDÉ | `localStorage` est local au navigateur/origine |
| Notifications Telegram | NON VALIDÉ | Nécessite Supabase Edge Function et secrets serveur |

### Limites avant présentation commerciale

Cette V9 est une **démo locale de recette**, pas une version de production. Les codes `corner69` et `1234` restent publics. Les notes livreur-client sont locales et ne partent pas vers un appareil client distinct. Les chiffres et commandes de démonstration peuvent être fictifs. Aucun paiement, notification distante, accès sécurisé ou contrôle RLS ne peut être certifié avant la configuration Supabase et les essais réels.

## Correctifs ciblés V10 — design adaptatif et gestion des envois — 7 décembre 2026

### Corrections apportées

- **Nouvelle rubrique Gestion → Envois** : séparation explicite des colis et des tournées de livraison locale, sans modifier les rubriques métier existantes.
- **Pilotage des statuts d'envoi** : filtres « À préparer », « Prêts à expédier », « Expédiés » et « Livrés » ; affichage de l'étape, du destinataire, du téléphone, de l'adresse, du contenu du colis et du paiement.
- **Actions de gestion** : retour d'étape, progression du colis, confirmation du paiement déclaré et clôture de la livraison. Les transitions réutilisent les règles existantes, notamment le blocage de l'expédition si le paiement n'est pas confirmé.
- **Design** : modernisation ciblée des cartes, indicateurs, navigation, filtres, formulaires et espacements. La structure des espaces, les rubriques métier, le thème sombre/ambre et les références aux médias du catalogue sont conservés.
- **Responsive** : points de rupture adaptés aux mobiles, tablettes et grands écrans ; largeur de gestion élargie sur ordinateur ; fiches produits/livreurs de gestion réorganisées pour éviter les colonnes comprimées.
- **Documentation** : scénario de recette dédié aux envois ajouté.

### Contrôles effectués

- `node --check` sur tous les scripts JavaScript : réussi.
- `tests-local.py` : réussi, y compris les contrôles statiques de la rubrique Envois, de ses filtres, des statuts et du contrôle de paiement.
- Équilibre des accolades CSS : réussi.
- Tentative de test navigateur automatisé sur 390 px, 820 px et 1440 px : bloquée par l'environnement (`ERR_BLOCKED_BY_ADMINISTRATOR`). Aucun rendu visuel réel n'est donc certifié dans cet environnement.

### Limites connues

- Le schéma de commandes actuel ne contient pas de champs `transporteur`, `numéro de suivi` ou `lien de suivi externe`. La rubrique permet de piloter les étapes d'envoi existantes, mais ne prétend pas gérer un suivi transporteur externe. Si cette fonction est souhaitée, elle nécessitera une évolution explicite du modèle local puis du schéma Supabase.
- La rubrique Envois utilise les étapes de commande déjà existantes ; elle ne crée pas un deuxième statut indépendant qui risquerait de diverger du suivi client.
- Le ZIP de référence ne contient pas de photothèque réelle distincte ; les références et médias déjà présents dans le catalogue n'ont pas été remplacés. Vérifier les médias réels dans le dossier source complet avant publication.
- Les fonctions de paiement, notifications distantes, authentification, RLS et synchronisation multi-appareils restent non validées tant que Supabase n'est pas branché.

### Matrice V10

| Domaine | État | Motif |
|---|---|---|
| Scripts JavaScript | VALIDÉ | Syntaxe vérifiée |
| Tests statiques locaux | VALIDÉ | Script de régression réussi |
| Rubrique Gestion → Envois | PARTIELLEMENT VALIDÉ | Rendu et actions codés ; test navigateur bloqué |
| Statuts et garde-fou paiement | PARTIELLEMENT VALIDÉ | Réutilise les règles existantes ; parcours visuel non exécuté |
| Design adaptatif | PARTIELLEMENT VALIDÉ | CSS responsive ajouté ; contrôle visuel sur appareils requis |
| Médias et identité visuelle | PARTIELLEMENT VALIDÉ | Références préservées ; photothèque réelle absente de l'archive |
| Suivi transporteur externe | NON VALIDÉ / NON IMPLÉMENTÉ | Champs absents du modèle actuel |
| Supabase, RLS et multi-appareils | NON VALIDÉ | Branchement reporté volontairement |

## Mise à jour V13 — thèmes et notifications commerçant

- Les rubriques principales de Réglages sont converties en panneaux repliables, sans recréer les champs ni modifier leurs identifiants.
- Les six présentations du tableau de bord sont présentées dans un carrousel horizontal ; le choix est appliqué immédiatement via `data-dashboard-layout` et relu à l'ouverture de Gestion.
- Les palettes de la boutique sont présentées dans un second carrousel horizontal ; le thème est appliqué immédiatement et relu depuis le stockage local.
- Le commerçant peut enregistrer un `telegram_chat_id` privé ou de groupe dans `reglages.notif`. Le lien public Telegram reste un lien vitrine et ne sert pas de destination d'envoi.
- L'Edge Function lit le chat ID depuis Supabase avec la clé `service_role` côté serveur. Le token Telegram reste un secret Edge Function ; `TELEGRAM_CHAT` devient une destination de secours facultative.
- Le bouton « Trouver mon identifiant » utilise `telegramIdHelpUrl` dans `docs/config.js`, modifiable par l'administrateur.
- Le bouton WhatsApp après confirmation prépare toujours le récapitulatif (articles, mode de réception, frais, total et paiement). Le client doit confirmer l'envoi dans WhatsApp.

### Vérifications effectuées pour cette mise à jour

- `node --check` sur les scripts JavaScript modifiés.
- `tsc --noEmit` sur l'Edge Function avec une déclaration locale du runtime Deno : aucune erreur TypeScript.
- `python3 tests-local.py` : tous les contrôles statiques passent.
- Chemins des scripts HTML et équilibre des blocs CSS vérifiés.
- Une navigation Playwright locale a été tentée mais Chromium renvoie `ERR_BLOCKED_BY_ADMINISTRATOR` dans l'environnement de contrôle ; le rendu visuel réel sur iPhone et l'envoi Telegram réel restent donc à valider après déploiement.
- La modification du schéma SQL doit être appliquée dans Supabase avant d'utiliser le nouveau champ `notif.telegram_chat_id`.


## V13 — huit styles de catalogue

- Ajout de huit modèles de présentation sélectionnables dans Réglages, avec mini-aperçus horizontaux adaptés au tactile.
- Application immédiate via `data-catalog-layout`, sans toucher aux données métier.
- En mode démo, préférence stockée dans `localStorage` (`corner69.catalogue.layout`).
- En mode Supabase, préférence persistée dans `reglages.infos.catalogue_layout` grâce à la fusion JSONB déjà prévue sur `infos`.
- Le chargement de la boutique relit la préférence distante et synchronise la préférence locale.

### Contrôles de cette évolution

- `node --check` sur les scripts JavaScript concernés.
- `tests-local.py` : contrôles existants et tests statiques des huit choix, de leurs sélecteurs CSS, de l'application immédiate et de la persistance.
- Vérification des références HTML locales et de l'équilibre des accolades CSS.
- Le rendu interactif réel dans Safari iPhone et la réception des notifications réelles nécessitent encore un essai sur l'appareil et le projet Supabase du commerçant.


## Mise à jour V13 — profils sectoriels et navigation Commandes

- Ajout de 18 profils sectoriels dans les réglages, chacun avec une palette, une disposition de catalogue et des règles visuelles dédiées.
- Ajout de 22 palettes sobres à la bibliothèque existante ; 49 palettes sont maintenant proposées. Les thèmes clairs ajustent également `color-scheme`.
- Le secteur est mémorisé dans `reglages.infos.secteur`, le thème dans `reglages.theme`, et la mise en page dans `reglages.infos.catalogue_layout`.
- L'accueil de la boutique adapte son accroche au secteur choisi.
- La rubrique Envois est imbriquée dans Commandes, sans être un onglet principal. Les filtres et transitions d'expédition existants sont conservés.

### Contrôles effectués

- `node --check` sur `app.js`, `gestion.js`, `reglages.js` et `theme.js` : réussi.
- `python3 tests-local.py` : réussi, y compris les contrôles des profils sectoriels, des palettes sobres et de la navigation Commandes → Envois.
- Équilibre des accolades CSS : réussi.
- Vérification HTTP locale des pages et scripts modifiés : réponses 200.
- Une tentative de rendu Chromium headless n'a pas abouti dans l'environnement de contrôle ; l'affichage visuel réel dans Safari iPhone reste à valider sur l'appareil.

### Limite multiboutique

Le sélecteur simule actuellement plusieurs identités visuelles de commerce sur la démo et persiste le secteur dans les réglages. Le schéma Supabase de cette version stocke encore une seule boutique (`reglages.id = 'boutique'`). La vraie séparation de plusieurs commerces nécessite une migration multi-tenant (boutique_id, RLS, propriétaires, catalogue et commandes isolés par boutique) ; elle n'est pas déclarée comme réalisée dans cette archive.
