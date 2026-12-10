# CORNER69 — note de reprise du chantier GPS (V78)

## Ordre de travail
Le GPS livreur reste le seul chantier actif. Médias V74 et checkout restent en pause.

## Avancée V78
- V77 sérialisait déjà les écritures GPS, l'arrêt explicite et le OFF commerçant avec le même verrou advisory par boutique.
- Nouvelle anomalie trouvée à la revue : si `watchPosition` renvoyait une erreur (permission refusée, timeout ou position indisponible), le navigateur arrêtait le watch mais ne purgeait pas le partage serveur.
- V78 appelle `clearWatch` pour libérer réellement le watch navigateur, puis `arreterPartage` dans ce callback lorsque le suivi GPS client est autorisé. Le partage n'attend donc plus uniquement l'expiration de deux minutes dans ce scénario.
- Les callbacks d'une ancienne génération sont toujours ignorés ; le compteur anti-throttle est réinitialisé.

## Tests
- Test V78 dédié : 7/7 contrôles statiques réussis.
- Rejouer les suites GPS et la vérification globale avant de publier une nouvelle archive.

## Déploiement / limites
- Migrations GPS à appliquer dans l'ordre : V63, V69, V70, V77.
- Aucun SQL appliqué et aucune Edge Function déployée.
- La recette de concurrence sur Supabase, l'isolation multi-boutique et les essais sur téléphones réels restent à faire.
- Le GPS dépend toujours du navigateur ouvert et de l'autorisation de localisation ; aucun suivi en arrière-plan.
