# CORNER69 V15 — avancement

Base : archive V14 fournie dans cette conversation. Aucun remplacement par une ancienne archive.

## Ajouts
- Galerie des 50 templates dans Réglages, filtrable par architecture métier et famille visuelle.
- Sauvegarde du template dans `reglages.infos.template_id`.
- Structures de cartes et dispositions CSS distinctes par architecture commerciale.
- Réglages préparatoires de vérification des nouveaux clients.
- Migration Supabase pour dossiers de vérification, journal d'audit et bucket privé.

## Vérifications effectuées
- Tests locaux : 17 contrôles PASS.
- Syntaxe Node : 12 fichiers JavaScript contrôlés, aucune erreur.
- Registre : 50 templates et 10 architectures confirmés.

## Limites non levées
- Les tests visuels iPhone/Safari et les tests Supabase connectés n'ont pas été exécutés.
- La galerie est intégrée aux réglages commerçant ; la console de sélection/assignation administrateur reste à faire.
- La vérification d'identité est une fondation non opérationnelle : bot, dépôt sécurisé, revue agents et blocage transactionnel du checkout restent à développer et tester.
- Le schéma de base V14 reste mono-boutique (`id='boutique'`) : V15 ne doit pas être présenté comme une plateforme multiboutique de production.
