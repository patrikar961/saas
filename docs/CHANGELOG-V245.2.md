# V245.2 — menu Jeu et isolation (modèle c69-51)

Fichiers modifiés : `docs/index.html`, `docs/app.js`, `docs/tenant-loader.js` (version de cache), `docs/vitrine-mode-v245.css`, `docs/tenant-central-storefront.js`, `docs/tenant-central-gestion.js`, `supabase/functions/tenant-business-api/index.ts`.

- Mobile (c69-51) : le menu Accueil / Catalogue / La maison / Avis / Suivi / Compte reste visible sous l'en-tête, en ligne défilante, comme sur Jeu.
- Ordinateur (c69-51) : la seconde rangée d'onglets (Boutique, Panier, Suivi, Avis, Compte) est masquée ; Suivi et Compte sont dans le menu, Panier reste l'icône du panier.
- Isolation : le menu `.mode-nav` était affiché sur les autres modèles ; il est maintenant masqué hors c69-51.

- Filtre Taille (c69-51 uniquement) : liste construite à partir des options « Taille/Pointure » réellement publiées ; une taille épuisée n'est pas proposée. Masqué s'il n'y a aucune taille.
- Marque : nouveau champ facultatif « Marque » dans la fiche produit de la console commerçant, stocké dans `tenant_products.contenu.marque` (JSON existant : aucune modification du schéma). Il alimente le filtre Marque et le bandeau défilant des marques (c69-51 uniquement, masqués sans marque). Les marques ne sont jamais déduites ni inventées.
- Taille : les options numériques (ex. 41) ou de type XS à XXL sont reconnues même sans nom de variante.
- `tenant-business-api` : vérifie que la marque est un texte de 60 caractères maximum. Cette modification n'est PAS déployée : à déployer séparément après validation.

Aucun changement du moteur, du panier, de la commande, des stocks ni de Supabase.

## Attribution du modèle (hors code)
Le rendu c69-51 n'est actif que si la boutique a `template_id = 'c69-51'`.
Pour `l-accessible-69`, `platform_boutiques.template_id` est vide au moment du contrôle.

## Contrôles effectués
Rendu Chromium local (390 px et 1440 px) avec c69-51 forcé : menu correct, aucune erreur JavaScript.
Modèle c69-52 comparé avant/après : même mise en page, sans menu parasite.
Rendu testé aussi avec 6 produits de test utilisant les photos streetwear du dépôt (hero à 3 photos, filtre Taille : taille 44 → 3 produits, l'article épuisé en 44 est exclu).
Non vérifié : données réelles de la boutique, parcours de commande.
