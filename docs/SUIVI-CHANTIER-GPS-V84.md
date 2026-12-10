# CORNER69 — note de reprise du chantier GPS (V84)

## Chantier actif
GPS livreur uniquement. Les médias V74 restent en pause ; les réglages généraux ne sont pas mélangés à ce chantier.

## Correctif V84
- Défaut : une ancienne requête `geo-stop` pouvait avoir passé le contrôle HTTP de session avant révocation, puis attendre ; après réactivation et nouvelle connexion, son RPC pouvait encore supprimer les positions de la nouvelle session.
- Nouveau RPC `tenant_courier_gps_live_stop_v84` : revalide le hash SHA-256 de session, son expiration, le lien boutique/livreur et l’état actif du compte sous le verrou boutique.
- L’Edge Function ne transmet que le hash, jamais le jeton en clair.
- Une session révoquée ou expirée ne peut plus arrêter le partage d’une session valide ultérieure.

## Migrations GPS
Appliquer dans l’ordre : V63, V69, V70, V77, V79, V80, V82, V83, puis V84. Détails et procédure dans `docs/INSTALLATION-SUIVI-GPS-V63.md`.

## Tests et limites
Les contrôles statiques V84 vérifient l’appel Edge, le hash, le verrou, l’expiration, l’identité, l’état actif et les privilèges SQL. Le SQL reste à exécuter sur PostgreSQL de préproduction. Aucun déploiement Supabase ni test téléphone n’a été effectué.

## Suite
1. Appliquer les migrations en ordre sur une préproduction.
2. Redéployer `tenant-courier-api`.
3. Tester le rejeu d’un ancien `geo-live` et d’un ancien `geo-stop` après révocation/réactivation.
4. Recette réelle multi-boutiques et multi-téléphones.
