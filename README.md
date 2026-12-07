# CORNER69 — V30

## État actuel — V30, démonstration locale

Correctifs V30 : configuration d'affichage commune, application des personnalisations V29 sur les interfaces, et suppression du doublon de bandeau. Voir `CHANGELOG-V30.md` et `RAPPORT-TESTS-V30.md`.

## État antérieur — démo locale

La V19 améliore le centre de démonstration et formalise la préparation du futur branchement serveur sans l'activer. `docs/config.js` reste volontairement vide (`URL_BASE` et `CLE_PUBLIQUE`) : la démo locale reste le mode par défaut.

- Hub de démonstration mobile-first, avec parcours conseillé et avertissement clair sur les limites locales.
- Repère permanent « Démo locale » dans les quatre espaces, avec retour rapide au centre de démonstration.
- Guide de recette avant présentation : `docs/GUIDE-DEMO.md`.
- Préparation serveur et règles de sécurité à respecter : `docs/PREPARATION-SERVEUR.md`.
- La démonstration utilise le stockage local du navigateur ; aucun paiement réel, aucune notification externe et aucune synchronisation multi-appareils ne sont activés.

Application web CORNER69 (boutique client, gestion commerçant, livreur et réglages) en HTML/CSS/JS pur, sans dépendance externe obligatoire.


## V13 — éditeur de la fenêtre d’installation

Dans Réglages → « Fenêtre Ajouter à l’écran d’accueil », le commerçant peut choisir 8 variantes graphiques, 4 tailles, 3 formes de cadre, une icône, les couleurs du fond/de la bordure/de l’accent, le titre, le commentaire explicatif, le libellé du bouton, le délai, la durée et la fréquence d’affichage. L’aperçu se met à jour pendant la personnalisation. Les préférences sont conservées dans le navigateur en mode local ; le champ `accueil` reste inclus dans les réglages enregistrés pour le futur branchement Supabase.


## V13 — huit présentations du catalogue

Dans **Réglages → Style du catalogue**, le commerçant peut choisir parmi huit présentations avec mini-aperçus : Grille moderne, Cartes éditoriales, Cartes élégantes, Grandes fiches visuelles, Cartes encadrées, Catalogue premium, Style dynamique et Boutique signature. Le changement est visible immédiatement sur la boutique. En mode démo, le choix est mémorisé localement ; en mode Supabase, il est enregistré dans `reglages.infos.catalogue_layout` avec les autres réglages de la boutique.

La présentation ne modifie jamais les produits, les catégories, les photos/vidéos, les prix, les stocks, les options ni le panier. Les huit modèles sont responsive et s'adaptent aux écrans mobiles, tablettes et ordinateurs.


## V13 — démo multiboutique et identités par secteur

Dans **Réglages → Profil de boutique**, le commerçant peut choisir parmi 18 secteurs : café/boissons, mode, beauté, bijoux, maison/décoration, alimentation, high-tech, sport, animaux, enfants, livres, artisanat, jardin, auto, loisirs, luxe, boutique généraliste et services. Chaque profil applique une palette, une composition de catalogue et des détails visuels adaptés (formes de cartes, densité, cadrage des photos et style du bandeau). Le commerçant peut ensuite personnaliser séparément la palette et les huit mises en page du catalogue.

La palette passe à 49 couleurs, dont 22 nouvelles teintes sobres : ivoire, sable, lin, grège, argile, sauge, olive, bleu ardoise, rose poudré, graphite, cacao, etc. Les thèmes clairs basculent également les contrôles natifs en mode clair. Le profil de secteur est enregistré dans `reglages.infos.secteur`; la palette dans `reglages.theme` et la disposition dans `reglages.infos.catalogue_layout`.

**Portée actuelle de la démo :** le sélecteur permet de simuler les identités visuelles de plusieurs métiers sur la boutique de démonstration. Les données du catalogue de démonstration restent communes. Le schéma Supabase de cette archive contient encore une seule ligne de réglages (`id = 'boutique'`) : ce n'est pas encore une isolation multi-tenant de plusieurs commerces en production. Une vraie plateforme multi-boutique nécessitera des identifiants `boutique_id` sur les données, des règles RLS par boutique et des comptes commerçants distincts.

## V13 — Envois intégrés à Commandes

Dans Gestion, « Envois » n'est plus un onglet principal. Il se trouve dans **Commandes**, comme sous-rubrique à côté de la liste des commandes. Les filtres et les étapes d'expédition existants sont conservés ; les colis restent séparés des tournées des livreurs locaux.

## Accès aux espaces (démo actuelle)

