# CORNER69 — vérification client, étape de fondation

## Ce qui est présent dans V15
- Réglage commerçant pour demander l'activation à la première commande.
- Configuration du lien d'entrée Telegram, d'une phrase indicative et du recours à un agent.
- Sauvegarde de la configuration dans `reglages.infos.verification_client`.
- Migration SQL préparant les dossiers, les états, le journal d'audit et un bucket privé.
- Les documents ne sont pas stockés dans les tables métier et le bucket n'est pas public.

## Ce qui n'est PAS encore opérationnel
Le réglage est volontairement présenté comme une demande de préparation (`activation_demandee`). `actif` reste forcé à `false` tant que le parcours serveur n'est pas livré. Le checkout et le suivi ne bloquent donc pas encore les commandes. Ne pas annoncer cette fonction aux clients et ne pas activer un traitement réel de pièces d'identité sur cette base.

Il manque encore :
1. un bot Telegram réellement configuré et son webhook authentifié ;
2. un service de dépôt sécurisé, avec URLs signées courtes, vérification de type/taille et analyse antivirus ;
3. une méthode de contrôle d'identité proportionnée, un défi vidéo aléatoire et une revue humaine ;
4. une console agents avec authentification forte, rôles, journalisation et séparation par boutique ;
5. les transitions serveur atomiques commande ↔ vérification ↔ suivi ↔ livreur ;
6. une politique de conservation/suppression, une information RGPD et une analyse juridique adaptée ;
7. des tests d'intégration sur un projet Supabase de test.

Telegram sert de point d'entrée et de notification. Les pièces et vidéos doivent être envoyées vers le dépôt privé CORNER69, pas conservées dans une conversation Telegram. Le backend devra supprimer les objets à échéance et ne conserver que le statut et les éléments de preuve strictement nécessaires.

## Migration
Après revue de la configuration Supabase, exécuter `supabase/migrations/20261207_corner69_verification_foundation.sql` après le schéma principal. La migration crée des tables accessibles au service backend seulement et un bucket privé. Elle ne configure aucun bot ni aucun accès agent.
