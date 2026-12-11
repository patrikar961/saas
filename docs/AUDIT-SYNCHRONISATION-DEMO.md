# Audit de synchronisation — démonstration locale vs produit (11/12/2026)

Démo auditée : `https://patrikar961.github.io/saas/lancer.html` (mode local, boutique `prospect-demo`).
Produit de référence : branche `main` (V167), boutique réelle `gazier`.

## 1. Constat d'architecture (inspection du code)

| Espace | Produit (boutique réelle) | Démo locale (avant correction) |
|---|---|---|
| Vitrine client | `app.js` + `tenant-central-storefront.js` | **même** `app.js` (branches « démo » : données dans le navigateur) |
| Gestion commerçant | `tenant-central-gestion.js` (V138→V167) | **`gestion.js` — ancienne console** (V29-V115) |
| Réglages | onglet Réglages de `tenant-central-gestion.js` | **`reglages.js` — ancienne page** |
| Livreur | `livreur.js` + `livreur-map.js` | **même** `livreur.js` (branches « démo ») |

**Cause racine** : la démo charge une autre console commerçant que le produit (voir `tenant-loader.js`, listes « local »). Toutes les nouveautés de la gestion et des réglages ne pouvaient donc pas y apparaître, même si la démo « s'affichait correctement ».

## 2. Matrice de comparaison (avant correction)

| Fonctionnalité | Produit actuel | Démo locale | Écart |
|---|---|---|---|
| Notifications Telegram (liaison en un geste, état « relié », deux options expliquées) | Oui (V160-V165) | Ancienne section « bot propre » (`reglages.js`) | **Absente / différente** |
| Parrainage : codes STV-XXXXX, anciens codes acceptés | Oui (V163, serveur) | Codes locaux « STV- » (vitrine) ; console ancienne | Partiel |
| Parrainage : durée de validité de l'avoir | Oui (V159) | Non | **Absente** |
| Fiche commande : client, coordonnées, adresse, articles | Oui (cartes, V149) | Ancienne liste (`gestion.js`) | **Différente** |
| Choix du canal de contact (liste, choix du client présélectionné) | Oui (V165) | Bouton « Prévenir le client » unique | **Absente** |
| Étapes adaptées au mode (retrait / envoi / livraison) | Oui (V166) | Libellés génériques (« Expédiée ») | **Absente** |
| Prévenir sur WhatsApp / SMS (message pré-rempli) après une étape | Oui (V167) | Lien WhatsApp manuel | **Différente** |
| Suivi client et carte | Oui (chantier 1) | Même vitrine : bloc « Démonstration — aucune position simulée » | Conforme (simulation identifiée) |
| Gestion livreur (codes, partage WhatsApp/Telegram/SMS, tournées numérotées, homonymes) | Oui (V150-V155) | Ancienne gestion des livreurs | **Différente** |
| Préchargeur personnalisé (18 styles, curseurs) | Oui (V162) | Non | **Absente** |
| Apparence du tableau de bord (10 styles, palettes, aperçus en direct, rubriques repliables) | Oui (V140-V147) | Ancienne page réglages | **Absente** |
| Catalogue en cartes, variantes en lignes, catégories en liste | Oui (V139-V149) | Ancien catalogue | **Différente** |
| Notification « Nouvelle commande » détaillée (articles, frais selon le mode) | Oui (Telegram réel) | Impossible localement | Simulation à identifier |

## 3. Correction retenue

Plutôt que de recopier chaque nouveauté dans l'ancienne console (double maintenance, écarts qui reviendraient), la démo utilise **la console du produit** (`tenant-central-gestion.js`) branchée sur un **serveur simulé dans le navigateur** (`demo-serveur.js`), alimenté par les mêmes données que la vitrine de démo (commandes, catalogue, réglages, livreurs). Toute évolution future de la gestion apparaît automatiquement dans la démo.

Règles de la simulation :
- un bandeau « DÉMO LOCALE » reste visible ; aucune donnée ne quitte le téléphone ;
- aucun secret, aucun appel à Supabase, Telegram ou Meta ;
- toute action qui, en vrai, envoie un message externe (Telegram, liaison du bot, envoi de test) affiche **« Simulation : rien n'a été envoyé »** et explique ce qu'il faut en réel ;
- les liens WhatsApp / SMS / appel ouvrent réellement l'application du téléphone (c'est déjà le fonctionnement réel : le commerçant envoie depuis son propre numéro).

