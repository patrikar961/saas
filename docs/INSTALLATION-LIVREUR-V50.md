# CORNER69 V50 — Livreurs, tournées, carte, notes (installation)

Rien de ce lot n'a été exécuté sur Supabase. Les opérations ci-dessous sont à faire **par le propriétaire de la plateforme uniquement**, d'abord sur un environnement de test.

## 1. Opérations Supabase (propriétaire)
1. Relire puis appliquer `supabase/migrations/20261209_corner69_v50_courier_tours.sql` (après V36, V42, V48). Additive : 5 tables `tenant_*`, RLS forcée, aucun droit `anon`/`authenticated`.
2. Définir les secrets de la fonction : `ADMIN_ORIGIN` (origine exacte du site), `COURIER_SECRET_PEPPER` (≥ 32 caractères aléatoires, à ne jamais changer ensuite sans réémettre les accès livreurs).
3. Déployer `supabase/functions/tenant-courier-api` (JWT Supabase activé : la clé publishable suffit pour les appels livreur, l'identité livreur est vérifiée dans la fonction).
4. Projet **historique** (schéma unique) : rejouer `supabase/schema.sql` (ajoute `voir_montants` / `voir_articles` et masque les champs dans `livreur_tournee`).

## 2. Ce qui change côté code
| Fichier | Changement |
|---|---|
| `docs/livreur.js` | Plus de double filtrage en mode connecté ; ordre de tournée du serveur ; montants/articles affichés uniquement s'ils sont envoyés ; notes serveur ; actualisation 30 s + bouton ; lien `#acces=` ; filtrage local conservé en démo seulement |
| `docs/courier-api.js` (nouveau) | Client API livreur : session serveur, 2 relances sur panne réseau/5xx, jamais d'identifiant livreur envoyé |
| `docs/livreur-map.js` (nouveau) | Carte Leaflet + OpenStreetMap, Nominatim, OSRM, position GPS facultative, replis |
| `docs/tenant-central-gestion.js` | Onglet « Livreurs & tournées » (création, 3 modes d'accès, visibilité, affectation, ordre) |
| `docs/gestion.js` | Démo : cases montants/articles par livreur ; ordre de tournée corrigé et persistant |
| `docs/paiement.js`, `docs/app.js` | Canal de contact réellement choisi ; livraison ≠ colis ≠ meet-up ; PCS jamais dans un message ; notes livreur dans le suivi connecté |
| `supabase/functions/tenant-courier-api` | API serveur (propriétaire / livreur / suivi public) |

## 3. Modes d'accès livreur (aucun compte e-mail)
- **Code historique** : 4–12 chiffres (choisi ou généré, 6 par défaut).
- **Mot de passe généré** : 12 caractères.
- **Lien personnel** : valable 24 h, **usage unique** (`livreur.html?boutique=slug#acces=…`, le secret est dans le fragment et retiré de l'adresse).
Le secret n'est montré qu'une fois au commerçant ; seul un HMAC est stocké.

## 4. Carte : services réels et limites
Leaflet 1.9.4 (cdnjs), tuiles OpenStreetMap, Nominatim (adresses, 1 req/s, mises en cache), OSRM public (itinéraire). L'itinéraire est **calculé** à l'ouverture et à chaque changement de tournée, hors trafic : ce n'est ni du guidage ni du suivi en direct. La position GPS reste sur le téléphone. Ces services publics ont des politiques d'usage équitable : pour un usage commercial soutenu, prévoir un fournisseur sous contrat (changer les constantes en tête de `livreur-map.js`). Replis : message clair + liste + liens Google Maps / Waze.

## 5. Tests
```
NODE_PATH=$(npm root -g) node tests/test-v50-livreur-browser.js   # 41 contrôles (Chromium)
NODE_PATH=$(npm root -g) node tests/test-v50-courier-api.js       # 44 contrôles (logique serveur, base simulée)
node tests/test-v50-paiement.js                                   # 9 contrôles
```
Plus la suite existante (`tests/*.py`, `tests/tests-*.js`), sans régression.

## 6. Limites connues (à traiter avant production)
- La fonction n'a **pas** été exécutée sur un vrai Supabase ; la base de test est simulée. Recette HTTP avec comptes de test à faire.
- Leaflet a été testé avec une doublure (le sandbox est hors‑ligne) : rendu réel des tuiles à vérifier sur téléphone.
- Pas de limitation de tentatives sur la connexion livreur : privilégier mot de passe ou lien ; ajouter un compteur côté serveur avant ouverture publique.
- Le parcours central « création de commande + jeton de suivi » n'existe pas encore (voir ETAT) : les notes sont lues avec `suivi_hash = SHA-256(jeton de suivi)`, à respecter lors de sa création.
- Actualisation = interrogation toutes les 30 s (pas de push). L'écran commerçant ne se rafraîchit pas seul.
- Notification Telegram du client lors de « Parti / Livrée » : non portée sur le modèle central.
- Réglages centraux : l'onglet « Réglages » de la console centrale reste un éditeur JSON ; `reglages.js` (interface complète) n'a pas été rendu persistant côté serveur. Non traité.
- Projet historique : affectations/ordre toujours locaux côté gestion (seul le masquage montants/articles est appliqué côté base).
