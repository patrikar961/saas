# CHANGELOG V118 — ouverture du checkout central et mise à niveau de la production

## Production Supabase (projet wsvhjliujvgsarjcnuzt « Corner69 »), appliqué sur décision explicite du propriétaire
Avant : schéma V48, 1 boutique (`gazier`, brouillon, `migration_pending`), 0 produit, 0 commande, 0 réglage.
- 20 migrations V50 → V108 appliquées (livreurs, tournées, GPS live, réglages atomiques, médias, constantes et index). Versions remplacées volontairement ignorées : v79, v80, v83, v84, v86, v89, v91, v107 et `live_save_v82`. Les 16 RPC appelées par les Edge Functions existent.
- Migrations V118 : `corner69_v118_storefront_order_create` (fonction SQL, trigger de restitution de stock, colonne `idem_key`, index uniques `(boutique_id, idem_key)` et `(boutique_id, ref)`) puis `corner69_v118b_restore_stock_once` (pas de double restitution).
- Edge Functions déployées : `tenant-business-api` v14 (JWT), `tenant-media-api` v1 (JWT), `tenant-courier-api` v1 (sans JWT Supabase : le livreur s'authentifie par session propre), `tenant-storefront-api` v1 (publique, sans JWT).
- Secret `COURIER_SECRET_PEPPER` posé à la main par le propriétaire (l'enregistrement de clés depuis l'assistant est suspendu par Supabase). Non relu ici.
- Non déployées : `notify`, `telegram-router` (secrets Telegram non fournis).
- Non appliquée : `20261207_corner69_verification_foundation.sql` (rien ne dépend d'elle).

## Checkout central (V71 → ouvert)
- `tenant_storefront_order_create_v118` (SQL, service_role uniquement) : verrou boutique 70070, produits verrouillés dans un ordre stable, prix relus en base, stock décrémenté dans la même transaction, frais lus dans `tenant_settings.donnees`, idempotence, tout refus après décrément = exception donc rollback.
- Format de stock normalisé : `{}` illimité, `{"etat":"rupture"}`, `{"quantite":n}` suivi produit, `{"options":{"<id>":n}}` suivi par variante.
- Frais : retrait = 0. Livraison : `frais` et `gratuiteAPartirDe` obligatoires (sinon `fees_not_configured`), franchise seulement si `gratuiteAPartirDe > 0` (0 = pas de franchise). `minimum` appliqué.
- Annulation : trigger qui restitue le stock une seule fois.
- `tenant-storefront-api` : `catalogue` (réglages publics en liste blanche, état de stock sans quantités), `create-order` (validation, canal de contact, 5 commandes/h/téléphone, jeton de suivi = HMAC(secret serveur, boutique + clé d'idempotence) pour un rejeu stable, seul le hash est stocké), `track` (référence + jeton).
- `tenant-central-storefront.js` remplace `Corner69API` avant `app.js` ; la garde V58 de `tenant-loader.js` est levée pour `index.html`.
- Périmètre ouvert : retrait et livraison, paiement en espèces. Fermés en central : envoi de colis et paiements déclaratifs (crypto, PCS, virement), parrainage, avis, notifications automatiques.

## Corrections de cohérence
- En central, aucune donnée de démonstration n'est reprise (catalogue, identité, réglages locaux) ; un catalogue vide reste vide.
- Le total et les frais affichés après commande sont ceux du serveur.
- « Épuisé » s'affichait seulement sur certains styles de cartes ; il s'affiche sur tous et le bouton « + » disparaît d'un produit épuisé (il ne faisait rien, sans message).
- Franchise de livraison : `0` signifiait « toujours gratuit » dans la vitrine et « pas de franchise » dans les Réglages. Aligné sur « pas de franchise ».
- La promotion n'est pas portée par le serveur en central : non affichée.
- Avis : en central, le formulaire (qui aurait échoué) est remplacé par un message honnête.
- Cache `?v=118`.
