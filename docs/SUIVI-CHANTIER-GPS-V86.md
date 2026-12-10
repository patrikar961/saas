# CORNER69 — note de reprise du chantier GPS (V86)

## Chantier actif
GPS livreur uniquement. Les médias et les réglages généraux restent en attente.

## Correctif V86 — création de session et révocation atomiques
- Défaut : le login vérifiait `actif` dans l'Edge Function, puis insérait la session dans une requête séparée.
- Une désactivation pouvait survenir entre ces deux opérations ; une session pouvait alors être créée après que la révocation avait supprimé les anciennes.
- Le nouveau RPC `tenant_courier_session_create_v86` prend le verrou boutique commun, verrouille et relit le livreur, puis crée la session uniquement si le compte est encore actif.
- Si le login obtient le verrou en premier, la désactivation attend puis supprime la session créée. Si la désactivation obtient le verrou en premier, le login est refusé.
- Le navigateur ne reçoit que le jeton de session normal ; le RPC ne reçoit que son hash SHA-256.

## Suite
Appliquer V86 après V85, redéployer `tenant-courier-api`, puis tester les deux ordres de concurrence login/désactivation et login/réactivation. Aucun déploiement Supabase n'a été effectué par cette livraison.
