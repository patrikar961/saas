# CORNER69 — V30

Date : 7 décembre 2026
Base : archive V29 fournie dans cette conversation.

## Correctifs appliqués

- Ajout de `docs/store-config.js`, source commune de lecture et d'application des réglages de boutique.
- Boutique publique, espace gestion, réglages et espace livreur chargent désormais le même module.
- L'espace livreur ne force plus systématiquement le thème d'origine : il relit les réglages partagés.
- Les couleurs, la typographie, les arrondis, l'espacement, les colonnes et la visibilité/position du parcours métier enregistrés dans le studio V29 sont maintenant appliqués au rendu réel des pages qui chargent la configuration.
- Les réglages de démo sont réappliqués immédiatement après l'enregistrement.
- Suppression du doublon d'avertissement de démonstration sur les écrans de connexion Gestion/Réglages.
- Le bandeau global de démonstration n'est plus injecté sur la boutique publique lorsqu'elle possède déjà son propre bandeau `#bandeau.demo-bande`.
- Versions de cache actualisées pour les fichiers modifiés.

## Tests

- `node --check` sur les 15 fichiers JavaScript applicatifs : PASS.
- `node tests-templates-v27.js` : PASS.
- `node tests-template-design-v29.js` : PASS.
- `node tests-store-config-v30.js` : PASS.
- `python tests-local.py` : PASS (les contrôles structurels V29 existants).

## Limites non résolues

- Le stockage de démonstration reste local au navigateur ; aucune synchronisation multi-appareils n'est créée par cette version.
- Le studio de design est encore enregistré localement par identifiant de template, pas dans Supabase.
- Il n'existe toujours pas de console administrateur plateforme distincte et sécurisée. `gestion.html` et `reglages.html` sont les espaces commerçant.
- L'isolation multiboutique, les comptes clients/commerçants, l'attribution serveur des templates, les politiques RLS et les tests de sécurité Supabase restent ouverts.
- Les tests navigateur interactifs et les tests sur appareils réels ne sont pas exécutés dans cet environnement. Les tests réussis ne valent pas certification visuelle ou production.

## Accès démo

- Gestion commerçant : `docs/gestion.html`, mot de passe de démonstration `corner69`.
- Réglages commerçant : `docs/reglages.html`, même mot de passe `corner69`.
- Livreur : `docs/livreur.html`, code de démonstration `1234`.

Ces identifiants sont publics et réservés à la démo locale. Ne pas les utiliser en production.
