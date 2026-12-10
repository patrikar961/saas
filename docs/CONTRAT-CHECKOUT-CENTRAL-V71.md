# CORNER69 — contrat de raccordement du checkout central (V71)

## État (mis à jour V118)

**V118 : le checkout central est ouvert** (retrait et livraison, paiement en espèces). Il est implémenté par `tenant_storefront_order_create_v118` (SQL, atomique) et l'Edge Function `tenant-storefront-api`. L'envoi de colis avec paiement déclaratif (crypto, PCS, virement) reste fermé en central. Les préconditions ci-dessous sont traitées dans `CHANGELOG-V118.md`. Historique V71 :

Le checkout central restait volontairement fermé. Le storefront historique ne doit pas être chargé pour une boutique centrale tant que la création de commande tenant-aware n'est pas livrée. Ce verrou évite qu'une commande d'une boutique soit écrite dans les tables historiques partagées.

## Contrat obligatoire avant ouverture

1. **Résolution du tenant côté serveur** : le slug public est résolu vers une boutique active ; le `boutique_id` n'est jamais accepté depuis le navigateur.
2. **Catalogue autoritatif** : chaque produit/variante est relu dans `tenant_products` pour le tenant résolu. Produit inactif, absent ou quantité invalide = rejet.
3. **Prix autoritatif** : prix unitaire repris de la base, jamais du panier envoyé par le client. Les montants sont calculés en centimes entiers ou `numeric`, sans confiance dans les totaux navigateur.
4. **Stock atomique** : verrouiller les lignes produit concernées, vérifier les quantités puis décrémenter et créer la commande dans la même transaction. Une erreur annule tout.
5. **Frais** : livraison, retrait et éventuels frais doivent être lus dans les réglages de la boutique avec des règles explicites. Si une configuration nécessaire est absente ou ambiguë, refuser la commande ; ne pas inventer de frais.
6. **Données client minimales** : valider nom, téléphone, adresse selon le mode de réception et canal de contact. Ne jamais journaliser de données de paiement sensibles.
7. **Commande et suivi** : générer la référence et un jeton de suivi aléatoires côté serveur ; ne stocker que le hash du jeton. Le jeton brut n'est remis qu'au client concerné.
8. **Idempotence** : exiger une clé de requête unique et empêcher les doubles commandes lors d'un double clic ou d'une répétition réseau.
9. **Réponse** : retourner uniquement référence, état initial, total calculé serveur et jeton de suivi. Ne jamais retourner `suivi_hash`.
10. **Notifications** : envoyer la notification après commit, en utilisant le canal de contact choisi ; l'échec de notification ne doit pas annuler une commande déjà créée.

## Préconditions (traitées en V118, voir CHANGELOG-V118.md)

- La structure exacte des frais et options de livraison dans `tenant_settings.donnees` doit être normalisée.
- Le format réel des variantes et des stocks dans `tenant_products.stock` doit être fixé et validé sur des données de recette.
- Le comportement de réservation/libération de stock en cas d'annulation doit être défini.
- Une recette concurrente avec deux commandes visant le dernier article doit prouver l'absence de stock négatif.

Historique V71 : tant que ces points n'étaient pas documentés et testés, aucune action publique de création de commande ne devait être ajoutée et le garde-fou V58 devait rester. V118 les traite : format de stock normalisé, frais lus dans `tenant_settings.donnees`, restitution du stock par trigger à l'annulation, test de rollback exécuté. La recette concurrente réelle (deux commandes simultanées sur le dernier article) reste à exécuter : voir RAPPORT-TESTS-V118.md.
