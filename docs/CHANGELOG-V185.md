# V185 — Application installable et nouvelle page de présentation

## Application installable (notifications PWA, étape 1)
- Chaque vitrine a son propre manifeste : l'icône installée porte le nom de la boutique et rouvre CETTE boutique (`pwa.js`).
- Espace commerçant, livreur, présentation : manifeste de la plateforme (`manifest.webmanifest`, départ sur l'espace commerçant).
- Icônes 512 px et « maskable » (Android) générées depuis le logo.
- Service worker prudent (`sw.js`) : pages toujours relues sur le réseau, seuls les fichiers versionnés gardés en cache, page « Pas de connexion » hors ligne ; aucune donnée du serveur n'est interceptée. Désactivé pendant les tests automatisés.
- Bouton « Ajouter à l'écran d'accueil » de la vitrine : vraie fenêtre d'installation sur Android/Chrome, consigne claire sur iPhone.
- Application installée ouverte sans adresse de boutique : retour à la dernière boutique visitée.
- Étape 2 (notifications push, application fermée) : à faire, elle demandera une clé serveur créée par le propriétaire.

## Nouvelle page de présentation (lancer.html)
- Mise en page en 6 écrans inspirée de la maquette « Plug Design », aux couleurs et au nom de ShopTavitrine : Accueil (avec aperçu de l'espace commerçant), Fonctionnalités, Démonstration, Tarifs, Installation, Questions.
- Navigation : glissement, boutons, points, flèches du clavier ; adresse propre à chaque écran (`lancer.html#abonnement`, `#demo`, `#faq`…) ; seul l'écran affiché est accessible au clavier.
- Thème clair / sombre mémorisé sur l'appareil.
- Contenu ShopTavitrine conservé (29,90 €/mois, 280 €/an, 14 jours, clé en main, FAQ, contact .fr, adresse) ; une question ajoutée sur l'installation.
- Cache des fichiers : `?v=185`.
