# CORNER69 V14 — recette locale avant Supabase

## Démarrage

Depuis le dossier du projet :

```bash
python3 -m http.server 8000 --directory docs
```

Puis ouvrir `http://localhost:8000/lancer.html`.

## Comptes de démonstration

- Gestion et réglages : `corner69`
- Livreur par défaut : `1234`

Ces codes sont uniquement des codes de démonstration publics. Ils ne constituent pas une authentification sécurisée.

## Parcours à essayer

1. Dans la boutique, ajouter un produit au panier et créer une commande en mode Livraison.
2. Dans Gestion → Commandes, vérifier que la commande est visible et que les statuts de paiement et de commande restent séparés.
3. Dans Gestion → Chiffres, cliquer chaque indicateur : chiffre d'affaires, commandes, à préparer, livrées. Vérifier le filtre et la liste correspondante.
4. Dans Gestion → Livreurs, affecter la commande au livreur `1234`.
5. Dans l'espace Livreur, vérifier que seule la commande affectée apparaît.
6. Envoyer un message au client depuis la carte de livraison.
7. Dans la boutique → Suivi, ouvrir la commande et vérifier que le message du livreur apparaît avec son heure.
8. Revenir dans Gestion → Livreurs, désactiver ou supprimer le livreur : les commandes doivent redevenir non affectées.
9. Actualiser chaque page et vérifier que les données locales restent présentes.
10. Refaire le parcours avec Meet-up et Envoi pour vérifier que ces modes ne sont pas envoyés par erreur dans la tournée locale.
11. Dans Gestion → Commandes → Envois, retrouver les commandes en mode colis et vérifier les filtres : à préparer, prêts, expédiés et livrés.
12. Pour un envoi déclaré payé, confirmer le paiement puis faire avancer les étapes jusqu'à « Expédié » et « Livré ». Vérifier qu'un colis non payé ne peut pas être marqué expédié.
13. Vérifier les coordonnées, l'adresse d'envoi et le contenu du colis depuis la carte dédiée.
14. Répéter la vérification à 390 px, 820 px et sur un écran large : aucun débordement horizontal ne doit apparaître.

## Limites de certification

- Le `localStorage` est propre à chaque navigateur et à chaque origine. Il ne synchronise pas deux appareils.
- Les notes livreur → client ajoutées dans cette version sont un mécanisme de démonstration local ; elles ne déclenchent aucune notification externe.
- Les identifiants de démonstration sont visibles dans le code.
- Les appels WhatsApp ouvrent l'application ou le site WhatsApp : l'utilisateur doit confirmer l'envoi.
- Aucune opération de paiement réel n'est effectuée.
- La rubrique Envois pilote les étapes existantes de la commande. Le schéma actuel ne contient pas de champs transporteur / numéro de suivi externe ; aucun numéro de suivi n'est donc inventé ou affiché.
- L'authentification, les politiques RLS, les RPC et la synchronisation multi-appareils ne peuvent être validées qu'après branchement Supabase.


## Vérification de l’éditeur d’installation (V13)

1. Ouvrir Réglages avec le mot de passe de démonstration `corner69`.
2. Ouvrir les volets « Contenu du message », « Design et dimensions » et « Affichage et fréquence ».
3. Changer le titre/commentaire et vérifier l’aperçu en direct.
4. Tester chaque variante graphique, taille et forme du cadre.
5. Modifier le délai, la durée et la fréquence, puis enregistrer.
6. Recharger Réglages et vérifier que les choix sont conservés.
7. Ouvrir la boutique sur un téléphone non installé pour vérifier le panneau côté client. Le panneau ne s’affiche pas dans Telegram ni lorsque la boutique est déjà installée.


## Vérifier la démo multiboutique et les styles

1. Ouvrir Réglages (`corner69`) puis le panneau « Profil de boutique — démo multiboutique ».
2. Sélectionner successivement Mode, Beauté, Bijoux, Maison, Alimentation, High-tech, Sport et les autres secteurs.
3. Cliquer « Voir l’aperçu de ma boutique » après chaque sélection : vérifier que les couleurs, la forme des cartes, le cadrage et le bandeau changent.
4. Revenir aux Réglages : choisir une autre palette dans la palette complète, puis un autre style de catalogue. Enregistrer et vérifier que ces personnalisations sont conservées.
5. Tester une palette claire et une sombre : les champs et contrôles natifs doivent rester lisibles.
6. Dans Gestion, vérifier que la navigation principale ne comporte plus d'onglet Envois ; ouvrir Commandes et utiliser la sous-rubrique Envois.

Note : les profils sectoriels sont des aperçus de métier sur le catalogue de démonstration commun. Ils ne constituent pas encore des catalogues ou des comptes indépendants par boutique.
