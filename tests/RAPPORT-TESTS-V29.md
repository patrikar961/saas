# RAPPORT-TESTS-V29 — CORNER69

## Informations générales

- Version : V29 (candidat de démonstration locale)
- Archive de départ : `CORNER69-V28.zip`
- Date : 7 décembre 2026
- Environnement : Linux, Node.js v22.16.0, Python 3.13.5
- Responsable de la recette : reprise assistée ChatGPT
- Archive source : 73 entrées ZIP ; `ZipFile.testzip()` retourne `None`
- Sauvegarde source : `CORNER69-V28-BACKUP.zip`

## Tests réellement exécutés

| Test | Commande ou méthode | Résultat | Détails |
|---|---|---|---|
| Intégrité archive source | `ZipFile.testzip()` | PASS | Retourne `None` ; aucun membre ZIP corrompu détecté |
| Syntaxe réglages | `node --check docs/reglages.js` | PASS | Code de sortie 0 |
| Syntaxe module design | `node --check docs/template-design.js` | PASS | Code de sortie 0 |
| Moteur existant | `node tests-templates-v27.js` | PASS | 50 modèles, 10 architectures, 5 styles ; historique et modèles personnalisés |
| Studio V29 | `node tests-template-design-v29.js` | PASS | Validation, bornage, stockage par template, réinitialisation et propagation des erreurs de stockage |
| Régression locale | `python tests-local.py` | PASS | Tous les contrôles structurels présents dans le script ont réussi, y compris V28 et V29 |
| Préservation de données de test | Test unitaire V29 | PASS | Les snapshots de catalogue et commandes simulés restent identiques après sauvegarde/réinitialisation du design |

## Tests non exécutés

- Recette interactive complète dans Chrome/Firefox/Safari.
- Test visuel manuel des cinq pages avec manipulations de chaque contrôle.
- Test réel sur iPhone et Safari iOS.
- Test réel sur Android et Chrome mobile.
- Test de rechargement dans un navigateur réel avec inspection du stockage local.
- Test de sauvegarde/restauration de l'ensemble des données commerciales réelles.
- Test multiboutique et tests RLS.
- Audit et tests de sécurité de la fonction Telegram.
- Tests serveur/Supabase et paiements (désactivés conformément au cahier des charges).

Une tentative de lancement Chromium headless via le serveur local a expiré sans produire de DOM exploitable. Elle n'est donc pas comptabilisée comme test navigateur réussi.

## Problèmes détectés

- La recette navigateur n'a pas pu être menée à terme dans cet environnement.
- La compatibilité réelle iPhone/Safari et Android reste à démontrer.
- Le stockage V29 est local à l'appareil et n'est pas synchronisé.

## Corrections effectuées

- Ajout de `docs/template-design.js` pour isoler les réglages visuels du stockage commercial.
- Ajout du studio dans `docs/reglages.js` et des styles dans `docs/gestion.css`.
- Ajout de la confirmation explicite avant application d'un modèle.
- Ajout des tests `tests-template-design-v29.js` et des assertions V29 dans `tests-local.py`.
- Actualisation des versions de cache de `docs/reglages.html`.

## Conclusion

**Tests réussis, validation complémentaire nécessaire.**

Les tests syntaxiques, unitaires et structurels exécutés sont réussis. La V29 ne peut pas être déclarée entièrement validée tant que la recette interactive, les contrôles sur appareils réels et les tests de préservation sur un jeu de données navigateur représentatif ne sont pas réalisés. Les chapitres A, B et C restent ouverts. Le serveur, les paiements réels et la vérification d'identité réelle restent désactivés.