- Gestion commerçant : `gestion.html`, mot de passe de démonstration `corner69`.
- Réglages commerçant : `reglages.html`, même mot de passe `corner69`.
- Livreur : `livreur.html`, code de démonstration `1234`.
- **Console administrateur de la plateforme : non créée dans cette version.** Le gestionnaire de modèles existant est un outil local intégré aux réglages commerçant, pas une console administrateur sécurisée.

## Pages (une fois publié)

Base : `https://patrikar961.github.io/corner69/`

| Page | Adresse |
|---|---|
| Hub de démo | `lancer.html` |
| Boutique (client) | `index.html` |
| Espace commerçant | `gestion.html` (mot de passe démo : `corner69`) |
| Livreur | `livreur.html` (code démo : `1234`) |
| Réglages | `reglages.html` (mot de passe démo : `corner69`) |
| Vitrine | `vitrine/index.html` |

## Publication sur GitHub Pages

1. Déposez le contenu de ce dossier à la racine du dépôt (branche `main`).
2. Settings → Pages → Source : **Deploy from a branch** → `main` → dossier **/docs** → Save.
3. Attendez 1 à 2 minutes, puis ouvrez `.../corner69/lancer.html`.

## Démo ou mode réel

`docs/config.js` : si `URL_BASE` et `CLE_PUBLIQUE` sont vides, tout fonctionne en démo locale
(données dans le navigateur). Pour le mode réel :
1. Activez l’extension **pg_net** dans Supabase (Database → Extensions).
2. Exécutez `supabase/schema.sql` dans le SQL Editor.
3. Déployez `supabase/functions/notify` avec `supabase functions deploy notify --no-verify-jwt`.
4. Ajoutez les secrets `TELEGRAM_TOKEN`, `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` dans les secrets Edge Functions. `TELEGRAM_CHAT` devient facultatif et sert uniquement de destination de secours pour les commandes si le commerçant n'a pas encore configuré son chat ID dans Réglages.
5. Configurez l’URL du webhook côté base, puis ouvrez une nouvelle connexion SQL :
   `alter database postgres set app.telegram_hook = 'https://VOTRE-PROJET.supabase.co/functions/v1/notify';`
6. Renseignez `URL_BASE` et la clé *publishable* dans `docs/config.js`.

Dans Réglages → Telegram, le commerçant saisit son chat ID privé ou celui de son groupe, puis enregistre. Il doit avoir démarré le bot en privé ou ajouté le bot au groupe. Le bouton « Trouver mon identifiant » ouvre le service d'aide configuré dans `docs/config.js` (`telegramIdHelpUrl`). La notification utilise ce chat ID ; `TELEGRAM_CHAT` reste une destination de secours. Le bouton de test transmet un message au service Telegram. Sans `app.telegram_hook`, la commande reste enregistrée mais aucune notification Telegram ne part. Ne mettez jamais la clé `service_role` ni le jeton du bot dans ce dépôt.


## Sécurité livraison — migration V7

La tournée livreur applique désormais le principe du refus par défaut :
- une commande n'est visible que si `commandes.livreur_code` correspond au code du livreur ;
- un livreur ne peut modifier que les commandes qui lui sont attribuées ;
- en mode démo local, une commande non affectée n'apparaît dans aucun espace livreur.

**Migration SQL requise avant d'utiliser ces contrôles en mode réel :** réexécutez le fichier `supabase/schema.sql` dans le SQL Editor Supabase. L'ajout des colonnes est idempotent. Les commandes déjà existantes ne sont volontairement affectées à aucun livreur : le vendeur doit les attribuer explicitement. Cette version ne doit pas être présentée comme prête pour une exploitation réelle multi-appareils tant que l'écran de gestion des livreurs n'écrit pas les affectations dans Supabase et que les tests RLS/RPC n'ont pas été exécutés sur le projet.

## Essais locaux — avant Supabase

Pour tester les quatre espaces sans connecter Supabase :

1. Décompressez l'archive sur un ordinateur.
2. Ouvrez un terminal dans le dossier du projet.
3. Lancez `python3 -m http.server 8000 --directory docs`.
4. Ouvrez `http://localhost:8000/lancer.html`.
5. Testez dans le même navigateur : boutique → commande → gestion → affectation → livreur → suivi client.

Accès de démonstration uniquement : gestion/réglages `corner69`, livreur `1234`. Ces codes sont publics et ne doivent jamais être réutilisés pour un vrai compte.

**Limites du mode local :** les données sont enregistrées dans le `localStorage` du navigateur et de l'origine utilisée. Les quatre espaces doivent donc être ouverts dans le même navigateur/appareil pour partager les commandes, les affectations et les notes. Deux appareils ne se synchronisent pas. Les paiements ne sont pas encaissés, les notifications externes ne partent pas et les règles RLS ne sont pas testées. Le mode local sert à valider l'interface et les parcours de démonstration, pas à exploiter une boutique réelle.

