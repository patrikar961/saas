# CHANGELOG V129
- Console admin : case « Autoriser le bot partagé de la plateforme pour cette boutique » (champ `telegram_shared_allowed`), cochée par défaut, relue à l'édition ; la fiche boutique affiche le mode Telegram et « bot partagé refusé » le cas échéant.
- `admin-boutiques` (v23) : lit et renvoie `telegram_mode` et `telegram_shared_allowed` ; écrit l'autorisation seulement si le champ est booléen. Réservé à l'administrateur (contrôle fait avant toute écriture) ; le commerçant ne peut toujours que la lire.
- Aucune migration (colonnes V122 existantes).
