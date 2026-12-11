# V183 — « Prévenir le client » toujours disponible dans la fiche commande

- Fiche commande (console) : le bouton « Prévenir … sur WhatsApp / par SMS » est toujours affiché, avec le message de l'étape en cours, même après avoir fermé la proposition qui suit un changement d'étape. Auparavant, une fois la proposition fermée ou touchée, il n'y avait plus de moyen d'envoyer le message tout prêt.
- La proposition qui apparaît juste après un changement d'étape garde sa croix pour la fermer.
- Client Telegram : toujours prévenu automatiquement, pas de bouton.
- Cache des fichiers : `?v=183`.

## Vérification d'identité des nouveaux clients
- Après la commande, le client voit un bouton par canal choisi par le commerçant : « Envoyer sur WhatsApp » et/ou « Envoyer sur Telegram », qui ouvre directement la conversation de la boutique.
- Réglages → Vérification : le numéro WhatsApp et l'identifiant Telegram se saisissent directement sous chaque case (ce sont les mêmes que dans « Coordonnées affichées au client »).
- Un numéro français (06…) est converti au format international (336…) pour que WhatsApp ouvre la bonne conversation.

## Ouverture plus rapide (préchargeur)
- Le module Telegram n'est plus chargé hors de Telegram : il bloquait l'affichage de la vitrine dans un navigateur classique.
- Les fichiers de la page se téléchargent en parallèle (toujours exécutés dans l'ordre) au lieu de l'un après l'autre.
- Le logo personnalisé reste visible 0,35 s au minimum au lieu de 0,7 s.
