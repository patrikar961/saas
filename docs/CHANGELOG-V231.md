# V231 — Tournées : les livraisons terminées ne bloquent plus

- Corrige « Une commande annulée, archivée ou déjà livrée ne peut pas être mise en tournée » en affectant une nouvelle commande à un livreur qui avait déjà livré : ses anciennes livraisons étaient renvoyées avec la tournée.
- Les livraisons terminées restent dans l'historique du livreur (nombre de courses), mais ne sont plus jamais renvoyées ; les nouveaux arrêts sont numérotés après elles (pas de conflit de position).
- Aucun changement serveur.

Test : `tests/e2e/e2e-tournee-livrees-v231.js` (5 ; échoue sans la correction).
NON VÉRIFIÉ : sur le téléphone du commerçant.
