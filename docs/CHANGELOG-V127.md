# CHANGELOG V127 — Studio de modèles dans le tableau de bord central
- Réglages › « Modèle et studio visuel » : choix du modèle de la vitrine (modèles intégrés), case « Personnaliser le design de ce modèle », 7 couleurs, police, style et arrondi des boutons, taille des titres et du texte, espacement / arrondi / marge des blocs, colonnes de produits, parcours de commande (visible, position). Valeurs bornées par le module de design.
- Enregistré dans `infos.template_id` et `infos.template_designs[<modèle>]`, que la vitrine centrale lisait déjà (V119/V120) : aucune modification serveur, aucun déploiement. Décocher la personnalisation supprime le design et la vitrine reprend le style du modèle.
- Le chargeur fournit `storefront-templates.js` à la gestion centrale. Cache `?v=127`.
- Tests : `test-v127-studio-central.py` (7), `e2e-central-studio-v127.js` (8). Assertions V47 et V58 adaptées à la nouvelle liste de scripts (changement voulu).
- Limite : les modèles personnalisés créés en local ne sont pas proposés (ils n'existent pas côté serveur) ; pas d'aperçu en direct dans le tableau de bord (le résultat se voit sur la vitrine après enregistrement).
