# V180 — Finitions livreur et effacement GPS

- Les liens « Gestion / Livreur / Réglages / Boutique » en bas des espaces commerçant et livreur ne s'affichent plus qu'en démonstration. Les vrais commerçants et livreurs ne les voient plus.
- Les positions GPS des livreurs s'effacent automatiquement après 2 minutes sans mise à jour. Un déclencheur appelle la fonction d'effacement à chaque nouvelle position (migration `20261211_corner69_v180_purge_positions_livreur.sql`, appliquée). Testée en transaction annulée : une position vieille de 10 minutes est effacée, une position récente est conservée.
- Cache des fichiers : `?v=180`.