Pour tester sur iPhone pendant que le serveur tourne sur l'ordinateur, ouvrez `http://ADRESSE-IP-DE-L-ORDINATEUR:8000/lancer.html` depuis le même réseau Wi-Fi. Le navigateur iPhone aura son propre stockage local : il ne partagera pas les commandes créées sur l'ordinateur.


## V10 — corrections ciblées

- Ajout d'une rubrique Gestion → Envois, séparée des tournées de livraison locale.
- Filtres par état : à préparer, prêts à expédier, expédiés et livrés.
- Consultation du destinataire, de l'adresse, du téléphone, du contenu du colis et du paiement.
- Actions de progression / retour utilisant les étapes existantes et le contrôle de paiement déjà appliqué par le modèle.
- Harmonisation visuelle des espaces de gestion : largeur adaptative, cartes, navigation, tableaux et formulaires, sans modifier l'organisation métier ni les médias existants.
- Responsive ajusté sur mobile, tablette et grand écran.

La version reste une démo locale. Le schéma SQL actuel ne prévoit pas de transporteur ni de numéro de suivi externe ; ces champs devront faire l'objet d'une évolution explicite du modèle avant le branchement Supabase si tu souhaites cette fonction.


## V11 — correction du message d'installation iPhone / iPad

- Détection du contexte Telegram basée sur `initData` réellement injecté, et non sur la seule présence du script Telegram.
- Détection iPhone/iPad, y compris iPadOS en mode de navigation ordinateur.
- Le panneau n'est pas proposé si le site est déjà installé sur l'écran d'accueil.
- Ajout des styles responsive du panneau, avec respect des zones de sécurité iPhone.
- Texte et étapes adaptés à iOS Safari et Android.
- Clé de mémorisation versionnée pour que les anciennes fermetures ne bloquent pas les essais de cette correction.
- Le réglage « Activer le message » reste respecté : seul `actif: false` désactive le panneau.

Le panneau guide l'utilisateur ; iOS ne permet pas à un site web d'ajouter lui-même une icône à l'écran d'accueil. L'utilisateur doit confirmer l'action dans le menu Partager de Safari.

## V12 — Présentations du tableau de bord au choix du commerçant

Depuis **Réglages → Personnalisation de l'espace commerçant**, le commerçant peut choisir parmi six présentations : Néon premium, Compact, Classique premium, Minimaliste, Commandes prioritaires et Business. Le choix est appliqué à l'espace Gestion et mémorisé localement dans le navigateur (`corner69.dashboard.layout`).

Ce réglage est volontairement indépendant du thème de couleurs de la boutique et des données métier. Il ne modifie ni les commandes, ni les statuts, ni les produits, ni les envois. En attendant le branchement Supabase, la préférence est locale à l'appareil et au navigateur. La synchronisation multi-appareils pourra être ajoutée lors de la dernière étape Supabase.

Pour tester : ouvrir `lancer.html`, entrer dans Réglages, sélectionner une présentation, puis ouvrir Gestion. Les fichiers de la vitrine, du catalogue, des commandes et du livreur restent inchangés hors ajout de styles de présentation.

## Première brique du moteur de templates

Le fichier `docs/storefront-templates.js` contient le registre initial de 50 modèles et les architectures sectorielles. Les cartes de produits utilisent déjà des rendus adaptés aux métiers (menu, prestation, fleuriste, artisanat, épicerie, high-tech, maison, sport et mode). Voir `docs/TEMPLATES-ARCHITECTURE.md` pour le périmètre réellement livré et les prochaines étapes.


## V15 — bibliothèque de templates et fondation vérification client

- Ajout d'une galerie de 50 modèles filtrables par architecture métier et famille visuelle dans Réglages.
- Le choix du template est stocké dans `infos.template_id`, sans déplacer ni réécrire les produits.
- Ajout de compositions de cartes distinctes : menus, prestations, mosaïque florale, catalogue technique, mode éditorial, épicerie, artisanat, maison et sport.
- Ajout des réglages préparatoires de vérification client et d'une migration SQL pour dossiers, journal d'audit et stockage privé.

**Important :** le module de vérification est une fondation non opérationnelle. La demande d'activation est sauvegardée, mais `actif` reste faux. Le checkout ne bloque pas encore les commandes. Voir `docs/VERIFICATION-CLIENT.md` avant tout déploiement.


## V16 — aperçu détaillé des templates

La galerie de 50 modèles permet maintenant d’ouvrir un aperçu visuel détaillé avant de choisir. La prévisualisation et l’application sont séparées : fermer l’aperçu ne change rien ; le choix n’est appliqué qu’après confirmation, puis conservé lors de l’enregistrement des réglages. Les aperçus utilisent des contenus exemples et ne constituent pas encore 50 boutiques complètes indépendantes. Voir `CHANGELOG-V16.md`.


