# V205 — Quatre nouvelles boutiques d'exemple

- Une boutique d'exemple par style Signature ajouté en V202, créées en base (migration `20261215_corner69_v205_exemples_signature.sql`, appliquée) :
  - **Atelier Brun** (`exemple-artisan`, style Atelier c69-55) : céramique, bougies, maroquinerie ;
  - **Volt Store** (`exemple-tech`, style Labo c69-58) : audio, objets connectés, accessoires ;
  - **Maison Sève** (`exemple-maison`, style Nordique c69-59) : luminaires, mobilier, déco et linge ;
  - **Arena Sport** (`exemple-sport`, style Arène c69-60) : running, fitness, outdoor.
- 8 produits et 3 catégories chacune, un produit épuisé par boutique ; 32 visuels dans `docs/exemples/{artisan,tech,maison,sport}/` (pictogrammes Lucide, licence ISC).
- Mêmes protections que les autres boutiques d'exemple : marquées « exemple », aucune commande, réservation ni avis (garde-fou en base + refus dans la vitrine).
- Page d'accueil : 11 activités dans « Exemples » ; inscription : le lien « Voir une boutique d'exemple » suit aussi artisanat, maison, tech et sport.
- Vérifié en ligne : les 4 adresses répondent (200) avec `exemple: true`.
- Cache v=202 / stv-202.
