# CHANGELOG V132
- Nom du produit : **Shoptavitrine**. Affichage renommé (titres de page, bannières, espace commerçant, console admin, page de lancement, nom par défaut). Les noms internes (`CORNER69`, `Corner69API`, clés `corner69.*`, fonctions et tables `corner69_*`, code démo `corner69`) sont volontairement conservés pour ne rien casser : ce sont des identifiants, pas du texte affiché.
- Vocabulaire : plus aucune mention de Supabase, SQL, runtime, « moteur central » ni secrets dans ce que voient les commerçants et les clients (messages de commande, compte, réglages, gestion, erreurs de chargement). Une boutique pas encore ouverte affiche « Cette boutique ouvre bientôt ».
- Cache `?v=132`.
- Non modifié : textes des Edge Functions (message admin « domaine réservé CORNER69 », test Telegram de l'ancienne fonction `notify`), documentation `.md` (garde l'ancien nom), console admin (réservée au propriétaire de la plateforme).
