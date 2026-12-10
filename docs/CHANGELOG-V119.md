# CHANGELOG V119 — Le studio visuel de Réglages s'applique réellement

## Problème
Dans Réglages, plusieurs contrôles du studio visuel étaient enregistrés mais sans effet (ou avec un effet faux) sur la boutique, même en mode local.

## Corrections
- `store-config.js` : choisir un modèle sans design sauvegardé n'écrase plus la palette (les valeurs par défaut du studio étaient appliquées à tort : fond clair, texte 12 px). Le design est retiré proprement après réinitialisation.
- Tailles de titres et de texte : échelles relatives `--c-titre-echelle` / `--c-texte-echelle`, enfin consommées par `styles.css`.
- Marge des blocs (`--c-bloc-marge`) : consommée par `.info-bloc`.
- Colonnes du catalogue (2/3/4) : prioritaires sur la règle de la présentation « grille ».
- Arrondi des blocs, arrondi des boutons, espacement du catalogue : prioritaires sur les règles `#grille .carte` des présentations du catalogue.
- Parcours métier (showWorkflow / workflowPosition) : libellés « aperçu uniquement », la boutique réelle n'a pas de consommateur.
- Cache `?v=119`.

## Tests
`tests/test-v119-design-apply.py` (9 contrôles) et `tests/e2e/e2e-design-apply-v119.js` (9 contrôles, navigateur réel, mode local).

## Limites connues
- En mode central, le thème et le modèle choisis dans Réglages ne sont pas encore publiés vers la boutique publique (la liste blanche `publicSettings` ne les contient pas).
- Rien testé sur iPhone réel.
