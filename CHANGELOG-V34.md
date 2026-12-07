# CORNER69 — V34

Base : archive V33.

## Audit et durcissement admin / Telegram
- Secret webhook conservé lors des modifications ordinaires ; rotation uniquement à la création, en absence de hash ou sur demande explicite.
- Secret webhook renvoyé et affiché uniquement lorsqu'il vient d'être créé/renouvelé.
- Token Telegram chiffré et IV existants préservés si l'administrateur ne saisit pas un nouveau token.
- Activation/désactivation du bot depuis l'administration sans ressaisir le token.
- Validation du schéma/table si fournis par le Database Webhook.
- Traitement limité aux événements INSERT et UPDATE ; un UPDATE doit prouver un changement d'étape via old_record.
- Déduplication des événements par boutique via `platform_telegram_events`.
- Libération de la clé d'idempotence si l'envoi Telegram échoue explicitement ou lève une exception.
- Ajout du rapport d'audit et du plan de recette/continuité.

## À faire avant production
- Appliquer la migration V34 au projet central et redéployer les Edge Functions.
- Exécuter les tests d'intégration réels sur deux boutiques et deux bots.
- Valider les politiques RLS métier, encore non démontrées.
- Les tests locaux ne constituent pas une certification de production.
