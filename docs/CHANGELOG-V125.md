# CHANGELOG V125 — Livreur central : alertes boutique et client (déployé)
- `tenant-courier-api` v7 : quand le livreur marque « parti » ou « livrée », la boutique est prévenue sur Telegram, et le client aussi s'il a choisi Telegram. Envoi après la transition atomique réussie, jamais bloquant (4,5 s max), aucun secret de paiement.
- Avant : la livraison pouvait être marquée sans que le client ni la boutique soient alertés (incohérence avec le changement de statut fait par le commerçant).
- Aucun changement de SQL ni de front (cache `?v=124` inchangé). Test statique `test-v125-livreur-notifications.py` (6).
