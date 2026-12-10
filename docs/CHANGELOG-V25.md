# CORNER69 V25 — workflows métiers du moteur de templates

## Évolution
- Les dix architectures métiers disposent maintenant d'une définition de workflow : options produit, organisation commerciale, filtres, modes de service et contenus métier.
- Ajout de `Corner69Templates.getWorkflow(secteurOuArchitecture)` pour exposer une copie des règles sans permettre à l'appelant de modifier la configuration source.
- Les templates restent une couche de présentation et de configuration métier ; les données réelles du catalogue ne sont pas remplacées.

## Chapitres
- Le moteur de templates reste OUVERT : les workflows sont structurés, mais leur rendu complet dans les écrans et le cycle admin/attribution/version/rollback restent à achever.
- Vérification d'identité : OUVERT.
- Multiboutique : OUVERT.

## Limites
- Démo locale, serveur déconnecté.
- Contrôles statiques et syntaxiques uniquement ; recette visuelle iPhone et tests navigateur restent nécessaires.
