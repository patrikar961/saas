# Guide de démonstration CORNER69 V21

## Avant une présentation

- Ouvrir `lancer.html` via un hébergement statique HTTPS ou un petit serveur HTTP local.
- Utiliser un navigateur propre et un catalogue fictif.
- Garder `URL_BASE` et `CLE_PUBLIQUE` vides dans `config.js`.
- Ne saisir aucun nom, téléphone, adresse, justificatif ou autre donnée réelle d'un client.
- Faire un parcours complet de commande avant l'arrivée des personnes invitées.

## Parcours conseillé

1. Boutique client : parcourir les catégories, options, photos, panier et formulaire de commande.
2. Espace commerçant : ouvrir avec `corner69`, retrouver la commande, vérifier les détails, changer son statut et gérer les produits.
3. Espace livreur : ouvrir avec `1234` après attribution d'une commande au livreur.
4. Réglages : ouvrir avec `corner69`, modifier l'apparence et tester le studio de templates.

## Repère de démonstration V20

Dans les quatre espaces (client, commerçant, livreur et réglages), un bandeau rappelle que les essais restent sur cet appareil et permet de revenir au centre de démonstration. Il ne modifie aucune donnée. Il n'est affiché que lorsque la configuration Supabase est désactivée.

## À savoir

- Les codes ci-dessus sont des codes publics de démonstration, jamais des comptes sécurisés.
- Les données sont stockées dans le `localStorage` du navigateur courant. Pour retrouver une commande, rester sur le même appareil, le même navigateur et la même adresse de site.
- Une fenêtre privée, l'effacement des données du site ou un changement d'adresse peut faire disparaître les données locales.
- Les paiements, notifications Telegram, contrôles d'identité et synchronisations serveur ne sont pas actifs en démo.
- Pour une démonstration à distance, utiliser un hébergement de prévisualisation HTTPS, mais garder le backend désactivé.

## Liste de recette rapide

- [ ] Le catalogue et les images s'affichent correctement sur iPhone.
- [ ] Le panier se met à jour et le total est cohérent.
- [ ] Une commande test apparaît dans l'espace commerçant.
- [ ] Les statuts et notes de suivi évoluent sans rechargement inattendu.
- [ ] Une commande attribuée apparaît dans l'espace livreur.
- [ ] Les réglages visuels restent appliqués après rechargement.
- [ ] Les modèles brouillons/archivés ne sont pas proposés comme modèles publiés.
- [ ] Aucun écran ne laisse croire qu'un paiement réel ou une vérification d'identité a été effectué.


## Contrôle d'enregistrement des commandes V21

En mode local, la boutique vérifie maintenant que l'enregistrement de la commande est réellement présent dans le stockage du navigateur avant d'afficher la confirmation. Si le stockage est saturé, indisponible ou refuse l'écriture, un message d'erreur est affiché et le bouton de commande est réactivé. Le panier n'est pas vidé par cet échec.