## 4. Corrections apportées
| Écart (section 2) | Correction |
|---|---|
| Ancienne console de démo (`gestion.js` / `reglages.js`) | `tenant-loader.js` charge désormais en démo `demo-serveur.js` + la console du produit ; `reglages.html` redirige vers `gestion.html#reglages` |
| Connexion | Écran de connexion du produit, e-mail pré-rempli, mot de passe de démonstration `shoptavitrine` (ou le mot de passe choisi dans la démo) |
| Fiche commande, étapes selon le mode, « Prévenir » WhatsApp/SMS | Fournis par la console du produit ; le serveur simulé applique les mêmes transitions que le vrai serveur, y compris la règle de paiement d'un envoi |
| Avoirs, canal de contact, catalogue, catégories, apparence, studio visuel, préchargeur | Lus et enregistrés par la console du produit dans la mémoire de démonstration ; la vitrine de démo les applique (thème, disposition, design de modèle, préchargeur) |
| Telegram | Rubrique complète visible ; enregistrement soumis à la même règle d'identifiant que le serveur ; token refusé ; liaison et message de test répondent « Démonstration… » / « Simulation : rien n'a été envoyé… » ; encart d'avertissement permanent |
| Livreurs et tournée | Création, code à 6 chiffres, affectation, ordre de tournée ; la page livreur de démo voit les commandes affectées (code d'exemple `1234`) |
| Avis | Un avis client part en attente de relecture (comme le produit) ; la boutique le publie ou le masque depuis « Avis et parrainage » |
| Références de commande | Préfixe `STV-` aussi en démo |
| Pied de page | « Démonstration : données d'exemple enregistrées sur cet appareil, rien n'est envoyé. » |

## 5. Tests réalisés
Lancés le 11/12/2026 sur la branche du chantier :
- Tests Python (`tests/test-*.py`) : tous verts. Tests Node (`tests/*.mjs`, `tests/*.js`, `tests/notif/`) : tous verts.
- 22 tests navigateur (`tests/e2e/`) : tous verts, dont :
  - **nouveau** `e2e-demo-parcours-complet.js` (18 contrôles, iPhone simulé) : lancer.html → commande client en livraison avec contact WhatsApp → connexion à la gestion → trois étapes avec « Prévenir » vers le numéro du client → affectation au livreur → page livreur → avis en attente puis publié et visible → Telegram en simulation annoncée → redirection des réglages ; aucune erreur JavaScript, aucun appel vers un vrai service ;
  - cinq anciens tests de démo portés vers la console du produit **sans assouplir leurs règles** : `e2e-settings-v113.js` (10), `e2e-settings-v114.js` (10), `e2e-tracking-coherence-v115.js` (10), `e2e-checkout-channel-v115.js` (8), `e2e-design-apply-v119.js` (9). Seul changement de fond : la console n'a pas de filtre de commandes, le contrôle correspondant vérifie la présence des rubriques de commandes.
- Vérification visuelle sur téléphone simulé (connexion, commande, livreurs, tournée, réglages).

## 6. Fonctionnalités impossibles à démontrer localement
- Envoi réel des notifications Telegram (commerçant et client) et liaison du bot : simulés et signalés comme tels.
- Envoi WhatsApp automatique : non disponible dans le produit non plus (attend la validation Meta) ; la démo montre le message pré-rempli, comme le produit.
- Position GPS réelle du livreur côté client : la démo l'indique (« aucune position simulée »).

## 7. Limites restantes
- Parrainage : la liste est vide dans la gestion de démo (les parrainages réels sont calculés par le serveur).
- Médias : en démo, seules les photos sont acceptées (1,5 Mo au plus, gardées sur l'appareil) ; les vidéos sont refusées avec un message clair.
- Les données de démonstration restent sur l'appareil du visiteur : deux téléphones ne partagent pas la même démo.
- Les anciens fichiers `gestion.js` et `reglages.js` restent dans le dépôt mais ne sont plus chargés par la démo (aucune suppression dans ce chantier, par prudence).
- Envoi WhatsApp automatique : à venir, avec la connexion Meta propre à chaque commerçant (chaque commerçant utilise son numéro).