## V17 — aperçu branché sur les vrais produits

Les filtres de la galerie de templates sont raccordés aux cartes et appliqués dès l'ouverture des réglages. L'aperçu utilise maintenant les produits réels du catalogue : données locales personnalisées en mode démonstration, ou catalogue Supabase lorsque le mode connecté est configuré. Les photos, formats, descriptions, prix et prix promotionnels sont repris quand ils existent. Les produits épuisés restent visibles. L'aperçu ne modifie aucune donnée commerciale. Voir `CHANGELOG-V17.md`.

**Limites maintenues :** la galerie administrateur complète, les autorisations et attributions par commerçant, les versions/rollback de templates et les parcours métier complets restent à développer. Le test Safari iPhone et les tests Supabase de bout en bout ne sont pas encore réalisés.

## V18 — gestionnaire local de modèles personnalisés

Un gestionnaire de modèles est ajouté dans Réglages : création, modification, duplication, publication/retrait de la galerie et archivage. Les modèles créés dans cette étape sont conservés sur l'appareil (localStorage). Ils ne sont donc pas partagés entre appareils ou boutiques. En mode connecté, l'application d'un modèle personnalisé local est volontairement bloquée tant que la bibliothèque serveur et les autorisations multiboutiques ne sont pas livrées. Cette étape ne prétend pas fournir la console administrateur sécurisée finale.


## V20 — repère de démonstration sur tous les espaces

Un bandeau accessible rappelle que les essais restent sur cet appareil dans la boutique client, la gestion, le livreur et les réglages. Il permet de revenir au centre de démonstration et disparaît si la configuration passe en mode connecté. Aucun stockage ni aucune donnée métier ne sont modifiés. Voir `docs/CHANGELOG-V20.md`.


## V22 — fiabilité des actions de gestion

Les opérations locales d'avancement, d'archivage et de mise à jour du paiement vérifient désormais l'écriture dans le navigateur avant d'afficher une réussite. En cas d'échec de stockage, l'action est refusée et un message explicite est affiché. Voir `CHANGELOG-V22.md`.
\n\n## V23 — éditeur catalogue\n\nÉdition des variantes et des médias, vérification des écritures locales, garde-fous sur le stock et la suppression. Voir `CHANGELOG-V23.md`.\n

## V24

Voir `CHANGELOG-V24.md` et `CHAPITRES-OUVERTS.md` pour les évolutions et les critères de clôture des trois chapitres structurants.


## V25

Workflows métiers structurés pour les dix architectures du moteur de templates. Voir `CHANGELOG-V25.md`.


## V26 — aperçu des parcours métier

L'aperçu des modèles expose maintenant les options, la structure de catalogue, les modes de service et les contenus propres à chaque architecture. Ces informations sont descriptives et ne modifient pas les données catalogue. Voir `CHANGELOG-V26.md`.


## V27 — historique local et retour au modèle précédent

La sélection d’un template peut maintenant être annulée dans la démo locale : le moteur conserve les 20 derniers changements (identifiants de modèles uniquement) et propose de revenir au choix précédent. Le choix restauré doit être enregistré dans les réglages. Cet historique reste propre au navigateur et n’est ni synchronisé ni disponible en mode connecté. Voir `CHANGELOG-V27.md`.

## Console administrateur plateforme (V31)

Une première console centrale est disponible dans `docs/admin.html`. Son installation et ses limites sont documentées dans `ADMIN-PLATEFORME.md`. Elle nécessite un projet Supabase central, une migration, une Edge Function et un compte administrateur autorisé. Les clés service_role ne doivent jamais être placées dans les fichiers du navigateur.


## V35 — préflight d'activation Supabase

La console admin vérifie côté serveur les tables `produits`, `categories`, `reglages` et `avis` du projet client. L'activation est bloquée si le schéma minimum n'est pas accessible. Voir `CHANGELOG-V35.md`, `RAPPORT-TESTS-V35.md` et `ADMIN-PLATEFORME.md`.

## V36 — architecture centrale multi-boutique

La V36 introduit les fondations d'un projet Supabase central, un compte propriétaire par boutique, les sous-domaines CORNER69, les domaines personnalisés en attente de vérification et le catalogue de templates versionnés. Voir `AUDIT-PLAN-SUITE-V36.md` et `ADMIN-PLATEFORME.md`.

**Important :** le runtime métier multi-tenant n'est pas encore activé. Les RPC et tables historiques restent mono-boutique ; les boutiques sont bloquées en mode préparation jusqu'à la migration tenant-aware et la recette RLS V37.
