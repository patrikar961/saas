# ShopTavitrine V189 — modèles de vitrine pilotés depuis l'administration

## Console d'administration
- **Modèle attribué** : choisi dans une liste des 50 modèles (10 activités × 5 styles) au lieu d'un identifiant à taper. Un ancien identifiant libre est conservé tel quel à la modification.
- **Modèles proposés au commerçant**, par boutique : toute la galerie, seulement ceux de l'activité du modèle attribué, ou seulement le modèle attribué.
- **Galerie des modèles** : filtre par activité ; pour chaque modèle, « Proposé aux commerçants » et « ⭐ Conseillé » ; nombre de boutiques auxquelles il est attribué. Un modèle retiré reste en ligne pour les boutiques qui l'utilisent déjà.

## Gestion du commerçant
- La galerie « Modèle de la vitrine » ne montre que les modèles proposés à la boutique ; les modèles conseillés sont en tête avec une étoile.
- **↩️ Revenir au modèle précédent** : après un changement de modèle enregistré, un bouton remet le modèle d'avant (à enregistrer ensuite).
- « Automatique » annonce le modèle préparé par ShopTavitrine quand un modèle est attribué.

## Vitrine
- Sans choix du commerçant (« Automatique »), la vitrine utilise le modèle attribué par l'administrateur. Un identifiant inconnu ne change rien.

## Serveur
- Migration additive `20261214_corner69_v189_modeles_vitrine.sql` : table `platform_modeles` (RLS, accès serveur seulement), colonne `platform_boutiques.modeles_autorises` (défaut `tous`), fonctions `platform_modeles_boutique_v189` et `platform_modele_ok_v189` (non appelables depuis le navigateur). Testée en transaction annulée (11 scénarios) puis appliquée.
- `tenant-business-api` refuse à l'enregistrement un modèle non proposé ; le modèle déjà en place et « Automatique » restent toujours acceptés.
- `boutique-resolve` renvoie `modeles` ; `admin-boutiques` : action `modele` et champ `modeles_autorises`.

## Tests
- `tests/e2e/e2e-modeles-vitrine-v189.js` (21 contrôles navigateur), `tests/test-v189-modeles-vitrine.py` (17 contrôles).

## NON VÉRIFIÉ
- Essai réel dans la console d'administration et la gestion en ligne avec un compte connecté.
